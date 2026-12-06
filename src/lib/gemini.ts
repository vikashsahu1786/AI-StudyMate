import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';

const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';
const DEFAULT_TIMEOUT_MS = 30_000;
const PDF_TIMEOUT_MS = 45_000;

let primaryQuotaCooldownUntil = 0;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiServiceError(
      'GEMINI_API_KEY is not configured on the server. Please add it in Settings > Secrets.',
      503,
      'API_CONFIG_ERROR'
    );
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getRawErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isQuotaError(error: unknown): boolean {
  const raw = getRawErrorMessage(error);
  return (
    raw.includes('RESOURCE_EXHAUSTED') ||
    raw.includes('"code":429') ||
    raw.includes('429') ||
    raw.toLowerCase().includes('quota exceeded')
  );
}

function isModelNotFoundError(error: unknown): boolean {
  const raw = getRawErrorMessage(error);
  return raw.includes('NOT_FOUND') || raw.includes('"code":404');
}

function isRetryableGeminiError(error: unknown): boolean {
  const raw = getRawErrorMessage(error);
  return (
    raw.includes('503') ||
    raw.includes('UNAVAILABLE') ||
    raw.includes('DEADLINE_EXCEEDED') ||
    raw.includes('ECONNRESET') ||
    raw.includes('ECONNREFUSED') ||
    raw.includes('ETIMEDOUT') ||
    raw.includes('fetch failed')
  );
}

async function withTimeout<T>(operation: () => Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation(),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`GEMINI_TIMEOUT: Request exceeded ${Math.round(timeoutMs / 1000)}s.`));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function withRetry<T>(operation: () => Promise<T>, maxRetries = 1): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt < maxRetries && isRetryableGeminiError(error)) {
        const delayMs = 600 * Math.pow(2, attempt);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
      throw error;
    }
  }
  throw lastError;
}

type GenerateContentInput = Omit<
  Parameters<GoogleGenAI['models']['generateContent']>[0],
  'model'
>;

async function generateContentWithFallback(
  ai: GoogleGenAI,
  request: GenerateContentInput,
  timeoutMs = DEFAULT_TIMEOUT_MS
) {
  const now = Date.now();
  const modelOrder =
    now < primaryQuotaCooldownUntil
      ? [FALLBACK_MODEL, PRIMARY_MODEL]
      : [PRIMARY_MODEL, FALLBACK_MODEL];

  let lastError: unknown;

  for (let i = 0; i < modelOrder.length; i++) {
    const model = modelOrder[i];
    try {
      return await withRetry(
        () =>
          withTimeout(
            () =>
              ai.models.generateContent({
                ...request,
                model,
              }),
            timeoutMs
          ),
        1
      );
    } catch (error) {
      lastError = error;
      const quotaHit = isQuotaError(error);
      if (quotaHit && model === PRIMARY_MODEL) {
        primaryQuotaCooldownUntil = Date.now() + 10 * 60 * 1000;
      }

      const canFallback =
        i < modelOrder.length - 1 &&
        (quotaHit || isRetryableGeminiError(error) || isModelNotFoundError(error));

      if (canFallback) {
        console.warn(
          `Gemini model "${model}" unavailable (${quotaHit ? 'quota limit' : 'transient error'}); falling back to "${modelOrder[i + 1]}".`
        );
        continue;
      }

      throw error;
    }
  }

  throw lastError;
}

function buildConversationContents(
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  currentMessage: string,
  maxTurns: number
): Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> {
  const normalized: Array<{ role: 'user' | 'model'; text: string }> = [];

  for (const item of history.slice(-maxTurns)) {
    const text = item.content.trim();
    if (!text) continue;
    const role: 'user' | 'model' = item.role === 'assistant' ? 'model' : 'user';
    if (normalized.length === 0 && role === 'model') {
      continue;
    }
    const prev = normalized[normalized.length - 1];
    if (prev && prev.role === role) {
      if (prev.text !== text) {
        prev.text = `${prev.text}\n\n${text}`;
      }
    } else {
      normalized.push({ role, text });
    }
  }

  const trimmedCurrent = currentMessage.trim();
  const last = normalized[normalized.length - 1];
  if (last && last.role === 'user') {
    if (last.text !== trimmedCurrent) {
      last.text = `${last.text}\n\n${trimmedCurrent}`;
    }
  } else {
    normalized.push({ role: 'user', text: trimmedCurrent });
  }

  return normalized.map((entry) => ({
    role: entry.role,
    parts: [{ text: entry.text }],
  }));
}

function safeParseJson<T>(rawText: string | undefined, schema: z.ZodType<T>, label: string): T {
  const trimmed = (rawText ?? '').trim();
  if (!trimmed) {
    throw new GeminiServiceError(
      `Gemini AI returned an empty ${label} response. Please try again.`,
      502,
      'EMPTY_RESPONSE'
    );
  }

  // Strip accidental markdown code fences if present
  const cleaned = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new GeminiServiceError(
      `Gemini AI returned malformed JSON for ${label}. Please try again.`,
      502,
      'EMPTY_RESPONSE'
    );
  }

  const validated = schema.safeParse(parsed);
  if (!validated.success) {
    console.error(`Gemini ${label} schema validation failed:`, validated.error.flatten());
    throw new GeminiServiceError(
      `Gemini AI returned an incomplete ${label} structure. Please try again.`,
      502,
      'EMPTY_RESPONSE'
    );
  }

  return validated.data;
}

export type GeminiErrorCode =
  | 'API_CONFIG_ERROR'
  | 'API_QUOTA_EXCEEDED'
  | 'API_TIMEOUT'
  | 'API_CONNECTION_ERROR'
  | 'INVALID_MODEL'
  | 'EMPTY_RESPONSE'
  | 'SERVER_ERROR';

export class GeminiServiceError extends Error {
  statusCode: number;
  code: GeminiErrorCode;

  constructor(message: string, statusCode = 500, code: GeminiErrorCode = 'SERVER_ERROR') {
    super(message);
    this.name = 'GeminiServiceError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

function normalizeGeminiError(error: unknown, fallbackMessage: string): GeminiServiceError {
  if (error instanceof GeminiServiceError) {
    return error;
  }

  const raw = getRawErrorMessage(error);
  console.error('Gemini API error:', error);

  if (raw.includes('GEMINI_API_KEY')) {
    return new GeminiServiceError(raw, 503, 'API_CONFIG_ERROR');
  }
  if (
    raw.includes('API_KEY_INVALID') ||
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('UNAUTHENTICATED') ||
    raw.includes('"code":403') ||
    raw.includes('"code":401')
  ) {
    return new GeminiServiceError(
      'Gemini API authentication failed. Please check your GEMINI_API_KEY in Settings > Secrets.',
      503,
      'API_CONFIG_ERROR'
    );
  }
  if (isQuotaError(error)) {
    return new GeminiServiceError(
      'Gemini API free-tier quota limit reached. Please try again later or select a billing-enabled API key in Settings > Secrets.',
      429,
      'API_QUOTA_EXCEEDED'
    );
  }
  if (
    raw.includes('GEMINI_TIMEOUT') ||
    raw.includes('DEADLINE_EXCEEDED') ||
    raw.includes('ETIMEDOUT') ||
    raw.includes('AbortError')
  ) {
    return new GeminiServiceError(
      'The AI request timed out while waiting for Gemini. Please try again.',
      504,
      'API_TIMEOUT'
    );
  }
  if (isModelNotFoundError(error)) {
    return new GeminiServiceError(
      'The configured Gemini AI model is currently unavailable. Please try again shortly.',
      502,
      'INVALID_MODEL'
    );
  }
  if (
    raw.includes('fetch failed') ||
    raw.includes('ECONNREFUSED') ||
    raw.includes('ENOTFOUND') ||
    raw.includes('ECONNRESET') ||
    raw.includes('UNAVAILABLE') ||
    raw.includes('"code":503')
  ) {
    return new GeminiServiceError(
      'Unable to connect to the Gemini AI service right now. Please try again in a moment.',
      502,
      'API_CONNECTION_ERROR'
    );
  }
  if (
    raw.includes('malformed JSON') ||
    raw.includes('incomplete') ||
    raw.includes('empty') ||
    raw.includes('SAFETY')
  ) {
    return new GeminiServiceError(
      'Gemini AI returned an empty or blocked response. Please try rephrasing your question.',
      502,
      'EMPTY_RESPONSE'
    );
  }
  return new GeminiServiceError(fallbackMessage, 500, 'SERVER_ERROR');
}

/* ==================== 1. PDF SUMMARIZATION & EXAM NOTES ==================== */

const pdfAnalysisSchema = z.object({
  extractedText: z.string().optional(),
  summary: z.string().min(1),
  keyConcepts: z.array(z.string().min(1)).default([]),
  examNotes: z.string().default(''),
  topicsAndDefinitions: z
    .array(
      z.object({
        topic: z.string().min(1),
        definition: z.string().min(1),
      })
    )
    .default([]),
});

export interface PdfAnalysisResult {
  extractedText?: string;
  summary: string;
  keyConcepts: string[];
  examNotes: string;
  topicsAndDefinitions: Array<{ topic: string; definition: string }>;
}

export async function analyzePdfWithGemini(params: {
  title: string;
  subject: string;
  extractedText: string;
  pdfBase64?: string;
  language?: string;
}): Promise<PdfAnalysisResult> {
  try {
    const ai = getGeminiClient();
    const langInstruction =
      params.language && params.language !== 'English'
        ? `Respond in ${params.language}.`
        : 'Respond in clear academic English.';

    const promptText = `You are an expert university academic tutor and exam-preparation strategist.
Analyze the following study document titled "${params.title}" (Subject: ${params.subject}).
${langInstruction}

Return a structured JSON object with:
1. "summary": A crisp, high-retention executive summary (2-3 paragraphs) capturing the core thesis, formulas/mechanisms, and conclusions.
2. "keyConcepts": An array of 6 to 10 high-priority exam concepts (concise, concrete phrases).
3. "examNotes": Comprehensive, exam-oriented study notes formatted in clean Markdown with headings (##), bullet points, key formulas or steps, common exam pitfalls, and quick revision takeaways.
4. "topicsAndDefinitions": An array of 6 to 10 important terms/topics paired with crisp, exam-ready definitions.
${
  params.pdfBase64 && params.extractedText.trim().length < 150
    ? '5. "extractedText": Also transcribe the readable text from the attached PDF document accurately.'
    : ''
}`;

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

    if (params.pdfBase64 && params.extractedText.trim().length < 150) {
      parts.push({
        inlineData: {
          mimeType: 'application/pdf',
          data: params.pdfBase64,
        },
      });
      parts.push({ text: promptText });
    } else {
      const clipped = params.extractedText.slice(0, 60000);
      parts.push({
        text: `${promptText}\n\n--- DOCUMENT CONTENT ---\n${clipped}`,
      });
    }

    const response = await generateContentWithFallback(
      ai,
      {
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              extractedText: { type: Type.STRING },
              summary: { type: Type.STRING },
              keyConcepts: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              examNotes: { type: Type.STRING },
              topicsAndDefinitions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    topic: { type: Type.STRING },
                    definition: { type: Type.STRING },
                  },
                  required: ['topic', 'definition'],
                },
              },
            },
            required: ['summary', 'keyConcepts', 'examNotes', 'topicsAndDefinitions'],
          },
        },
      },
      PDF_TIMEOUT_MS
    );

    const validated = safeParseJson(response.text, pdfAnalysisSchema, 'PDF analysis');
    return {
      extractedText: validated.extractedText,
      summary: validated.summary.trim(),
      keyConcepts: validated.keyConcepts.map((c) => c.trim()).filter(Boolean),
      examNotes: validated.examNotes.trim(),
      topicsAndDefinitions: validated.topicsAndDefinitions
        .map((item) => ({
          topic: item.topic.trim(),
          definition: item.definition.trim(),
        }))
        .filter((item) => item.topic && item.definition),
    };
  } catch (error) {
    throw normalizeGeminiError(error, 'Failed to analyze PDF with Gemini AI.');
  }
}

/* ==================== 2. ACADEMIC CHATBOT ==================== */

export async function generateTutorReply(params: {
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  message: string;
  documentContext?: { title: string; summary: string; extractedText: string } | null;
  language?: string;
}): Promise<string> {
  try {
    const ai = getGeminiClient();
    const langInstruction =
      params.language && params.language !== 'English'
        ? `Reply in ${params.language}.`
        : 'Reply in clear, approachable academic English.';

    const docSection = params.documentContext
      ? `\n\nThe student has attached their uploaded study document for context:
Document Title: ${params.documentContext.title}
Document Summary: ${params.documentContext.summary}
Document Excerpt:
${params.documentContext.extractedText.slice(0, 35000)}

Prioritize answering from this document when relevant, and cite concepts from it directly.`
      : '';

    const systemInstruction = `You are AI StudyMate, a patient, rigorous university-level academic learning assistant.
- Explain difficult concepts in simple, intuitive language first, then build to technical depth.
- Provide clear step-by-step solutions for math, science, programming, and engineering problems.
- Always include concrete worked examples or real-world analogies when explaining a concept.
- Format your response cleanly with Markdown headings, numbered steps, code blocks (when relevant), and concise bullet takeaways.
- ${langInstruction}${docSection}`;

    const contents = buildConversationContents(params.history, params.message, 12);

    const response = await generateContentWithFallback(ai, {
      contents,
      config: {
        systemInstruction,
      },
    });

    const text = response.text?.trim();
    if (!text) {
      throw new GeminiServiceError(
        'AI StudyMate returned an empty response. Please try asking again.',
        502,
        'EMPTY_RESPONSE'
      );
    }
    return text;
  } catch (error) {
    throw normalizeGeminiError(error, 'Failed to get a response from AI Learning Assistant.');
  }
}

/* ==================== 3. STRUCTURED TOPIC EXPLANATIONS ==================== */

const topicExplanationSchema = z.object({
  topic: z.string().trim().min(1),
  simpleOverview: z.string().trim().min(1),
  stepByStepExplanation: z.array(z.string()).default([]),
  workedExample: z.string().trim().default(''),
  keyTakeaways: z.array(z.string()).default([]),
  commonMistakes: z.array(z.string()).default([]),
});

export type TopicExplanationResult = z.infer<typeof topicExplanationSchema>;

export async function explainTopicWithGemini(params: {
  topic: string;
  level?: 'beginner' | 'intermediate' | 'advanced';
  subject?: string;
  documentContext?: { title: string; extractedText: string } | null;
  language?: string;
}): Promise<TopicExplanationResult> {
  try {
    const ai = getGeminiClient();
    const level = params.level ?? 'intermediate';
    const langInstruction =
      params.language && params.language !== 'English'
        ? `Respond in ${params.language}.`
        : 'Respond in clear academic English.';

    const docBlock = params.documentContext
      ? `\nReference this uploaded document ("${params.documentContext.title}") where relevant:\n${params.documentContext.extractedText.slice(0, 30000)}`
      : '';

    const prompt = `Explain the academic topic "${params.topic}"${
      params.subject ? ` (Subject: ${params.subject})` : ''
    } at an "${level}" student level.
${langInstruction}
Return structured JSON with:
- "topic": Clean formatted title of the topic
- "simpleOverview": Clear 1-paragraph intuitive explanation in simple language
- "stepByStepExplanation": Array of 4 to 6 ordered, thorough step-by-step conceptual points
- "workedExample": A concrete worked example, numerical walkthrough, or real-world analogy
- "keyTakeaways": Array of 3 to 5 crisp exam-ready takeaways
- "commonMistakes": Array of 2 to 4 common student misconceptions to avoid${docBlock}`;

    const response = await generateContentWithFallback(ai, {
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            topic: { type: Type.STRING },
            simpleOverview: { type: Type.STRING },
            stepByStepExplanation: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            workedExample: { type: Type.STRING },
            keyTakeaways: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            commonMistakes: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: [
            'topic',
            'simpleOverview',
            'stepByStepExplanation',
            'workedExample',
            'keyTakeaways',
            'commonMistakes',
          ],
        },
      },
    });

    const validated = safeParseJson(response.text, topicExplanationSchema, 'topic explanation');
    return {
      topic: validated.topic.trim(),
      simpleOverview: validated.simpleOverview.trim(),
      stepByStepExplanation: validated.stepByStepExplanation.map((s) => s.trim()).filter(Boolean),
      workedExample: validated.workedExample.trim(),
      keyTakeaways: validated.keyTakeaways.map((s) => s.trim()).filter(Boolean),
      commonMistakes: validated.commonMistakes.map((s) => s.trim()).filter(Boolean),
    };
  } catch (error) {
    throw normalizeGeminiError(error, 'Failed to explain topic with Gemini AI.');
  }
}

/* ==================== 4. QUIZ GENERATION ==================== */

const quizResponseSchema = z.object({
  title: z.string().optional(),
  questions: z.array(
    z.object({
      question: z.string().min(1),
      options: z.array(z.string().min(1)).length(4),
      correctIndex: z.number().int().min(0).max(3),
      explanation: z.string().min(1),
      topicTag: z.string().min(1),
    })
  ),
});

export interface GeneratedQuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topicTag: string;
}

export async function generateQuizWithGemini(params: {
  topic: string;
  difficulty: 'easy' | 'medium' | 'hard';
  count: number;
  documentContext?: { title: string; extractedText: string } | null;
  language?: string;
}): Promise<{ title: string; questions: GeneratedQuizQuestion[] }> {
  try {
    const ai = getGeminiClient();
    const langInstruction =
      params.language && params.language !== 'English'
        ? `Write all questions, options, and explanations in ${params.language}.`
        : 'Write in crisp academic English.';

    const sourceBlock = params.documentContext
      ? `Base the quiz strictly on the following uploaded document ("${params.documentContext.title}") focusing on "${params.topic}":\n\n${params.documentContext.extractedText.slice(0, 40000)}`
      : `Create an exam-quality quiz on the academic topic: "${params.topic}".`;

    const prompt = `Generate exactly ${params.count} multiple-choice questions at "${params.difficulty}" difficulty level.
${langInstruction}
- Easy: foundational definitions, core concepts, direct recall.
- Medium: conceptual application, comparisons, multi-step reasoning.
- Hard: edge cases, analytical problem-solving, exam-level synthesis.
- Every question MUST have exactly 4 distinct answer options.
- "correctIndex" must be an integer 0, 1, 2, or 3 corresponding to the right option.
- "explanation" must clearly justify why the correct option is right and why key distractors are wrong.
- "topicTag" must be a concise 2-4 word subtopic label (used to track weak topics).

${sourceBlock}`;

    const response = await generateContentWithFallback(ai, {
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  options: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  correctIndex: { type: Type.INTEGER },
                  explanation: { type: Type.STRING },
                  topicTag: { type: Type.STRING },
                },
                required: ['question', 'options', 'correctIndex', 'explanation', 'topicTag'],
              },
            },
          },
          required: ['title', 'questions'],
        },
      },
    });

    const parsed = safeParseJson(response.text, quizResponseSchema, 'quiz');
    const validQuestions = parsed.questions.slice(0, params.count);

    if (validQuestions.length === 0) {
      throw new Error('Could not generate valid quiz questions. Please refine the topic.');
    }

    return {
      title: parsed.title?.trim() || `${params.topic} (${params.difficulty})`,
      questions: validQuestions,
    };
  } catch (error) {
    throw normalizeGeminiError(error, 'Failed to generate quiz with Gemini AI.');
  }
}

/* ==================== 5. FLASHCARD GENERATION ==================== */

const flashcardsResponseSchema = z.object({
  deckTitle: z.string().optional(),
  cards: z.array(
    z.object({
      front: z.string().min(1),
      back: z.string().min(1),
    })
  ),
});

export async function generateFlashcardsWithGemini(params: {
  topic: string;
  count: number;
  documentContext?: { title: string; extractedText: string } | null;
  language?: string;
}): Promise<{ deckTitle: string; cards: Array<{ front: string; back: string }> }> {
  try {
    const ai = getGeminiClient();
    const langInstruction =
      params.language && params.language !== 'English'
        ? `Write all flashcards in ${params.language}.`
        : 'Write in concise, high-retention academic English.';

    const sourceBlock = params.documentContext
      ? `Generate flashcards directly from this uploaded document ("${params.documentContext.title}") focusing on "${params.topic}":\n\n${params.documentContext.extractedText.slice(0, 40000)}`
      : `Generate active-recall flashcards for studying: "${params.topic}".`;

    const prompt = `Create exactly ${params.count} active-recall flashcards.
${langInstruction}
- "front": A focused, specific question, term, formula prompt, or conceptual challenge (1-2 sentences).
- "back": A crisp, accurate, exam-ready answer with key formula or example (2-4 sentences max).

${sourceBlock}`;

    const response = await generateContentWithFallback(ai, {
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            deckTitle: { type: Type.STRING },
            cards: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  front: { type: Type.STRING },
                  back: { type: Type.STRING },
                },
                required: ['front', 'back'],
              },
            },
          },
          required: ['deckTitle', 'cards'],
        },
      },
    });

    const parsed = safeParseJson(response.text, flashcardsResponseSchema, 'flashcards');
    const validCards = parsed.cards
      .map((c) => ({ front: c.front.trim(), back: c.back.trim() }))
      .filter((c) => c.front && c.back);

    if (validCards.length === 0) {
      throw new Error('Could not generate flashcards. Please try a different topic.');
    }

    return {
      deckTitle: parsed.deckTitle?.trim() || params.topic,
      cards: validCards.slice(0, params.count),
    };
  } catch (error) {
    throw normalizeGeminiError(error, 'Failed to generate flashcards with Gemini AI.');
  }
}

/* ==================== 6. PERSONALIZED STUDY PLANNING ==================== */

const studyPlanResponseSchema = z.object({
  tasks: z.array(
    z.object({
      subject: z.string().min(1),
      topic: z.string().min(1),
      description: z.string().default(''),
      dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      estimatedMinutes: z.number().int().min(10).max(480),
      priority: z.string(),
    })
  ),
});

export interface GeneratedPlanTask {
  subject: string;
  topic: string;
  description: string;
  dueDate: string;
  estimatedMinutes: number;
  priority: 'low' | 'medium' | 'high';
}

export async function generateStudyPlanWithGemini(params: {
  subjects: string[];
  examDate: string;
  dailyGoalMinutes: number;
  focusNotes?: string;
  startDate: string;
}): Promise<GeneratedPlanTask[]> {
  try {
    const ai = getGeminiClient();

    const prompt = `You are an expert academic study planner. Build a realistic, balanced study schedule from ${params.startDate} up to ${params.examDate}.
Subjects / Syllabus Topics: ${params.subjects.join(', ')}
Daily Study Budget: ${params.dailyGoalMinutes} minutes/day
Additional Student Notes: ${params.focusNotes || 'Focus on core fundamentals first, followed by practice and revision.'}

Return 6 to 10 concrete, well-paced study tasks distributed across upcoming dates (YYYY-MM-DD format between ${params.startDate} and ${params.examDate}).
Include active revision and mock practice sessions near the exam date.
Each task must have:
- "subject": Subject name
- "topic": Specific actionable study topic
- "description": 1-2 sentence study instruction (what to read, derive, or practice)
- "dueDate": Date string strictly in YYYY-MM-DD format
- "estimatedMinutes": Integer between 20 and ${Math.max(30, Math.min(180, params.dailyGoalMinutes))}
- "priority": "low" | "medium" | "high"`;

    const response = await generateContentWithFallback(ai, {
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            tasks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  subject: { type: Type.STRING },
                  topic: { type: Type.STRING },
                  description: { type: Type.STRING },
                  dueDate: { type: Type.STRING },
                  estimatedMinutes: { type: Type.INTEGER },
                  priority: { type: Type.STRING },
                },
                required: [
                  'subject',
                  'topic',
                  'description',
                  'dueDate',
                  'estimatedMinutes',
                  'priority',
                ],
              },
            },
          },
          required: ['tasks'],
        },
      },
    });

    const parsed = safeParseJson(response.text, studyPlanResponseSchema, 'study plan');
    const validTasks = parsed.tasks.map((t) => ({
      subject: t.subject.trim(),
      topic: t.topic.trim(),
      description: t.description.trim(),
      dueDate: t.dueDate,
      estimatedMinutes: Math.max(15, Math.min(240, Number(t.estimatedMinutes) || 45)),
      priority: (['low', 'medium', 'high'].includes(t.priority.toLowerCase())
        ? t.priority.toLowerCase()
        : 'medium') as 'low' | 'medium' | 'high',
    }));

    if (validTasks.length === 0) {
      throw new Error('Could not generate a study schedule. Check your dates and subjects.');
    }
    return validTasks;
  } catch (error) {
    throw normalizeGeminiError(error, 'Failed to generate AI study plan.');
  }
}

/* ==================== 7. FLOATING STUDY & WEBSITE SUPPORT CHATBOT ==================== */

export interface WidgetStudentContext {
  studentName?: string;
  documents: Array<{
    title: string;
    subject: string;
    summary: string;
    keyConcepts: string[];
  }>;
  stats: {
    documentsCount: number;
    quizzesCreated: number;
    quizAttemptsCount: number;
    averageQuizScore: number;
    flashcardsCount: number;
    flashcardsLearned: number;
    completedTasksCount: number;
    pendingTasksCount: number;
  };
}

export async function generateWidgetAssistantReply(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  currentRoute?: string;
  studentContext?: WidgetStudentContext | null;
}): Promise<string> {
  try {
    const ai = getGeminiClient();

    const routeNote = params.currentRoute
      ? `The user is currently viewing route: "${params.currentRoute}".`
      : '';

    let personalizedBlock =
      'Authentication Status: Guest visitor (not signed in). Do NOT claim access to any uploaded PDFs, quiz scores, flashcards, or progress statistics. Invite the user to sign in and open the relevant tool when they ask about personal files or stats.';

    if (params.studentContext) {
      const { studentName, documents, stats } = params.studentContext;
      const docSummaryLines =
        documents.length > 0
          ? documents
              .slice(0, 5)
              .map(
                (doc, i) =>
                  `${i + 1}. "${doc.title}" (Subject: ${doc.subject}) — Summary: ${doc.summary.slice(0, 320)}${
                    doc.keyConcepts.length > 0
                      ? ` | Key concepts: ${doc.keyConcepts.slice(0, 5).join(', ')}`
                      : ''
                  }`
              )
              .join('\n')
          : 'No PDFs uploaded yet.';

      personalizedBlock = `Authentication Status: Verified signed-in student${studentName ? ` (${studentName})` : ''}.
Verified read-only learning summary for THIS student only (never invent numbers beyond what is listed here):
- Uploaded PDFs: ${stats.documentsCount}
- Quizzes created: ${stats.quizzesCreated} | Quiz attempts: ${stats.quizAttemptsCount}${
        stats.quizAttemptsCount > 0 ? ` | Average quiz score: ${stats.averageQuizScore}%` : ''
      }
- Flashcards: ${stats.flashcardsCount} total (${stats.flashcardsLearned} learned)
- Study Planner tasks: ${stats.completedTasksCount} completed, ${stats.pendingTasksCount} pending

Recent uploaded PDFs for this student:
${docSummaryLines}

If the student asks to summarize or generate questions from an uploaded PDF and they have none uploaded yet, politely ask them to upload their PDF in the PDF Analyzer (/pdf-analyzer) first.`;
    }

    const systemInstruction = `You are the official **AI StudyMate Assistant**, serving two roles on the AI StudyMate educational platform:
1. **AI Study Assistant** for university and school students.
2. **Website Support Assistant** for AI StudyMate users.

STRICT PLATFORM FACTS (NEVER INVENT ANYTHING OUTSIDE THESE):
- Platform: **AI StudyMate** — "Learn Smarter. Understand Better. Achieve More." (Strictly an educational AI learning platform, NOT e-commerce.)
- Creators: **Team Vikash** — **Vikash Sahu** (Team Leader) and **Vineet Vishwakarma** (Team Member), **Bansal Institute of Science & Technology, Bhopal** (Hack4Hack Buildathon 1.0).
- Support Email: **vikashsahu1786@gmail.com**
- Pricing & Subscriptions: AI StudyMate is currently a **free academic learning platform** with no paid subscription plans, discounts, or checkout tiers. NEVER invent pricing, offers, or subscription tiers.
- Real Available Workspace Tools (all accessible after signing in via Google Sign-In on /login or /signup):
  • **Student Dashboard** (/dashboard): Overview of uploaded PDFs, quizzes, tasks, and daily study goals.
  • **PDF Analyzer** (/pdf-analyzer): Upload study PDFs up to **20 MB** (.pdf format), extract text (including AI reading fallback for scanned PDFs), generate Smart Summaries, key concepts, exam notes, and topic definitions.
  • **AI Assistant** (/assistant): Full-page academic tutor with saved session history and optional uploaded PDF context.
  • **Quiz Generator** (/quizzes): Generate Easy, Medium, and Hard MCQs from topics or uploaded PDFs, graded server-side with answer explanations and weak-topic tracking.
  • **Flashcards** (/flashcards): Generate or manually add interactive 3D flip flashcards and mark cards as Learned or Needs Revision.
  • **Study Planner** (/planner): Add subjects, exam dates, daily study goals, and generate AI-assisted study schedules.
  • **Progress Dashboard** (/progress): View live quiz score trends, study time, flashcard mastery, and weak-topic diagnostics.
  • **Profile & Settings** (/profile, /settings): Manage college, branch, semester, daily goal minutes, preferred language, difficulty, and light/dark theme.
- Common Troubleshooting Guidance:
  • Login/Signup issues: Use Google Sign-In on the Login or Signup page; ensure browser pop-ups are allowed for the sign-in window.
  • PDF Upload issues: Verify the file is a valid .pdf under 20 MB, ensure you are signed in, and wait for the progress bar to reach 100% while AI notes are generated.
- Privacy Note: Conversations in this floating chatbot are temporary (in-session memory only) and are NOT saved to the database.

LANGUAGE & STYLE RULES:
- Support both **English** and **Hindi** (including Hinglish) naturally. Always respond in the same language the user writes in (if they write in Hindi or Hinglish, reply in clear, natural Hindi/Hinglish; if English, reply in English).
- Keep replies concise, friendly, structured with clean Markdown bullets/steps, and easy to read inside a compact floating chat window.
- For study questions: explain difficult concepts simply with examples, provide practice questions when requested, help explain quiz answers, and suggest study routines.
- NEVER hallucinate progress statistics, unseen PDF contents, or non-existent features.

${routeNote}
${personalizedBlock}`;

    const contents = buildConversationContents(params.history, params.message, 10);

    const response = await generateContentWithFallback(ai, {
      contents,
      config: {
        systemInstruction,
      },
    });

    const text = response.text?.trim();
    if (!text) {
      throw new GeminiServiceError(
        'AI StudyMate Assistant returned an empty reply. Please try again.',
        502,
        'EMPTY_RESPONSE'
      );
    }

    return text;
  } catch (error) {
    throw normalizeGeminiError(error, 'Failed to get a response from AI StudyMate Assistant.');
  }
}

