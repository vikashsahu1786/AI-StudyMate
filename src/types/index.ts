export type AppRoute =
  | '/'
  | '/login'
  | '/signup'
  | '/dashboard'
  | '/pdf-analyzer'
  | '/assistant'
  | '/quizzes'
  | '/flashcards'
  | '/planner'
  | '/progress'
  | '/profile'
  | '/settings';

export interface StudentProfile {
  uid: string;
  email: string;
  fullName: string;
  college: string;
  branch: string;
  semester: string;
  bio: string;
  dailyGoalMinutes: number;
  preferredDifficulty: 'easy' | 'medium' | 'hard';
  preferredLanguage: string;
  theme: 'light' | 'dark';
  emailReminders: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TopicDefinition {
  topic: string;
  definition: string;
}

export interface StudyDocument {
  id: number;
  title: string;
  fileName: string;
  fileSize: number;
  pageCount: number;
  subject: string;
  extractedText?: string;
  summary: string;
  keyConcepts: string[];
  examNotes: string;
  topicsAndDefinitions: TopicDefinition[];
  createdAt: string;
}

export interface ChatSessionSummary {
  sessionId: string;
  title: string;
  documentId: number | null;
  messageCount: number;
  lastMessageAt: string;
  preview: string;
}

export interface ChatMessage {
  id: number;
  sessionId: string;
  sessionTitle: string;
  documentId: number | null;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

export interface QuizSummary {
  id: number;
  title: string;
  topic: string;
  difficulty: 'easy' | 'medium' | 'hard';
  documentId: number | null;
  questionCount: number;
  createdAt: string;
  attemptCount: number;
  bestPercentage: number | null;
  latestAttempt: QuizAttempt | null;
}

export interface QuizQuestion {
  id: number;
  quizId: number;
  questionIndex: number;
  question: string;
  options: string[];
  correctIndex?: number;
  explanation?: string;
  topicTag: string;
}

export interface QuizAttempt {
  id: number;
  quizId: number;
  answers: number[];
  score: number;
  totalQuestions: number;
  percentage: number;
  weakTopics: string[];
  completedAt: string;
}

export interface QuizGradeResult {
  questionId: number;
  selectedIndex: number;
  correctIndex: number;
  isCorrect: boolean;
  explanation: string;
  topicTag: string;
}

export interface Flashcard {
  id: number;
  deckTitle: string;
  topic: string;
  documentId: number | null;
  front: string;
  back: string;
  status: 'new' | 'learned' | 'revision';
  reviewCount: number;
  lastReviewedAt: string | null;
  createdAt: string;
}

export interface StudyTask {
  id: number;
  subject: string;
  topic: string;
  description: string;
  dueDate: string;
  estimatedMinutes: number;
  priority: 'low' | 'medium' | 'high';
  completed: boolean;
  aiGenerated: boolean;
  completedAt: string | null;
  createdAt: string;
}

export interface StudySession {
  id: number;
  activityType: 'pdf_analysis' | 'ai_chat' | 'quiz' | 'flashcards' | 'study_task';
  subject: string;
  durationMinutes: number;
  notes: string;
  createdAt: string;
}

export interface StudentProgressData {
  summary: {
    documentsCount: number;
    quizzesCreated: number;
    quizAttemptsCount: number;
    averageQuizScore: number | null;
    completedTasksCount: number;
    pendingTasksCount: number;
    totalTasksCount: number;
    totalStudyMinutes: number;
    flashcardsCount: number;
    flashcardsLearned: number;
  };
  quizTrend: Array<{
    label: string;
    quizTitle: string;
    percentage: number;
    score: number;
    total: number;
    date: string;
  }>;
  dailyActivity: Array<{
    date: string;
    label: string;
    minutes: number;
    sessions: number;
  }>;
  weakTopics: Array<{
    topic: string;
    misses: number;
  }>;
  subjectBreakdown: Array<{
    subject: string;
    total: number;
    completed: number;
    rate: number;
  }>;
  flashcardStats: {
    total: number;
    learned: number;
    revision: number;
    newCards: number;
  };
  pendingTasks: StudyTask[];
  recentSessions: StudySession[];
  recentDocuments: Array<{
    id: number;
    title: string;
    subject: string;
    createdAt: string;
  }>;
}
