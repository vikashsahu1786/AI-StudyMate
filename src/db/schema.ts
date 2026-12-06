import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export interface TopicDefinition {
  topic: string;
  definition: string;
}

/* 1. USERS (Auth identities: Google Firebase Auth & email/password) */
export const users = pgTable(
  'users',
  {
    uid: text('uid').primaryKey(),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash'),
    authProvider: text('auth_provider').notNull().default('google'), // 'google' | 'password'
    lastLoginAt: timestamp('last_login_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('users_email_idx').on(table.email)]
);

/* 2. PROFILES (Academic profile & workspace preferences) */
export const profiles = pgTable(
  'profiles',
  {
    uid: text('uid').primaryKey(),
    email: text('email').notNull(),
    fullName: text('full_name').notNull(),
    college: text('college').notNull().default('Bansal Institute of Science & Technology, Bhopal'),
    branch: text('branch').notNull().default('Computer Science & Engineering'),
    semester: text('semester').notNull().default('Semester 6'),
    bio: text('bio').notNull().default(''),
    dailyGoalMinutes: integer('daily_goal_minutes').notNull().default(90),
    preferredDifficulty: text('preferred_difficulty').notNull().default('medium'),
    preferredLanguage: text('preferred_language').notNull().default('English'),
    theme: text('theme').notNull().default('light'),
    emailReminders: boolean('email_reminders').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('profiles_email_idx').on(table.email)]
);

/* 3. UPLOADED DOCUMENTS (PDF metadata & extracted text) */
export const uploadedDocuments = pgTable(
  'uploaded_documents',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .references(() => profiles.uid, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    fileName: text('file_name').notNull(),
    fileSize: integer('file_size').notNull(),
    pageCount: integer('page_count').notNull().default(1),
    subject: text('subject').notNull().default('General'),
    extractedText: text('extracted_text').notNull(),
    summary: text('summary').notNull().default(''),
    keyConcepts: jsonb('key_concepts').$type<string[]>().notNull().default([]),
    examNotes: text('exam_notes').notNull().default(''),
    topicsAndDefinitions: jsonb('topics_and_definitions')
      .$type<TopicDefinition[]>()
      .notNull()
      .default([]),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('uploaded_documents_user_uid_idx').on(table.userUid),
    index('uploaded_documents_created_at_idx').on(table.createdAt),
  ]
);

/* 4. DOCUMENT SUMMARIES (Dedicated AI summary & exam notes snapshots per document) */
export const documentSummaries = pgTable(
  'document_summaries',
  {
    id: serial('id').primaryKey(),
    documentId: integer('document_id')
      .references(() => uploadedDocuments.id, { onDelete: 'cascade' })
      .notNull(),
    userUid: text('user_uid')
      .references(() => profiles.uid, { onDelete: 'cascade' })
      .notNull(),
    summary: text('summary').notNull().default(''),
    keyConcepts: jsonb('key_concepts').$type<string[]>().notNull().default([]),
    examNotes: text('exam_notes').notNull().default(''),
    topicsAndDefinitions: jsonb('topics_and_definitions')
      .$type<TopicDefinition[]>()
      .notNull()
      .default([]),
    language: text('language').notNull().default('English'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('document_summaries_document_id_idx').on(table.documentId),
    index('document_summaries_user_uid_idx').on(table.userUid),
  ]
);

/* 5. CHAT SESSIONS (Named AI assistant conversations optionally linked to a PDF) */
export const chatSessions = pgTable(
  'chat_sessions',
  {
    sessionId: text('session_id').primaryKey(),
    userUid: text('user_uid')
      .references(() => profiles.uid, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull().default('New Study Session'),
    documentId: integer('document_id').references(() => uploadedDocuments.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('chat_sessions_user_uid_idx').on(table.userUid),
    index('chat_sessions_updated_at_idx').on(table.updatedAt),
  ]
);

/* 6. CHAT MESSAGES (Turn-by-turn conversation history) */
export const chatMessages = pgTable(
  'chat_messages',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .references(() => profiles.uid, { onDelete: 'cascade' })
      .notNull(),
    sessionId: text('session_id').notNull(),
    sessionTitle: text('session_title').notNull().default('New Study Session'),
    documentId: integer('document_id').references(() => uploadedDocuments.id, {
      onDelete: 'set null',
    }),
    role: text('role').notNull(), // 'user' | 'assistant'
    content: text('content').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('chat_messages_user_session_idx').on(table.userUid, table.sessionId),
    index('chat_messages_created_at_idx').on(table.createdAt),
  ]
);

/* 7. QUIZZES */
export const quizzes = pgTable(
  'quizzes',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .references(() => profiles.uid, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    topic: text('topic').notNull(),
    difficulty: text('difficulty').notNull().default('medium'), // 'easy' | 'medium' | 'hard'
    documentId: integer('document_id').references(() => uploadedDocuments.id, {
      onDelete: 'set null',
    }),
    questionCount: integer('question_count').notNull().default(5),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('quizzes_user_uid_idx').on(table.userUid)]
);

/* 8. QUIZ QUESTIONS (Correct answers & explanations held server-side until submission) */
export const quizQuestions = pgTable(
  'quiz_questions',
  {
    id: serial('id').primaryKey(),
    quizId: integer('quiz_id')
      .references(() => quizzes.id, { onDelete: 'cascade' })
      .notNull(),
    questionIndex: integer('question_index').notNull(),
    question: text('question').notNull(),
    options: jsonb('options').$type<string[]>().notNull(),
    correctIndex: integer('correct_index').notNull(),
    explanation: text('explanation').notNull(),
    topicTag: text('topic_tag').notNull(),
  },
  (table) => [index('quiz_questions_quiz_id_idx').on(table.quizId)]
);

/* 9. QUIZ ATTEMPTS */
export const quizAttempts = pgTable(
  'quiz_attempts',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .references(() => profiles.uid, { onDelete: 'cascade' })
      .notNull(),
    quizId: integer('quiz_id')
      .references(() => quizzes.id, { onDelete: 'cascade' })
      .notNull(),
    answers: jsonb('answers').$type<number[]>().notNull(),
    score: integer('score').notNull(),
    totalQuestions: integer('total_questions').notNull(),
    percentage: integer('percentage').notNull(),
    weakTopics: jsonb('weak_topics').$type<string[]>().notNull().default([]),
    completedAt: timestamp('completed_at').defaultNow().notNull(),
  },
  (table) => [
    index('quiz_attempts_user_uid_idx').on(table.userUid),
    index('quiz_attempts_quiz_id_idx').on(table.quizId),
  ]
);

/* 10. FLASHCARDS */
export const flashcards = pgTable(
  'flashcards',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .references(() => profiles.uid, { onDelete: 'cascade' })
      .notNull(),
    deckTitle: text('deck_title').notNull(),
    topic: text('topic').notNull(),
    documentId: integer('document_id').references(() => uploadedDocuments.id, {
      onDelete: 'set null',
    }),
    front: text('front').notNull(),
    back: text('back').notNull(),
    status: text('status').notNull().default('new'), // 'new' | 'learned' | 'revision'
    reviewCount: integer('review_count').notNull().default(0),
    lastReviewedAt: timestamp('last_reviewed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('flashcards_user_uid_idx').on(table.userUid),
    index('flashcards_status_idx').on(table.userUid, table.status),
  ]
);

/* 11. STUDY TASKS */
export const studyTasks = pgTable(
  'study_tasks',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .references(() => profiles.uid, { onDelete: 'cascade' })
      .notNull(),
    subject: text('subject').notNull(),
    topic: text('topic').notNull(),
    description: text('description').notNull().default(''),
    dueDate: text('due_date').notNull(), // YYYY-MM-DD
    estimatedMinutes: integer('estimated_minutes').notNull().default(45),
    priority: text('priority').notNull().default('medium'), // 'low' | 'medium' | 'high'
    completed: boolean('completed').notNull().default(false),
    aiGenerated: boolean('ai_generated').notNull().default(false),
    completedAt: timestamp('completed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('study_tasks_user_uid_idx').on(table.userUid),
    index('study_tasks_due_date_idx').on(table.userUid, table.dueDate),
  ]
);

/* 12. STUDY SESSIONS */
export const studySessions = pgTable(
  'study_sessions',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .references(() => profiles.uid, { onDelete: 'cascade' })
      .notNull(),
    activityType: text('activity_type').notNull(), // 'pdf_analysis' | 'ai_chat' | 'topic_explain' | 'quiz' | 'flashcards' | 'study_task'
    subject: text('subject').notNull(),
    durationMinutes: integer('duration_minutes').notNull().default(15),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('study_sessions_user_uid_idx').on(table.userUid),
    index('study_sessions_created_at_idx').on(table.userUid, table.createdAt),
  ]
);

/* 13. USER PROGRESS (Persisted real-time learning progress summary per student) */
export const userProgress = pgTable('user_progress', {
  userUid: text('user_uid')
    .primaryKey()
    .references(() => profiles.uid, { onDelete: 'cascade' }),
  documentsCount: integer('documents_count').notNull().default(0),
  quizzesCreated: integer('quizzes_created').notNull().default(0),
  quizzesAttempted: integer('quizzes_attempted').notNull().default(0),
  averageQuizScore: integer('average_quiz_score'),
  completedTasksCount: integer('completed_tasks_count').notNull().default(0),
  pendingTasksCount: integer('pending_tasks_count').notNull().default(0),
  flashcardsCount: integer('flashcards_count').notNull().default(0),
  flashcardsLearned: integer('flashcards_learned').notNull().default(0),
  totalStudyMinutes: integer('total_study_minutes').notNull().default(0),
  lastActivityAt: timestamp('last_activity_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/* RELATIONS */
export const profilesRelations = relations(profiles, ({ one, many }) => ({
  user: one(users, {
    fields: [profiles.uid],
    references: [users.uid],
  }),
  progress: one(userProgress, {
    fields: [profiles.uid],
    references: [userProgress.userUid],
  }),
  documents: many(uploadedDocuments),
  documentSummaries: many(documentSummaries),
  chatSessions: many(chatSessions),
  chatMessages: many(chatMessages),
  quizzes: many(quizzes),
  quizAttempts: many(quizAttempts),
  flashcards: many(flashcards),
  studyTasks: many(studyTasks),
  studySessions: many(studySessions),
}));

export const uploadedDocumentsRelations = relations(uploadedDocuments, ({ one, many }) => ({
  profile: one(profiles, {
    fields: [uploadedDocuments.userUid],
    references: [profiles.uid],
  }),
  summaries: many(documentSummaries),
}));

export const documentSummariesRelations = relations(documentSummaries, ({ one }) => ({
  document: one(uploadedDocuments, {
    fields: [documentSummaries.documentId],
    references: [uploadedDocuments.id],
  }),
  profile: one(profiles, {
    fields: [documentSummaries.userUid],
    references: [profiles.uid],
  }),
}));

export const chatSessionsRelations = relations(chatSessions, ({ one }) => ({
  profile: one(profiles, {
    fields: [chatSessions.userUid],
    references: [profiles.uid],
  }),
  document: one(uploadedDocuments, {
    fields: [chatSessions.documentId],
    references: [uploadedDocuments.id],
  }),
}));

export const quizzesRelations = relations(quizzes, ({ one, many }) => ({
  profile: one(profiles, {
    fields: [quizzes.userUid],
    references: [profiles.uid],
  }),
  questions: many(quizQuestions),
  attempts: many(quizAttempts),
}));

export const quizQuestionsRelations = relations(quizQuestions, ({ one }) => ({
  quiz: one(quizzes, {
    fields: [quizQuestions.quizId],
    references: [quizzes.id],
  }),
}));

export const quizAttemptsRelations = relations(quizAttempts, ({ one }) => ({
  quiz: one(quizzes, {
    fields: [quizAttempts.quizId],
    references: [quizzes.id],
  }),
  profile: one(profiles, {
    fields: [quizAttempts.userUid],
    references: [profiles.uid],
  }),
}));
