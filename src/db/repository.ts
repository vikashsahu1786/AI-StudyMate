import { and, asc, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  chatMessages,
  chatSessions,
  documentSummaries,
  flashcards,
  profiles,
  quizAttempts,
  quizQuestions,
  quizzes,
  studySessions,
  studyTasks,
  type TopicDefinition,
  uploadedDocuments,
  userProgress,
  users,
} from './schema.ts';

function dbError(message: string, error: unknown): never {
  console.error(message, error);
  throw new Error(message, { cause: error });
}

/* ==================== USERS & AUTHENTICATION ==================== */

export async function findUserByEmail(email: string) {
  try {
    const normalized = email.trim().toLowerCase();
    const rows = await db.select().from(users).where(eq(users.email, normalized)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    dbError('Failed to look up user account.', error);
  }
}

export async function findUserByUid(uid: string) {
  try {
    const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    dbError('Failed to load user account.', error);
  }
}

export async function upsertUserAccount(params: {
  uid: string;
  email: string;
  authProvider: 'google' | 'password';
  passwordHash?: string | null;
}) {
  try {
    const normalizedEmail = params.email.trim().toLowerCase();
    const existingByUid = await db.select().from(users).where(eq(users.uid, params.uid)).limit(1);
    if (existingByUid.length > 0) {
      const [updated] = await db
        .update(users)
        .set({
          email: normalizedEmail,
          lastLoginAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(users.uid, params.uid))
        .returning();
      return updated;
    }

    const existingByEmail = await db
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);
    if (existingByEmail.length > 0) {
      const [updated] = await db
        .update(users)
        .set({
          lastLoginAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(users.uid, existingByEmail[0].uid))
        .returning();
      return updated;
    }

    const [inserted] = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: normalizedEmail,
        passwordHash: params.passwordHash ?? null,
        authProvider: params.authProvider,
        lastLoginAt: new Date(),
      })
      .returning();
    return inserted;
  } catch (error) {
    dbError('Failed to synchronize user account.', error);
  }
}

export async function createPasswordUser(params: {
  uid: string;
  email: string;
  passwordHash: string;
  fullName: string;
  college?: string;
  branch?: string;
  semester?: string;
  dailyGoalMinutes?: number;
}) {
  try {
    const normalizedEmail = params.email.trim().toLowerCase();
    const [user] = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: normalizedEmail,
        passwordHash: params.passwordHash,
        authProvider: 'password',
        lastLoginAt: new Date(),
      })
      .returning();

    const [profile] = await db
      .insert(profiles)
      .values({
        uid: params.uid,
        email: normalizedEmail,
        fullName: params.fullName.trim(),
        ...(params.college ? { college: params.college.trim() } : {}),
        ...(params.branch ? { branch: params.branch.trim() } : {}),
        ...(params.semester ? { semester: params.semester.trim() } : {}),
        ...(params.dailyGoalMinutes ? { dailyGoalMinutes: params.dailyGoalMinutes } : {}),
      })
      .returning();

    await db
      .insert(userProgress)
      .values({ userUid: params.uid })
      .onConflictDoNothing();

    return { user, profile };
  } catch (error) {
    dbError('Failed to create student account.', error);
  }
}

export async function updateUserLastLogin(uid: string) {
  try {
    await db
      .update(users)
      .set({ lastLoginAt: new Date(), updatedAt: new Date() })
      .where(eq(users.uid, uid));
  } catch (error) {
    dbError('Failed to update login timestamp.', error);
  }
}

/* ==================== PROFILES ==================== */

export async function getOrCreateProfile(uid: string, email: string, fullName?: string) {
  try {
    const normalizedEmail = email.trim().toLowerCase();
    const safeName = fullName?.trim() || normalizedEmail.split('@')[0] || 'Student';
    const existing = await db.select().from(profiles).where(eq(profiles.uid, uid)).limit(1);
    if (existing.length > 0) {
      if (existing[0].email !== normalizedEmail) {
        const updated = await db
          .update(profiles)
          .set({ email: normalizedEmail, updatedAt: new Date() })
          .where(eq(profiles.uid, uid))
          .returning();
        return updated[0];
      }
      return existing[0];
    }

    const inserted = await db
      .insert(profiles)
      .values({
        uid,
        email: normalizedEmail,
        fullName: safeName,
      })
      .onConflictDoUpdate({
        target: profiles.uid,
        set: {
          email: normalizedEmail,
          updatedAt: new Date(),
        },
      })
      .returning();

    await db
      .insert(userProgress)
      .values({ userUid: uid })
      .onConflictDoNothing();

    return inserted[0];
  } catch (error) {
    dbError('Failed to synchronize student profile.', error);
  }
}

export async function updateProfile(
  uid: string,
  updates: Partial<{
    fullName: string;
    college: string;
    branch: string;
    semester: string;
    bio: string;
    dailyGoalMinutes: number;
    preferredDifficulty: string;
    preferredLanguage: string;
    theme: string;
    emailReminders: boolean;
  }>
) {
  try {
    const updated = await db
      .update(profiles)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(profiles.uid, uid))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    dbError('Failed to update student profile.', error);
  }
}

export async function logStudySession(params: {
  userUid: string;
  activityType:
    | 'pdf_analysis'
    | 'ai_chat'
    | 'topic_explain'
    | 'quiz'
    | 'flashcards'
    | 'study_task';
  subject: string;
  durationMinutes: number;
  notes?: string;
}) {
  try {
    const [row] = await db
      .insert(studySessions)
      .values({
        userUid: params.userUid,
        activityType: params.activityType,
        subject: params.subject,
        durationMinutes: params.durationMinutes,
        notes: params.notes ?? '',
      })
      .returning();
    return row;
  } catch (error) {
    dbError('Failed to log study session.', error);
  }
}

/* ==================== DOCUMENTS & SUMMARIES ==================== */

export async function listDocuments(userUid: string) {
  try {
    return await db
      .select({
        id: uploadedDocuments.id,
        title: uploadedDocuments.title,
        fileName: uploadedDocuments.fileName,
        fileSize: uploadedDocuments.fileSize,
        pageCount: uploadedDocuments.pageCount,
        subject: uploadedDocuments.subject,
        summary: uploadedDocuments.summary,
        keyConcepts: uploadedDocuments.keyConcepts,
        examNotes: uploadedDocuments.examNotes,
        topicsAndDefinitions: uploadedDocuments.topicsAndDefinitions,
        createdAt: uploadedDocuments.createdAt,
        updatedAt: uploadedDocuments.updatedAt,
      })
      .from(uploadedDocuments)
      .where(eq(uploadedDocuments.userUid, userUid))
      .orderBy(desc(uploadedDocuments.createdAt));
  } catch (error) {
    dbError('Failed to load uploaded documents.', error);
  }
}

export async function getDocumentById(userUid: string, id: number) {
  try {
    const rows = await db
      .select()
      .from(uploadedDocuments)
      .where(and(eq(uploadedDocuments.id, id), eq(uploadedDocuments.userUid, userUid)))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    dbError('Failed to load document details.', error);
  }
}

export async function createDocument(params: {
  userUid: string;
  title: string;
  fileName: string;
  fileSize: number;
  pageCount: number;
  subject: string;
  extractedText: string;
  summary: string;
  keyConcepts: string[];
  examNotes: string;
  topicsAndDefinitions: TopicDefinition[];
  language?: string;
}) {
  try {
    const { language, ...docValues } = params;
    const [doc] = await db.insert(uploadedDocuments).values(docValues).returning();

    if (params.summary || params.examNotes || params.keyConcepts.length > 0) {
      await db.insert(documentSummaries).values({
        documentId: doc.id,
        userUid: params.userUid,
        summary: params.summary,
        keyConcepts: params.keyConcepts,
        examNotes: params.examNotes,
        topicsAndDefinitions: params.topicsAndDefinitions,
        language: language || 'English',
      });
    }

    return doc;
  } catch (error) {
    dbError('Failed to save analyzed PDF document.', error);
  }
}

export async function saveDocumentSummary(params: {
  documentId: number;
  userUid: string;
  summary: string;
  keyConcepts: string[];
  examNotes: string;
  topicsAndDefinitions: TopicDefinition[];
  language?: string;
}) {
  try {
    const [updatedDoc] = await db
      .update(uploadedDocuments)
      .set({
        summary: params.summary,
        keyConcepts: params.keyConcepts,
        examNotes: params.examNotes,
        topicsAndDefinitions: params.topicsAndDefinitions,
        updatedAt: new Date(),
      })
      .where(
        and(eq(uploadedDocuments.id, params.documentId), eq(uploadedDocuments.userUid, params.userUid))
      )
      .returning();

    if (!updatedDoc) return null;

    const [summaryRecord] = await db
      .insert(documentSummaries)
      .values({
        documentId: params.documentId,
        userUid: params.userUid,
        summary: params.summary,
        keyConcepts: params.keyConcepts,
        examNotes: params.examNotes,
        topicsAndDefinitions: params.topicsAndDefinitions,
        language: params.language || 'English',
      })
      .returning();

    return { document: updatedDoc, summaryRecord };
  } catch (error) {
    dbError('Failed to save document summary.', error);
  }
}

export async function deleteDocument(userUid: string, id: number) {
  try {
    const deleted = await db
      .delete(uploadedDocuments)
      .where(and(eq(uploadedDocuments.id, id), eq(uploadedDocuments.userUid, userUid)))
      .returning({ id: uploadedDocuments.id });
    return deleted.length > 0;
  } catch (error) {
    dbError('Failed to delete document.', error);
  }
}

/* ==================== CHAT SESSIONS & MESSAGES ==================== */

export async function listChatSessions(userUid: string) {
  try {
    const rows = await db
      .select({
        id: chatMessages.id,
        sessionId: chatMessages.sessionId,
        sessionTitle: chatMessages.sessionTitle,
        documentId: chatMessages.documentId,
        content: chatMessages.content,
        role: chatMessages.role,
        createdAt: chatMessages.createdAt,
      })
      .from(chatMessages)
      .where(eq(chatMessages.userUid, userUid))
      .orderBy(desc(chatMessages.createdAt));

    const map = new Map<
      string,
      {
        sessionId: string;
        title: string;
        documentId: number | null;
        messageCount: number;
        lastMessageAt: Date;
        preview: string;
      }
    >();

    for (const row of rows) {
      const existing = map.get(row.sessionId);
      if (!existing) {
        map.set(row.sessionId, {
          sessionId: row.sessionId,
          title: row.sessionTitle,
          documentId: row.documentId,
          messageCount: 1,
          lastMessageAt: row.createdAt,
          preview: row.content.slice(0, 100),
        });
      } else {
        existing.messageCount += 1;
      }
    }

    return Array.from(map.values());
  } catch (error) {
    dbError('Failed to load chat sessions.', error);
  }
}

export async function getChatMessagesBySession(userUid: string, sessionId: string) {
  try {
    return await db
      .select()
      .from(chatMessages)
      .where(and(eq(chatMessages.userUid, userUid), eq(chatMessages.sessionId, sessionId)))
      .orderBy(asc(chatMessages.createdAt));
  } catch (error) {
    dbError('Failed to load chat history.', error);
  }
}

export async function addChatMessage(params: {
  userUid: string;
  sessionId: string;
  sessionTitle: string;
  documentId: number | null;
  role: 'user' | 'assistant';
  content: string;
}) {
  try {
    await db
      .insert(chatSessions)
      .values({
        sessionId: params.sessionId,
        userUid: params.userUid,
        title: params.sessionTitle,
        documentId: params.documentId,
      })
      .onConflictDoUpdate({
        target: chatSessions.sessionId,
        set: {
          title: params.sessionTitle,
          documentId: params.documentId,
          updatedAt: new Date(),
        },
      });

    const [row] = await db.insert(chatMessages).values(params).returning();
    return row;
  } catch (error) {
    dbError('Failed to store chat message.', error);
  }
}

export async function deleteChatSession(userUid: string, sessionId: string) {
  try {
    await db
      .delete(chatMessages)
      .where(and(eq(chatMessages.userUid, userUid), eq(chatMessages.sessionId, sessionId)));
    await db
      .delete(chatSessions)
      .where(and(eq(chatSessions.userUid, userUid), eq(chatSessions.sessionId, sessionId)));
    return true;
  } catch (error) {
    dbError('Failed to delete chat session.', error);
  }
}

/* ==================== QUIZZES ==================== */

export function sanitizeQuizQuestionsForClient<
  T extends {
    id: number;
    quizId: number;
    questionIndex: number;
    question: string;
    options: string[];
    topicTag: string;
  },
>(questions: T[]) {
  return questions.map((q) => ({
    id: q.id,
    quizId: q.quizId,
    questionIndex: q.questionIndex,
    question: q.question,
    options: q.options,
    topicTag: q.topicTag,
  }));
}

export async function createQuizWithQuestions(params: {
  userUid: string;
  title: string;
  topic: string;
  difficulty: 'easy' | 'medium' | 'hard';
  documentId: number | null;
  questions: Array<{
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
    topicTag: string;
  }>;
}) {
  try {
    const [quiz] = await db
      .insert(quizzes)
      .values({
        userUid: params.userUid,
        title: params.title,
        topic: params.topic,
        difficulty: params.difficulty,
        documentId: params.documentId,
        questionCount: params.questions.length,
      })
      .returning();

    const insertedQuestions = await db
      .insert(quizQuestions)
      .values(
        params.questions.map((q, index) => ({
          quizId: quiz.id,
          questionIndex: index,
          question: q.question,
          options: q.options,
          correctIndex: q.correctIndex,
          explanation: q.explanation,
          topicTag: q.topicTag,
        }))
      )
      .returning();

    const ordered = insertedQuestions.sort((a, b) => a.questionIndex - b.questionIndex);

    return {
      quiz,
      questions: sanitizeQuizQuestionsForClient(ordered),
    };
  } catch (error) {
    dbError('Failed to save generated quiz.', error);
  }
}

export async function listQuizzesWithAttempts(userUid: string) {
  try {
    const userQuizzes = await db
      .select()
      .from(quizzes)
      .where(eq(quizzes.userUid, userUid))
      .orderBy(desc(quizzes.createdAt));

    const userAttempts = await db
      .select()
      .from(quizAttempts)
      .where(eq(quizAttempts.userUid, userUid))
      .orderBy(desc(quizAttempts.completedAt));

    const attemptsByQuiz = new Map<number, typeof userAttempts>();
    for (const attempt of userAttempts) {
      const list = attemptsByQuiz.get(attempt.quizId) ?? [];
      list.push(attempt);
      attemptsByQuiz.set(attempt.quizId, list);
    }

    return userQuizzes.map((q) => {
      const attempts = attemptsByQuiz.get(q.id) ?? [];
      const bestScore = attempts.reduce((max, a) => Math.max(max, a.percentage), -1);
      return {
        ...q,
        attemptCount: attempts.length,
        bestPercentage: bestScore >= 0 ? bestScore : null,
        latestAttempt: attempts[0] ?? null,
      };
    });
  } catch (error) {
    dbError('Failed to load quizzes.', error);
  }
}

export async function listQuizAttemptHistory(userUid: string) {
  try {
    const [userQuizzes, attempts] = await Promise.all([
      db.select().from(quizzes).where(eq(quizzes.userUid, userUid)),
      db
        .select()
        .from(quizAttempts)
        .where(eq(quizAttempts.userUid, userUid))
        .orderBy(desc(quizAttempts.completedAt)),
    ]);

    const quizMap = new Map(userQuizzes.map((q) => [q.id, q]));
    return attempts.map((attempt) => {
      const quiz = quizMap.get(attempt.quizId);
      return {
        ...attempt,
        quizTitle: quiz?.title ?? `Quiz #${attempt.quizId}`,
        topic: quiz?.topic ?? 'General',
        difficulty: quiz?.difficulty ?? 'medium',
      };
    });
  } catch (error) {
    dbError('Failed to load quiz attempt history.', error);
  }
}

export async function getQuizWithQuestions(userUid: string, quizId: number) {
  try {
    const [quiz] = await db
      .select()
      .from(quizzes)
      .where(and(eq(quizzes.id, quizId), eq(quizzes.userUid, userUid)))
      .limit(1);

    if (!quiz) return null;

    const questions = await db
      .select()
      .from(quizQuestions)
      .where(eq(quizQuestions.quizId, quiz.id))
      .orderBy(asc(quizQuestions.questionIndex));

    const attempts = await db
      .select()
      .from(quizAttempts)
      .where(and(eq(quizAttempts.quizId, quiz.id), eq(quizAttempts.userUid, userUid)))
      .orderBy(desc(quizAttempts.completedAt));

    return { quiz, questions, attempts };
  } catch (error) {
    dbError('Failed to load quiz questions.', error);
  }
}

export async function saveQuizAttempt(params: {
  userUid: string;
  quizId: number;
  answers: number[];
  score: number;
  totalQuestions: number;
  percentage: number;
  weakTopics: string[];
}) {
  try {
    const [attempt] = await db.insert(quizAttempts).values(params).returning();
    return attempt;
  } catch (error) {
    dbError('Failed to record quiz attempt.', error);
  }
}

export async function deleteQuiz(userUid: string, quizId: number) {
  try {
    const deleted = await db
      .delete(quizzes)
      .where(and(eq(quizzes.id, quizId), eq(quizzes.userUid, userUid)))
      .returning({ id: quizzes.id });
    return deleted.length > 0;
  } catch (error) {
    dbError('Failed to delete quiz.', error);
  }
}

/* ==================== FLASHCARDS ==================== */

export async function listFlashcards(userUid: string) {
  try {
    return await db
      .select()
      .from(flashcards)
      .where(eq(flashcards.userUid, userUid))
      .orderBy(desc(flashcards.createdAt));
  } catch (error) {
    dbError('Failed to load flashcards.', error);
  }
}

export async function createFlashcardsBatch(
  userUid: string,
  deckTitle: string,
  topic: string,
  documentId: number | null,
  cards: Array<{ front: string; back: string }>
) {
  try {
    return await db
      .insert(flashcards)
      .values(
        cards.map((c) => ({
          userUid,
          deckTitle,
          topic,
          documentId,
          front: c.front,
          back: c.back,
          status: 'new',
        }))
      )
      .returning();
  } catch (error) {
    dbError('Failed to save flashcards.', error);
  }
}

export async function updateFlashcard(
  userUid: string,
  id: number,
  updates: Partial<{
    status: 'new' | 'learned' | 'revision';
    front: string;
    back: string;
    deckTitle: string;
    topic: string;
  }>
) {
  try {
    const existing = await db
      .select()
      .from(flashcards)
      .where(and(eq(flashcards.id, id), eq(flashcards.userUid, userUid)))
      .limit(1);
    if (existing.length === 0) return null;

    const nextValues: Record<string, unknown> = {
      updatedAt: new Date(),
    };
    if (updates.front !== undefined) nextValues.front = updates.front;
    if (updates.back !== undefined) nextValues.back = updates.back;
    if (updates.deckTitle !== undefined) nextValues.deckTitle = updates.deckTitle;
    if (updates.topic !== undefined) nextValues.topic = updates.topic;
    if (updates.status !== undefined) {
      nextValues.status = updates.status;
      nextValues.reviewCount = existing[0].reviewCount + 1;
      nextValues.lastReviewedAt = new Date();
    }

    const [updated] = await db
      .update(flashcards)
      .set(nextValues)
      .where(and(eq(flashcards.id, id), eq(flashcards.userUid, userUid)))
      .returning();
    return updated ?? null;
  } catch (error) {
    dbError('Failed to update flashcard.', error);
  }
}

export async function deleteFlashcard(userUid: string, id: number) {
  try {
    const deleted = await db
      .delete(flashcards)
      .where(and(eq(flashcards.id, id), eq(flashcards.userUid, userUid)))
      .returning({ id: flashcards.id });
    return deleted.length > 0;
  } catch (error) {
    dbError('Failed to delete flashcard.', error);
  }
}

/* ==================== STUDY PLANNER ==================== */

export async function listStudyTasks(userUid: string) {
  try {
    return await db
      .select()
      .from(studyTasks)
      .where(eq(studyTasks.userUid, userUid))
      .orderBy(asc(studyTasks.completed), asc(studyTasks.dueDate), desc(studyTasks.createdAt));
  } catch (error) {
    dbError('Failed to load study tasks.', error);
  }
}

export async function createStudyTask(params: {
  userUid: string;
  subject: string;
  topic: string;
  description: string;
  dueDate: string;
  estimatedMinutes: number;
  priority: 'low' | 'medium' | 'high';
  aiGenerated?: boolean;
}) {
  try {
    const [task] = await db
      .insert(studyTasks)
      .values({
        userUid: params.userUid,
        subject: params.subject,
        topic: params.topic,
        description: params.description,
        dueDate: params.dueDate,
        estimatedMinutes: params.estimatedMinutes,
        priority: params.priority,
        aiGenerated: Boolean(params.aiGenerated),
      })
      .returning();
    return task;
  } catch (error) {
    dbError('Failed to create study task.', error);
  }
}

export async function createStudyTasksBatch(
  userUid: string,
  tasks: Array<{
    subject: string;
    topic: string;
    description: string;
    dueDate: string;
    estimatedMinutes: number;
    priority: 'low' | 'medium' | 'high';
  }>
) {
  try {
    return await db
      .insert(studyTasks)
      .values(
        tasks.map((t) => ({
          userUid,
          subject: t.subject,
          topic: t.topic,
          description: t.description,
          dueDate: t.dueDate,
          estimatedMinutes: t.estimatedMinutes,
          priority: t.priority,
          aiGenerated: true,
        }))
      )
      .returning();
  } catch (error) {
    dbError('Failed to save generated study schedule.', error);
  }
}

export async function updateStudyTask(
  userUid: string,
  id: number,
  updates: Partial<{
    subject: string;
    topic: string;
    description: string;
    dueDate: string;
    estimatedMinutes: number;
    priority: 'low' | 'medium' | 'high';
    completed: boolean;
  }>
) {
  try {
    const nextValues: Record<string, unknown> = {
      ...updates,
      updatedAt: new Date(),
    };
    if (updates.completed !== undefined) {
      nextValues.completedAt = updates.completed ? new Date() : null;
    }

    const [updated] = await db
      .update(studyTasks)
      .set(nextValues)
      .where(and(eq(studyTasks.id, id), eq(studyTasks.userUid, userUid)))
      .returning();
    return updated ?? null;
  } catch (error) {
    dbError('Failed to update study task.', error);
  }
}

export async function deleteStudyTask(userUid: string, id: number) {
  try {
    const deleted = await db
      .delete(studyTasks)
      .where(and(eq(studyTasks.id, id), eq(studyTasks.userUid, userUid)))
      .returning({ id: studyTasks.id });
    return deleted.length > 0;
  } catch (error) {
    dbError('Failed to delete study task.', error);
  }
}

/* ==================== PROGRESS & ANALYTICS ==================== */

export async function getStudentProgress(userUid: string) {
  try {
    const [docs, userQuizzes, attempts, cards, tasks, sessions] = await Promise.all([
      db
        .select({
          id: uploadedDocuments.id,
          title: uploadedDocuments.title,
          subject: uploadedDocuments.subject,
          createdAt: uploadedDocuments.createdAt,
        })
        .from(uploadedDocuments)
        .where(eq(uploadedDocuments.userUid, userUid))
        .orderBy(desc(uploadedDocuments.createdAt)),
      db.select().from(quizzes).where(eq(quizzes.userUid, userUid)),
      db
        .select()
        .from(quizAttempts)
        .where(eq(quizAttempts.userUid, userUid))
        .orderBy(asc(quizAttempts.completedAt)),
      db.select().from(flashcards).where(eq(flashcards.userUid, userUid)),
      db
        .select()
        .from(studyTasks)
        .where(eq(studyTasks.userUid, userUid))
        .orderBy(asc(studyTasks.dueDate)),
      db
        .select()
        .from(studySessions)
        .where(eq(studySessions.userUid, userUid))
        .orderBy(desc(studySessions.createdAt)),
    ]);

    const quizTitleMap = new Map(userQuizzes.map((q) => [q.id, q.title]));

    const completedTasks = tasks.filter((t) => t.completed);
    const pendingTasks = tasks.filter((t) => !t.completed);

    const averageQuizScore =
      attempts.length > 0
        ? Math.round(attempts.reduce((sum, a) => sum + a.percentage, 0) / attempts.length)
        : null;

    const totalStudyMinutes = sessions.reduce((sum, s) => sum + s.durationMinutes, 0);

    const weakTopicCounts = new Map<string, number>();
    for (const attempt of attempts) {
      for (const tag of attempt.weakTopics ?? []) {
        const clean = tag.trim();
        if (clean) {
          weakTopicCounts.set(clean, (weakTopicCounts.get(clean) ?? 0) + 1);
        }
      }
    }
    const weakTopics = Array.from(weakTopicCounts.entries())
      .map(([topic, misses]) => ({ topic, misses }))
      .sort((a, b) => b.misses - a.misses)
      .slice(0, 8);

    const quizTrend = attempts.slice(-12).map((a, idx) => ({
      label: `#${idx + 1}`,
      quizTitle: quizTitleMap.get(a.quizId) || `Quiz ${a.quizId}`,
      percentage: a.percentage,
      score: a.score,
      total: a.totalQuestions,
      date: a.completedAt.toISOString().slice(0, 10),
    }));

    const today = new Date();
    const dailyActivity: Array<{ date: string; label: string; minutes: number; sessions: number }> =
      [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-US', { weekday: 'short' });
      const matching = sessions.filter((s) => s.createdAt.toISOString().slice(0, 10) === iso);
      dailyActivity.push({
        date: iso,
        label,
        minutes: matching.reduce((sum, s) => sum + s.durationMinutes, 0),
        sessions: matching.length,
      });
    }

    const subjectMap = new Map<string, { total: number; completed: number }>();
    for (const t of tasks) {
      const entry = subjectMap.get(t.subject) ?? { total: 0, completed: 0 };
      entry.total += 1;
      if (t.completed) entry.completed += 1;
      subjectMap.set(t.subject, entry);
    }
    const subjectBreakdown = Array.from(subjectMap.entries()).map(([subject, data]) => ({
      subject,
      total: data.total,
      completed: data.completed,
      rate: data.total > 0 ? Math.round((data.completed / data.total) * 100) : 0,
    }));

    const flashcardStats = {
      total: cards.length,
      learned: cards.filter((c) => c.status === 'learned').length,
      revision: cards.filter((c) => c.status === 'revision').length,
      newCards: cards.filter((c) => c.status === 'new').length,
    };

    const summary = {
      documentsCount: docs.length,
      quizzesCreated: userQuizzes.length,
      quizAttemptsCount: attempts.length,
      averageQuizScore,
      completedTasksCount: completedTasks.length,
      pendingTasksCount: pendingTasks.length,
      totalTasksCount: tasks.length,
      totalStudyMinutes,
      flashcardsCount: cards.length,
      flashcardsLearned: flashcardStats.learned,
    };

    // Persist live snapshot to user_progress table
    await db
      .insert(userProgress)
      .values({
        userUid,
        documentsCount: summary.documentsCount,
        quizzesCreated: summary.quizzesCreated,
        quizzesAttempted: summary.quizAttemptsCount,
        averageQuizScore: summary.averageQuizScore,
        completedTasksCount: summary.completedTasksCount,
        pendingTasksCount: summary.pendingTasksCount,
        flashcardsCount: summary.flashcardsCount,
        flashcardsLearned: summary.flashcardsLearned,
        totalStudyMinutes: summary.totalStudyMinutes,
        lastActivityAt: sessions[0]?.createdAt ?? null,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: userProgress.userUid,
        set: {
          documentsCount: summary.documentsCount,
          quizzesCreated: summary.quizzesCreated,
          quizzesAttempted: summary.quizAttemptsCount,
          averageQuizScore: summary.averageQuizScore,
          completedTasksCount: summary.completedTasksCount,
          pendingTasksCount: summary.pendingTasksCount,
          flashcardsCount: summary.flashcardsCount,
          flashcardsLearned: summary.flashcardsLearned,
          totalStudyMinutes: summary.totalStudyMinutes,
          lastActivityAt: sessions[0]?.createdAt ?? null,
          updatedAt: new Date(),
        },
      });

    return {
      summary,
      completedTopics: completedTasks.map((t) => ({
        id: t.id,
        subject: t.subject,
        topic: t.topic,
        completedAt: t.completedAt,
      })),
      pendingTopics: pendingTasks.map((t) => ({
        id: t.id,
        subject: t.subject,
        topic: t.topic,
        dueDate: t.dueDate,
        priority: t.priority,
      })),
      quizTrend,
      dailyActivity,
      weakTopics,
      subjectBreakdown,
      flashcardStats,
      pendingTasks: pendingTasks.slice(0, 10),
      recentSessions: sessions.slice(0, 10),
      recentDocuments: docs.slice(0, 5),
    };
  } catch (error) {
    dbError('Failed to compute progress analytics.', error);
  }
}
