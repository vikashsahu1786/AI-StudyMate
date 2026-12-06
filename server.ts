import 'dotenv/config';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { extractText } from 'unpdf';
import { z } from 'zod';
import {
  addChatMessage,
  createDocument,
  createFlashcardsBatch,
  createPasswordUser,
  createQuizWithQuestions,
  createStudyTask,
  createStudyTasksBatch,
  deleteChatSession,
  deleteDocument,
  deleteFlashcard,
  deleteQuiz,
  deleteStudyTask,
  findUserByEmail,
  getChatMessagesBySession,
  getDocumentById,
  getOrCreateProfile,
  getQuizWithQuestions,
  getStudentProgress,
  listChatSessions,
  listDocuments,
  listFlashcards,
  listQuizAttemptHistory,
  listQuizzesWithAttempts,
  listStudyTasks,
  logStudySession,
  sanitizeQuizQuestionsForClient,
  saveDocumentSummary,
  saveQuizAttempt,
  updateFlashcard,
  updateProfile,
  updateStudyTask,
  updateUserLastLogin,
} from './src/db/repository.ts';
import {
  GeminiServiceError,
  type WidgetStudentContext,
  analyzePdfWithGemini,
  explainTopicWithGemini,
  generateFlashcardsWithGemini,
  generateQuizWithGemini,
  generateStudyPlanWithGemini,
  generateTutorReply,
  generateWidgetAssistantReply,
} from './src/lib/gemini.ts';
import {
  createSessionToken,
  hashPassword,
  revokeSessionToken,
  verifyPassword,
} from './src/lib/session.ts';
import { type AuthRequest, optionalAuth, requireAuth } from './src/middleware/auth.ts';
import { createRateLimiter } from './src/middleware/rateLimit.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.set('trust proxy', 1);

// Safe security headers (iframe-compatible)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

app.use(express.json({ limit: '2mb' }));

// Sliding-window rate limiters
const apiLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 180,
  keyPrefix: 'api',
});
const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  keyPrefix: 'auth',
  message: 'Too many authentication attempts. Please try again shortly.',
});
const aiLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 35,
  keyPrefix: 'ai',
  message: 'AI request limit reached temporarily. Please wait a moment and try again.',
});
const widgetLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 30,
  keyPrefix: 'widget',
  message: 'Too many chatbot messages in a short time. Please wait a moment and try again.',
});

app.use('/api', apiLimiter);

function getErrorStatus(error: unknown): number {
  return error instanceof GeminiServiceError ? error.statusCode : 500;
}

function getErrorCode(error: unknown): string {
  return error instanceof GeminiServiceError ? error.code : 'SERVER_ERROR';
}

const MAX_PDF_BYTES = 20 * 1024 * 1024; // 20 MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_PDF_BYTES,
  },
  fileFilter: (_req, file, cb) => {
    const isPdfMime = file.mimetype === 'application/pdf' || file.mimetype === 'application/x-pdf';
    const isPdfName = file.originalname.toLowerCase().endsWith('.pdf');
    if (isPdfMime || isPdfName) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files (.pdf) are allowed.'));
    }
  },
});

const parsePositiveInt = (raw: string | string[] | undefined): number | null => {
  if (typeof raw !== 'string') return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

function validateUploadedPdfBuffer(file: Express.Multer.File | undefined): string | null {
  if (!file || !file.buffer || file.buffer.length === 0) {
    return 'Please select a valid PDF file to upload.';
  }
  const hasPdfHeader = file.buffer.subarray(0, 1024).includes(Buffer.from('%PDF-'));
  if (!hasPdfHeader) {
    return 'Only valid PDF files (.pdf) are accepted. The selected file is not a PDF.';
  }
  return null;
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'AI StudyMate API' });
});

/* ==================== AUTHENTICATION ==================== */

const signupSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(180),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long.')
    .max(128, 'Password is too long.'),
  fullName: z.string().trim().min(1, 'Please enter your full name.').max(120),
  college: z.string().trim().min(1).max(180).optional(),
  branch: z.string().trim().min(1).max(140).optional(),
  semester: z.string().trim().min(1).max(60).optional(),
  dailyGoalMinutes: z.number().int().min(15).max(720).optional(),
});

app.post('/api/auth/signup', authLimiter, async (req: Request, res: Response) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message || 'Invalid signup input.';
    res.status(400).json({ error: firstIssue, details: parsed.error.flatten() });
    return;
  }

  try {
    const normalizedEmail = parsed.data.email.toLowerCase();
    const existing = await findUserByEmail(normalizedEmail);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists. Please log in.' });
      return;
    }

    const uid = `usr_${crypto.randomUUID()}`;
    const passwordHash = await hashPassword(parsed.data.password);

    const { profile } = await createPasswordUser({
      uid,
      email: normalizedEmail,
      passwordHash,
      fullName: parsed.data.fullName,
      college: parsed.data.college,
      branch: parsed.data.branch,
      semester: parsed.data.semester,
      dailyGoalMinutes: parsed.data.dailyGoalMinutes,
    });

    const session = createSessionToken({
      uid: profile.uid,
      email: profile.email,
      name: profile.fullName,
    });

    res.status(201).json({
      token: session.token,
      expiresAt: session.expiresAt,
      user: {
        uid: profile.uid,
        email: profile.email,
        fullName: profile.fullName,
        provider: 'password',
      },
      profile,
    });
  } catch (error) {
    console.error('Signup error:', error);
    res.status(500).json({ error: 'Failed to create account. Please try again.' });
  }
});

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(180),
  password: z.string().min(1, 'Please enter your password.').max(128),
});

app.post('/api/auth/login', authLimiter, async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid email and password.' });
    return;
  }

  try {
    const user = await findUserByEmail(parsed.data.email);
    if (!user || !user.passwordHash) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const passwordMatches = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!passwordMatches) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    await updateUserLastLogin(user.uid);
    const profile = await getOrCreateProfile(user.uid, user.email);
    const session = createSessionToken({
      uid: user.uid,
      email: user.email,
      name: profile.fullName,
    });

    res.json({
      token: session.token,
      expiresAt: session.expiresAt,
      user: {
        uid: user.uid,
        email: user.email,
        fullName: profile.fullName,
        provider: 'password',
      },
      profile,
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Failed to sign in. Please try again.' });
  }
});

app.post('/api/auth/logout', requireAuth, (req: AuthRequest, res: Response) => {
  if (req.authToken) {
    revokeSessionToken(req.authToken);
  }
  res.json({ loggedOut: true });
});

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const profile = await getOrCreateProfile(req.user!.uid, req.user!.email, req.user!.name);
    res.json({
      user: {
        uid: req.user!.uid,
        email: req.user!.email,
        name: profile.fullName,
        provider: req.user!.provider,
      },
      profile,
    });
  } catch (error) {
    console.error('Auth me error:', error);
    res.status(500).json({ error: 'Failed to load authenticated session.' });
  }
});

/* ==================== PROFILE & SETTINGS ==================== */

app.get('/api/profile', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const profile = await getOrCreateProfile(req.user!.uid, req.user!.email, req.user!.name);
    res.json({ profile });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load profile.',
    });
  }
});

const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(1).max(120).optional(),
  college: z.string().trim().min(1).max(180).optional(),
  branch: z.string().trim().min(1).max(140).optional(),
  semester: z.string().trim().min(1).max(60).optional(),
  bio: z.string().trim().max(500).optional(),
  dailyGoalMinutes: z.number().int().min(15).max(720).optional(),
  preferredDifficulty: z.enum(['easy', 'medium', 'hard']).optional(),
  preferredLanguage: z.string().trim().min(2).max(40).optional(),
  theme: z.enum(['light', 'dark']).optional(),
  emailReminders: z.boolean().optional(),
});

app.patch('/api/profile', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid profile data.', details: parsed.error.flatten() });
    return;
  }

  try {
    const profile = await updateProfile(req.user!.uid, parsed.data);
    res.json({ profile });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to update profile.',
    });
  }
});

/* ==================== SMART PDF ANALYZER ==================== */

app.get('/api/documents', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const documents = await listDocuments(req.user!.uid);
    res.json({ documents });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to fetch documents.',
    });
  }
});

app.get('/api/documents/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid document ID.' });
    return;
  }

  try {
    const doc = await getDocumentById(req.user!.uid, id);
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    res.json({ document: doc });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load document.',
    });
  }
});

app.post(
  '/api/documents/extract-text',
  requireAuth,
  aiLimiter,
  (req: AuthRequest, res: Response) => {
    upload.single('file')(req, res, async (uploadErr: unknown) => {
      if (uploadErr) {
        if (uploadErr instanceof multer.MulterError && uploadErr.code === 'LIMIT_FILE_SIZE') {
          res.status(400).json({ error: 'PDF file exceeds the 20 MB upload limit.' });
          return;
        }
        res.status(400).json({
          error: uploadErr instanceof Error ? uploadErr.message : 'Invalid PDF upload.',
        });
        return;
      }

      const validationError = validateUploadedPdfBuffer(req.file);
      if (validationError) {
        res.status(400).json({ error: validationError });
        return;
      }

      try {
        const result = await extractText(new Uint8Array(req.file!.buffer), { mergePages: true });
        res.json({
          fileName: req.file!.originalname,
          fileSize: req.file!.size,
          pageCount: Math.max(1, result.totalPages || 1),
          extractedText: (result.text ?? '').trim(),
        });
      } catch (error) {
        console.error('PDF text extraction error:', error);
        res.status(422).json({
          error: 'Unable to extract selectable text from this PDF. Upload via /api/documents/upload for AI vision reading.',
        });
      }
    });
  }
);

app.post('/api/documents/upload', requireAuth, aiLimiter, (req: AuthRequest, res: Response) => {
  upload.single('file')(req, res, async (uploadErr: unknown) => {
    if (uploadErr) {
      if (uploadErr instanceof multer.MulterError && uploadErr.code === 'LIMIT_FILE_SIZE') {
        res.status(400).json({ error: 'PDF file exceeds the 20 MB upload limit.' });
        return;
      }
      res.status(400).json({
        error: uploadErr instanceof Error ? uploadErr.message : 'Invalid PDF upload.',
      });
      return;
    }

    const validationError = validateUploadedPdfBuffer(req.file);
    if (validationError) {
      res.status(400).json({ error: validationError });
      return;
    }

    const file = req.file!;
    const subject =
      typeof req.body?.subject === 'string' && req.body.subject.trim()
        ? req.body.subject.trim().slice(0, 100)
        : 'General';
    const customTitle =
      typeof req.body?.title === 'string' && req.body.title.trim()
        ? req.body.title.trim().slice(0, 160)
        : file.originalname.replace(/\.pdf$/i, '');

    try {
      const profile = await getOrCreateProfile(req.user!.uid, req.user!.email, req.user!.name);

      let extractedText = '';
      let pageCount = 1;

      try {
        const result = await extractText(new Uint8Array(file.buffer), { mergePages: true });
        extractedText = (result.text ?? '').trim();
        pageCount = Math.max(1, result.totalPages || 1);
      } catch (parseErr) {
        console.warn('Local PDF text extraction fallback to Gemini PDF reader:', parseErr);
      }

      const needsVisionFallback = extractedText.length < 150;

      let summary = '';
      let keyConcepts: string[] = [];
      let examNotes = '';
      let topicsAndDefinitions: Array<{ topic: string; definition: string }> = [];
      let aiExtractedText: string | undefined;
      let warning: string | undefined;

      try {
        const analysis = await analyzePdfWithGemini({
          title: customTitle,
          subject,
          extractedText,
          pdfBase64: needsVisionFallback ? file.buffer.toString('base64') : undefined,
          language: profile.preferredLanguage,
        });
        summary = analysis.summary;
        keyConcepts = analysis.keyConcepts;
        examNotes = analysis.examNotes;
        topicsAndDefinitions = analysis.topicsAndDefinitions;
        aiExtractedText = analysis.extractedText;
      } catch (aiErr) {
        const aiMessage =
          aiErr instanceof Error ? aiErr.message : 'AI summary generation failed temporarily.';
        if (extractedText.length < 20) {
          throw new Error(aiMessage);
        }
        warning = `PDF uploaded and saved for AI Chat, but automatic AI notes could not be generated: ${aiMessage}`;
      }

      const finalExtractedText =
        extractedText.length >= 150
          ? extractedText
          : aiExtractedText?.trim() ||
            extractedText ||
            summary ||
            'Text extracted via AI analysis.';

      const document = await createDocument({
        userUid: req.user!.uid,
        title: customTitle,
        fileName: file.originalname,
        fileSize: file.size,
        pageCount,
        subject,
        extractedText: finalExtractedText,
        summary,
        keyConcepts,
        examNotes,
        topicsAndDefinitions,
        language: profile.preferredLanguage,
      });

      await logStudySession({
        userUid: req.user!.uid,
        activityType: 'pdf_analysis',
        subject,
        durationMinutes: Math.max(10, Math.min(45, pageCount * 3)),
        notes: `Analyzed PDF: ${customTitle}`,
      });

      res.status(201).json({ document, warning });
    } catch (error) {
      res.status(getErrorStatus(error)).json({
        error: error instanceof Error ? error.message : 'Failed to process and analyze PDF.',
      });
    }
  });
});

app.post(
  '/api/documents/:id/summarize',
  requireAuth,
  aiLimiter,
  async (req: AuthRequest, res: Response) => {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid document ID.' });
      return;
    }

    try {
      const doc = await getDocumentById(req.user!.uid, id);
      if (!doc) {
        res.status(404).json({ error: 'Document not found.' });
        return;
      }

      const profile = await getOrCreateProfile(req.user!.uid, req.user!.email, req.user!.name);
      const language =
        typeof req.body?.language === 'string' && req.body.language.trim()
          ? req.body.language.trim().slice(0, 40)
          : profile.preferredLanguage;

      const analysis = await analyzePdfWithGemini({
        title: doc.title,
        subject: doc.subject,
        extractedText: doc.extractedText,
        language,
      });

      const saved = await saveDocumentSummary({
        documentId: doc.id,
        userUid: req.user!.uid,
        summary: analysis.summary,
        keyConcepts: analysis.keyConcepts,
        examNotes: analysis.examNotes,
        topicsAndDefinitions: analysis.topicsAndDefinitions,
        language,
      });

      if (!saved) {
        res.status(404).json({ error: 'Document not found.' });
        return;
      }

      res.json({
        document: saved.document,
        summary: saved.summaryRecord,
      });
    } catch (error) {
      res.status(getErrorStatus(error)).json({
        error: error instanceof Error ? error.message : 'Failed to summarize document.',
      });
    }
  }
);

app.delete('/api/documents/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid document ID.' });
    return;
  }

  try {
    const deleted = await deleteDocument(req.user!.uid, id);
    if (!deleted) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to delete document.',
    });
  }
});

/* ==================== AI LEARNING ASSISTANT & EXPLANATIONS ==================== */

app.get('/api/chat/sessions', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const sessions = await listChatSessions(req.user!.uid);
    res.json({ sessions });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load chat sessions.',
    });
  }
});

app.get('/api/chat/sessions/:sessionId', requireAuth, async (req: AuthRequest, res: Response) => {
  const sessionId = String(req.params.sessionId || '').trim();
  if (!sessionId || sessionId.length > 80) {
    res.status(400).json({ error: 'Invalid session ID.' });
    return;
  }

  try {
    const messages = await getChatMessagesBySession(req.user!.uid, sessionId);
    res.json({ messages });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load chat messages.',
    });
  }
});

const chatSendSchema = z.object({
  sessionId: z.string().trim().min(4).max(80),
  message: z.string().trim().min(1).max(4000),
  documentId: z.number().int().positive().nullable().optional(),
});

app.post('/api/chat', requireAuth, aiLimiter, async (req: AuthRequest, res: Response) => {
  const parsed = chatSendSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid academic question.' });
    return;
  }

  const { sessionId, message, documentId } = parsed.data;

  try {
    const profile = await getOrCreateProfile(req.user!.uid, req.user!.email, req.user!.name);
    const existingMessages = await getChatMessagesBySession(req.user!.uid, sessionId);
    const sessionTitle =
      existingMessages[0]?.sessionTitle ||
      (message.length > 52 ? `${message.slice(0, 52)}...` : message);

    let documentContext: { title: string; summary: string; extractedText: string } | null = null;
    let verifiedDocId: number | null = null;

    if (documentId) {
      const doc = await getDocumentById(req.user!.uid, documentId);
      if (doc) {
        verifiedDocId = doc.id;
        documentContext = {
          title: doc.title,
          summary: doc.summary,
          extractedText: doc.extractedText,
        };
      }
    }

    const userMsg = await addChatMessage({
      userUid: req.user!.uid,
      sessionId,
      sessionTitle,
      documentId: verifiedDocId,
      role: 'user',
      content: message,
    });

    const replyText = await generateTutorReply({
      history: existingMessages.map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: m.content,
      })),
      message,
      documentContext,
      language: profile.preferredLanguage,
    });

    const assistantMsg = await addChatMessage({
      userUid: req.user!.uid,
      sessionId,
      sessionTitle,
      documentId: verifiedDocId,
      role: 'assistant',
      content: replyText,
    });

    if (existingMessages.length === 0) {
      await logStudySession({
        userUid: req.user!.uid,
        activityType: 'ai_chat',
        subject: documentContext?.title || 'AI Academic Tutoring',
        durationMinutes: 15,
        notes: sessionTitle,
      });
    }

    res.status(201).json({
      userMessage: userMsg,
      assistantMessage: assistantMsg,
    });
  } catch (error) {
    res.status(getErrorStatus(error)).json({
      error: error instanceof Error ? error.message : 'Failed to generate AI response.',
    });
  }
});

app.delete('/api/chat/sessions/:sessionId', requireAuth, async (req: AuthRequest, res: Response) => {
  const sessionId = String(req.params.sessionId || '').trim();
  if (!sessionId) {
    res.status(400).json({ error: 'Invalid session ID.' });
    return;
  }

  try {
    await deleteChatSession(req.user!.uid, sessionId);
    res.json({ deleted: true });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to delete chat session.',
    });
  }
});

const explainTopicSchema = z.object({
  topic: z.string().trim().min(2).max(200),
  subject: z.string().trim().max(120).optional(),
  level: z.enum(['beginner', 'intermediate', 'advanced']).default('intermediate'),
  documentId: z.number().int().positive().nullable().optional(),
});

app.post('/api/ai/explain', requireAuth, aiLimiter, async (req: AuthRequest, res: Response) => {
  const parsed = explainTopicSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid topic to explain.' });
    return;
  }

  try {
    const profile = await getOrCreateProfile(req.user!.uid, req.user!.email, req.user!.name);
    let documentContext: { title: string; extractedText: string } | null = null;

    if (parsed.data.documentId) {
      const doc = await getDocumentById(req.user!.uid, parsed.data.documentId);
      if (doc) {
        documentContext = { title: doc.title, extractedText: doc.extractedText };
      }
    }

    const explanation = await explainTopicWithGemini({
      topic: parsed.data.topic,
      subject: parsed.data.subject,
      level: parsed.data.level,
      documentContext,
      language: profile.preferredLanguage,
    });

    await logStudySession({
      userUid: req.user!.uid,
      activityType: 'topic_explain',
      subject: parsed.data.subject || parsed.data.topic,
      durationMinutes: 10,
      notes: `Topic explanation: ${parsed.data.topic}`,
    });

    res.json({ explanation });
  } catch (error) {
    res.status(getErrorStatus(error)).json({
      error: error instanceof Error ? error.message : 'Failed to generate topic explanation.',
    });
  }
});

const docQuestionSchema = z.object({
  documentId: z.number().int().positive(),
  question: z.string().trim().min(2).max(4000),
  sessionId: z.string().trim().min(4).max(80).optional(),
});

app.post(
  '/api/ai/document-question',
  requireAuth,
  aiLimiter,
  async (req: AuthRequest, res: Response) => {
    const parsed = docQuestionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid documentId and question.' });
      return;
    }

    try {
      const doc = await getDocumentById(req.user!.uid, parsed.data.documentId);
      if (!doc) {
        res.status(404).json({ error: 'Document not found or access denied.' });
        return;
      }

      const profile = await getOrCreateProfile(req.user!.uid, req.user!.email, req.user!.name);
      const history = parsed.data.sessionId
        ? await getChatMessagesBySession(req.user!.uid, parsed.data.sessionId)
        : [];

      const answer = await generateTutorReply({
        history: history.map((m) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          content: m.content,
        })),
        message: parsed.data.question,
        documentContext: {
          title: doc.title,
          summary: doc.summary,
          extractedText: doc.extractedText,
        },
        language: profile.preferredLanguage,
      });

      if (parsed.data.sessionId) {
        const sessionTitle = history[0]?.sessionTitle || `${doc.title}: Q&A`;
        await addChatMessage({
          userUid: req.user!.uid,
          sessionId: parsed.data.sessionId,
          sessionTitle,
          documentId: doc.id,
          role: 'user',
          content: parsed.data.question,
        });
        await addChatMessage({
          userUid: req.user!.uid,
          sessionId: parsed.data.sessionId,
          sessionTitle,
          documentId: doc.id,
          role: 'assistant',
          content: answer,
        });
      }

      res.json({
        documentId: doc.id,
        documentTitle: doc.title,
        answer,
      });
    } catch (error) {
      res.status(getErrorStatus(error)).json({
        error: error instanceof Error ? error.message : 'Failed to answer document question.',
      });
    }
  }
);

/* ==================== INTELLIGENT QUIZ GENERATOR ==================== */

app.get('/api/quizzes', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const quizzes = await listQuizzesWithAttempts(req.user!.uid);
    res.json({ quizzes });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load quizzes.',
    });
  }
});

app.get('/api/quizzes/history', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const history = await listQuizAttemptHistory(req.user!.uid);
    res.json({ history });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load quiz history.',
    });
  }
});

app.get('/api/quizzes/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid quiz ID.' });
    return;
  }

  try {
    const data = await getQuizWithQuestions(req.user!.uid, id);
    if (!data) {
      res.status(404).json({ error: 'Quiz not found.' });
      return;
    }
    // Never expose correctIndex or explanation prior to quiz submission
    res.json({
      quiz: data.quiz,
      questions: sanitizeQuizQuestionsForClient(data.questions),
      attempts: data.attempts,
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load quiz details.',
    });
  }
});

const quizGenerateSchema = z.object({
  topic: z.string().trim().min(2).max(160),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  count: z.number().int().min(3).max(15).default(5),
  documentId: z.number().int().positive().nullable().optional(),
});

app.post(
  '/api/quizzes/generate',
  requireAuth,
  aiLimiter,
  async (req: AuthRequest, res: Response) => {
    const parsed = quizGenerateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid quiz topic, difficulty, and count.' });
      return;
    }

    const { topic, difficulty, count, documentId } = parsed.data;

    try {
      const profile = await getOrCreateProfile(req.user!.uid, req.user!.email, req.user!.name);

      let docContext: { title: string; extractedText: string } | null = null;
      let verifiedDocId: number | null = null;

      if (documentId) {
        const doc = await getDocumentById(req.user!.uid, documentId);
        if (doc) {
          verifiedDocId = doc.id;
          docContext = { title: doc.title, extractedText: doc.extractedText };
        }
      }

      const generated = await generateQuizWithGemini({
        topic,
        difficulty,
        count,
        documentContext: docContext,
        language: profile.preferredLanguage,
      });

      const saved = await createQuizWithQuestions({
        userUid: req.user!.uid,
        title: generated.title,
        topic,
        difficulty,
        documentId: verifiedDocId,
        questions: generated.questions,
      });

      res.status(201).json(saved);
    } catch (error) {
      res.status(getErrorStatus(error)).json({
        error: error instanceof Error ? error.message : 'Failed to generate quiz.',
      });
    }
  }
);

const quizSubmitSchema = z.object({
  answers: z.array(z.number().int().min(-1).max(3)),
});

app.post('/api/quizzes/:id/submit', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid quiz ID.' });
    return;
  }

  const parsed = quizSubmitSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid answers submission.' });
    return;
  }

  try {
    const data = await getQuizWithQuestions(req.user!.uid, id);
    if (!data) {
      res.status(404).json({ error: 'Quiz not found.' });
      return;
    }

    const { quiz, questions } = data;
    const answers = parsed.data.answers;

    let score = 0;
    const weakTopicsSet = new Set<string>();
    const results = questions.map((q, idx) => {
      const selectedIndex = answers[idx] ?? -1;
      const isCorrect = selectedIndex === q.correctIndex;
      if (isCorrect) {
        score += 1;
      } else {
        weakTopicsSet.add(q.topicTag);
      }
      return {
        questionId: q.id,
        selectedIndex,
        correctIndex: q.correctIndex,
        isCorrect,
        explanation: q.explanation,
        topicTag: q.topicTag,
      };
    });

    const totalQuestions = questions.length;
    const percentage = totalQuestions > 0 ? Math.round((score / totalQuestions) * 100) : 0;
    const weakTopics = Array.from(weakTopicsSet);

    const attempt = await saveQuizAttempt({
      userUid: req.user!.uid,
      quizId: quiz.id,
      answers,
      score,
      totalQuestions,
      percentage,
      weakTopics,
    });

    await logStudySession({
      userUid: req.user!.uid,
      activityType: 'quiz',
      subject: quiz.topic,
      durationMinutes: Math.max(5, totalQuestions * 2),
      notes: `Scored ${score}/${totalQuestions} (${percentage}%) on ${quiz.title}`,
    });

    res.status(201).json({ attempt, results });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to grade quiz attempt.',
    });
  }
});

app.delete('/api/quizzes/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid quiz ID.' });
    return;
  }

  try {
    const deleted = await deleteQuiz(req.user!.uid, id);
    if (!deleted) {
      res.status(404).json({ error: 'Quiz not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to delete quiz.',
    });
  }
});

/* ==================== SMART FLASHCARDS ==================== */

app.get('/api/flashcards', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const cards = await listFlashcards(req.user!.uid);
    res.json({ flashcards: cards });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load flashcards.',
    });
  }
});

const flashcardsGenerateSchema = z.object({
  topic: z.string().trim().min(2).max(160),
  count: z.number().int().min(4).max(20).default(8),
  documentId: z.number().int().positive().nullable().optional(),
});

app.post(
  '/api/flashcards/generate',
  requireAuth,
  aiLimiter,
  async (req: AuthRequest, res: Response) => {
    const parsed = flashcardsGenerateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid topic and card count (4-20).' });
      return;
    }

    const { topic, count, documentId } = parsed.data;

    try {
      const profile = await getOrCreateProfile(req.user!.uid, req.user!.email, req.user!.name);

      let docContext: { title: string; extractedText: string } | null = null;
      let verifiedDocId: number | null = null;

      if (documentId) {
        const doc = await getDocumentById(req.user!.uid, documentId);
        if (doc) {
          verifiedDocId = doc.id;
          docContext = { title: doc.title, extractedText: doc.extractedText };
        }
      }

      const generated = await generateFlashcardsWithGemini({
        topic,
        count,
        documentContext: docContext,
        language: profile.preferredLanguage,
      });

      const created = await createFlashcardsBatch(
        req.user!.uid,
        generated.deckTitle,
        topic,
        verifiedDocId,
        generated.cards
      );

      await logStudySession({
        userUid: req.user!.uid,
        activityType: 'flashcards',
        subject: topic,
        durationMinutes: Math.max(8, created.length * 2),
        notes: `Generated ${created.length} flashcards for ${generated.deckTitle}`,
      });

      res.status(201).json({ deckTitle: generated.deckTitle, flashcards: created });
    } catch (error) {
      res.status(getErrorStatus(error)).json({
        error: error instanceof Error ? error.message : 'Failed to generate flashcards.',
      });
    }
  }
);

const flashcardManualSchema = z.object({
  deckTitle: z.string().trim().min(1).max(140),
  topic: z.string().trim().min(1).max(120),
  front: z.string().trim().min(2).max(800),
  back: z.string().trim().min(2).max(1200),
});

app.post('/api/flashcards', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = flashcardManualSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please fill in deck title, topic, question, and answer.' });
    return;
  }

  try {
    const [card] = await createFlashcardsBatch(
      req.user!.uid,
      parsed.data.deckTitle,
      parsed.data.topic,
      null,
      [{ front: parsed.data.front, back: parsed.data.back }]
    );
    res.status(201).json({ flashcard: card });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to create flashcard.',
    });
  }
});

const flashcardUpdateSchema = z
  .object({
    status: z.enum(['new', 'learned', 'revision']).optional(),
    front: z.string().trim().min(2).max(800).optional(),
    back: z.string().trim().min(2).max(1200).optional(),
    deckTitle: z.string().trim().min(1).max(140).optional(),
    topic: z.string().trim().min(1).max(120).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update.',
  });

app.patch('/api/flashcards/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid flashcard ID.' });
    return;
  }

  const parsed = flashcardUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid flashcard update payload.' });
    return;
  }

  try {
    const updated = await updateFlashcard(req.user!.uid, id, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Flashcard not found.' });
      return;
    }
    res.json({ flashcard: updated });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to update flashcard.',
    });
  }
});

app.delete('/api/flashcards/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid flashcard ID.' });
    return;
  }

  try {
    const deleted = await deleteFlashcard(req.user!.uid, id);
    if (!deleted) {
      res.status(404).json({ error: 'Flashcard not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to delete flashcard.',
    });
  }
});

/* ==================== PERSONALIZED STUDY PLANNER ==================== */

app.get('/api/tasks', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tasks = await listStudyTasks(req.user!.uid);
    res.json({ tasks });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load study tasks.',
    });
  }
});

const createTaskSchema = z.object({
  subject: z.string().trim().min(1).max(120),
  topic: z.string().trim().min(1).max(200),
  description: z.string().trim().max(500).default(''),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.'),
  estimatedMinutes: z.number().int().min(10).max(480).default(45),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
});

app.post('/api/tasks', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = createTaskSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter valid subject, topic, and due date.' });
    return;
  }

  try {
    const task = await createStudyTask({
      userUid: req.user!.uid,
      ...parsed.data,
    });
    res.status(201).json({ task });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to create study task.',
    });
  }
});

const generatePlanSchema = z.object({
  subjects: z.array(z.string().trim().min(1).max(120)).min(1).max(10),
  examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dailyGoalMinutes: z.number().int().min(30).max(480).default(90),
  focusNotes: z.string().trim().max(500).optional(),
});

app.post(
  '/api/tasks/generate-plan',
  requireAuth,
  aiLimiter,
  async (req: AuthRequest, res: Response) => {
    const parsed = generatePlanSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: 'Please specify at least one subject and a valid target date.' });
      return;
    }

    try {
      const startDate = new Date().toISOString().slice(0, 10);
      const planTasks = await generateStudyPlanWithGemini({
        subjects: parsed.data.subjects,
        examDate: parsed.data.examDate,
        dailyGoalMinutes: parsed.data.dailyGoalMinutes,
        focusNotes: parsed.data.focusNotes,
        startDate,
      });

      const createdTasks = await createStudyTasksBatch(req.user!.uid, planTasks);
      res.status(201).json({ tasks: createdTasks });
    } catch (error) {
      res.status(getErrorStatus(error)).json({
        error: error instanceof Error ? error.message : 'Failed to generate AI study plan.',
      });
    }
  }
);

const updateTaskSchema = z
  .object({
    subject: z.string().trim().min(1).max(120).optional(),
    topic: z.string().trim().min(1).max(200).optional(),
    description: z.string().trim().max(500).optional(),
    dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    estimatedMinutes: z.number().int().min(10).max(480).optional(),
    priority: z.enum(['low', 'medium', 'high']).optional(),
    completed: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update.',
  });

app.patch('/api/tasks/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid task ID.' });
    return;
  }

  const parsed = updateTaskSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid task update data.' });
    return;
  }

  try {
    const task = await updateStudyTask(req.user!.uid, id, parsed.data);
    if (!task) {
      res.status(404).json({ error: 'Study task not found.' });
      return;
    }

    if (parsed.data.completed === true) {
      await logStudySession({
        userUid: req.user!.uid,
        activityType: 'study_task',
        subject: task.subject,
        durationMinutes: task.estimatedMinutes,
        notes: `Completed: ${task.topic}`,
      });
    }

    res.json({ task });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to update study task.',
    });
  }
});

app.delete('/api/tasks/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid task ID.' });
    return;
  }

  try {
    const deleted = await deleteStudyTask(req.user!.uid, id);
    if (!deleted) {
      res.status(404).json({ error: 'Study task not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to delete study task.',
    });
  }
});

/* ==================== PROGRESS DASHBOARD ==================== */

app.get('/api/progress', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const progress = await getStudentProgress(req.user!.uid);
    res.json(progress);
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load learning progress.',
    });
  }
});

app.get('/api/progress/stats', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const progress = await getStudentProgress(req.user!.uid);
    res.json({
      summary: progress.summary,
      flashcardStats: progress.flashcardStats,
      subjectBreakdown: progress.subjectBreakdown,
      completedTopics: progress.completedTopics,
      pendingTopics: progress.pendingTopics,
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load dashboard statistics.',
    });
  }
});

app.get('/api/progress/quizzes', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const [progress, history] = await Promise.all([
      getStudentProgress(req.user!.uid),
      listQuizAttemptHistory(req.user!.uid),
    ]);
    res.json({
      quizzesCreated: progress.summary.quizzesCreated,
      quizAttemptsCount: progress.summary.quizAttemptsCount,
      averageQuizScore: progress.summary.averageQuizScore,
      quizTrend: progress.quizTrend,
      weakTopics: progress.weakTopics,
      history,
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load quiz performance.',
    });
  }
});

app.get('/api/progress/activity', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const progress = await getStudentProgress(req.user!.uid);
    res.json({
      totalStudyMinutes: progress.summary.totalStudyMinutes,
      dailyActivity: progress.dailyActivity,
      recentSessions: progress.recentSessions,
      recentDocuments: progress.recentDocuments,
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load learning activity.',
    });
  }
});

/* ==================== FLOATING STUDY & WEBSITE SUPPORT CHATBOT (STATELESS / ZERO DB WRITES) ==================== */

const widgetChatSchema = z.object({
  message: z.string().trim().min(1, 'Please enter a message.').max(2000, 'Message is too long.'),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().trim().min(1).max(6000),
      })
    )
    .max(10)
    .default([]),
  currentRoute: z.string().trim().max(60).optional(),
});

function inferSuggestedRoute(
  userMessage: string,
  replyText: string,
  isAuthenticated: boolean
): { route: string; label: string } | null {
  const combined = `${userMessage} ${replyText}`.toLowerCase();
  if (/(pdf|upload|document|summary|summarize|smart notes|exam notes)/i.test(combined)) {
    return {
      route: isAuthenticated ? '/pdf-analyzer' : '/login',
      label: isAuthenticated ? 'Open PDF Analyzer' : 'Sign In for PDF Analyzer',
    };
  }
  if (/(quiz|mcq|practice test|mock test)/i.test(combined)) {
    return {
      route: isAuthenticated ? '/quizzes' : '/login',
      label: isAuthenticated ? 'Open Quiz Generator' : 'Sign In for Quizzes',
    };
  }
  if (/(flashcard|flip card|active recall|memoriz)/i.test(combined)) {
    return {
      route: isAuthenticated ? '/flashcards' : '/login',
      label: isAuthenticated ? 'Open Flashcards' : 'Sign In for Flashcards',
    };
  }
  if (/(planner|schedule|routine|timetable|exam date)/i.test(combined)) {
    return {
      route: isAuthenticated ? '/planner' : '/login',
      label: isAuthenticated ? 'Open Study Planner' : 'Sign In for Study Planner',
    };
  }
  if (/(progress|analytics|score trend|statistics|weak topic)/i.test(combined)) {
    return {
      route: isAuthenticated ? '/progress' : '/login',
      label: isAuthenticated ? 'View Progress Dashboard' : 'Sign In for Progress',
    };
  }
  if (!isAuthenticated && /(login|sign in|signup|sign up|account|register)/i.test(combined)) {
    return { route: '/login', label: 'Go to Login' };
  }
  return null;
}

app.post(
  '/api/assistant/widget',
  optionalAuth,
  widgetLimiter,
  async (req: AuthRequest, res: Response) => {
    const parsed = widgetChatSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || 'Please enter a valid message.';
      res.status(400).json({ error: firstIssue });
      return;
    }

    try {
      // Strictly READ-ONLY personalization for verified signed-in students (ZERO database writes)
      let studentContext: WidgetStudentContext | null = null;
      if (req.user?.uid) {
        try {
          const [docs, userQuizzes, quizHistory, cards, tasks] = await Promise.all([
            listDocuments(req.user.uid),
            listQuizzesWithAttempts(req.user.uid),
            listQuizAttemptHistory(req.user.uid),
            listFlashcards(req.user.uid),
            listStudyTasks(req.user.uid),
          ]);

          const attemptsCount = quizHistory.length;
          const averageQuizScore =
            attemptsCount > 0
              ? Math.round(
                  quizHistory.reduce((sum, item) => sum + item.percentage, 0) / attemptsCount
                )
              : 0;

          studentContext = {
            studentName: req.user.name,
            documents: docs.slice(0, 5).map((d) => ({
              title: d.title,
              subject: d.subject,
              summary: d.summary || '',
              keyConcepts: Array.isArray(d.keyConcepts) ? d.keyConcepts : [],
            })),
            stats: {
              documentsCount: docs.length,
              quizzesCreated: userQuizzes.length,
              quizAttemptsCount: attemptsCount,
              averageQuizScore,
              flashcardsCount: cards.length,
              flashcardsLearned: cards.filter((c) => c.status === 'learned').length,
              completedTasksCount: tasks.filter((t) => t.completed).length,
              pendingTasksCount: tasks.filter((t) => !t.completed).length,
            },
          };
        } catch (readErr) {
          console.warn('Widget read-only context lookup skipped:', readErr);
        }
      }

      const reply = await generateWidgetAssistantReply({
        message: parsed.data.message,
        history: parsed.data.history,
        currentRoute: parsed.data.currentRoute,
        studentContext,
      });

      const suggestedAction = inferSuggestedRoute(
        parsed.data.message,
        reply,
        Boolean(req.user?.uid)
      );

      res.json({
        reply,
        personalized: Boolean(studentContext),
        suggestedAction,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      res.status(getErrorStatus(error)).json({
        error:
          error instanceof Error
            ? error.message
            : 'An unexpected server error occurred while reaching AI StudyMate Assistant.',
        code: getErrorCode(error),
      });
    }
  }
);

// Always return JSON for unmatched /api/* routes instead of empty or HTML fallback responses
app.all('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({
    error: 'API endpoint not found.',
    code: 'NOT_FOUND',
  });
});

// Express error handler (Multer limits, malformed JSON, etc.)
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      res.status(400).json({ error: 'PDF file exceeds the 20 MB upload limit.' });
      return;
    }
    res.status(400).json({ error: err.message });
    return;
  }
  if (err instanceof Error) {
    console.error('Unhandled API error:', err);
    res.status(400).json({ error: err.message });
    return;
  }
  res.status(500).json({ error: 'An unexpected server error occurred.' });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AI StudyMate server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
