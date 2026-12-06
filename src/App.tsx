/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { DashboardLayout } from './components/DashboardLayout.tsx';
import { StudyMateChatbot } from './components/StudyMateChatbot.tsx';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { AssistantPage } from './pages/AssistantPage.tsx';
import { LoginPage, SignupPage } from './pages/AuthPages.tsx';
import { DashboardHome } from './pages/DashboardHome.tsx';
import { FlashcardsPage } from './pages/FlashcardsPage.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { PdfAnalyzerPage } from './pages/PdfAnalyzerPage.tsx';
import { ProfilePage, SettingsPage } from './pages/ProfileAndSettingsPages.tsx';
import { ProgressPage } from './pages/ProgressPage.tsx';
import { QuizGeneratorPage } from './pages/QuizGeneratorPage.tsx';
import { StudyPlannerPage } from './pages/StudyPlannerPage.tsx';
import type { AppRoute } from './types/index.ts';

const VALID_ROUTES = new Set<AppRoute>([
  '/',
  '/login',
  '/signup',
  '/dashboard',
  '/pdf-analyzer',
  '/assistant',
  '/quizzes',
  '/flashcards',
  '/planner',
  '/progress',
  '/profile',
  '/settings',
]);

const PROTECTED_ROUTES = new Set<AppRoute>([
  '/dashboard',
  '/pdf-analyzer',
  '/assistant',
  '/quizzes',
  '/flashcards',
  '/planner',
  '/progress',
  '/profile',
  '/settings',
]);

function readRouteFromPath(): AppRoute {
  const path = window.location.pathname as AppRoute;
  return VALID_ROUTES.has(path) ? path : '/';
}

function StudyMateRouter() {
  const { user, loading } = useAuth();
  const [route, setRoute] = useState<AppRoute>(() => readRouteFromPath());

  // Cross-module handoff context
  const [assistantDocId, setAssistantDocId] = useState<number | null>(null);
  const [quizPrefill, setQuizPrefill] = useState<{
    documentId?: number | null;
    topic?: string;
  } | null>(null);
  const [flashcardPrefill, setFlashcardPrefill] = useState<{
    documentId?: number | null;
    topic?: string;
  } | null>(null);

  const navigate = useCallback((nextRoute: AppRoute) => {
    setRoute(nextRoute);
    if (window.location.pathname !== nextRoute) {
      window.history.pushState({}, '', nextRoute);
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(readRouteFromPath());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!user && PROTECTED_ROUTES.has(route)) {
      navigate('/login');
    } else if (user && (route === '/login' || route === '/signup')) {
      navigate('/dashboard');
    }
  }, [user, loading, route, navigate]);

  const renderPage = () => {
    if (loading && PROTECTED_ROUTES.has(route)) {
      return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center gap-3 text-slate-600 dark:text-slate-400">
          <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
          <p className="text-sm font-medium">Loading AI StudyMate workspace...</p>
        </div>
      );
    }

    if (route === '/') {
      return <LandingPage onNavigate={navigate} />;
    }

    if (route === '/login') {
      return <LoginPage onNavigate={navigate} />;
    }

    if (route === '/signup') {
      return <SignupPage onNavigate={navigate} />;
    }

    if (!user) {
      return <LoginPage onNavigate={navigate} />;
    }

    const pageMeta: Record<
      Exclude<AppRoute, '/' | '/login' | '/signup'>,
      { title: string; subtitle: string }
    > = {
      '/dashboard': {
        title: 'Student Dashboard',
        subtitle: 'Overview of your documents, quizzes, tasks, and daily study goals',
      },
      '/pdf-analyzer': {
        title: 'PDF Analyzer',
        subtitle: 'Extract text, summaries, exam notes, and definitions from PDFs',
      },
      '/assistant': {
        title: 'AI Assistant',
        subtitle: 'Step-by-step academic tutoring with optional uploaded PDF context',
      },
      '/quizzes': {
        title: 'Quiz Generator',
        subtitle: 'Practice MCQs across Easy, Medium, and Hard difficulty tiers',
      },
      '/flashcards': {
        title: 'Flashcards',
        subtitle: 'Active-recall flip decks with Learned and Revision tracking',
      },
      '/planner': {
        title: 'Study Planner',
        subtitle: 'Schedule subjects, exam deadlines, and AI-assisted study plans',
      },
      '/progress': {
        title: 'Progress Dashboard',
        subtitle: 'Live quiz trends, study hours, and weak-topic diagnostics',
      },
      '/profile': {
        title: 'Profile',
        subtitle: 'Manage your student profile and academic background',
      },
      '/settings': {
        title: 'Settings',
        subtitle: 'Configure language, difficulty defaults, goals, and theme',
      },
    };

    const activeMeta =
      pageMeta[route as Exclude<AppRoute, '/' | '/login' | '/signup'>] ?? pageMeta['/dashboard'];

    return (
      <DashboardLayout
        currentRoute={route}
        onNavigate={navigate}
        title={activeMeta.title}
        subtitle={activeMeta.subtitle}
      >
        {route === '/dashboard' && <DashboardHome onNavigate={navigate} />}

        {route === '/pdf-analyzer' && (
          <PdfAnalyzerPage
            onStudyWithAssistant={(docId) => {
              setAssistantDocId(docId);
              navigate('/assistant');
            }}
            onGenerateQuizFromDoc={(docId, topic) => {
              setQuizPrefill({ documentId: docId, topic });
              navigate('/quizzes');
            }}
            onGenerateFlashcardsFromDoc={(docId, topic) => {
              setFlashcardPrefill({ documentId: docId, topic });
              navigate('/flashcards');
            }}
          />
        )}

        {route === '/assistant' && (
          <AssistantPage
            initialDocumentId={assistantDocId}
            onConsumeInitialDocument={() => setAssistantDocId(null)}
          />
        )}

        {route === '/quizzes' && (
          <QuizGeneratorPage
            prefill={quizPrefill}
            onConsumePrefill={() => setQuizPrefill(null)}
          />
        )}

        {route === '/flashcards' && (
          <FlashcardsPage
            prefill={flashcardPrefill}
            onConsumePrefill={() => setFlashcardPrefill(null)}
          />
        )}

        {route === '/planner' && <StudyPlannerPage />}

        {route === '/progress' && (
          <ProgressPage
            onNavigate={navigate}
            onPracticeWeakTopic={(topic) => {
              setQuizPrefill({ topic, documentId: null });
              navigate('/quizzes');
            }}
          />
        )}

        {route === '/profile' && <ProfilePage />}

        {route === '/settings' && <SettingsPage />}
      </DashboardLayout>
    );
  };

  return (
    <>
      {renderPage()}
      <StudyMateChatbot currentRoute={route} onNavigate={navigate} />
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <StudyMateRouter />
    </AuthProvider>
  );
}
