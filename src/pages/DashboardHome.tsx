import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  FileText,
  HelpCircle,
  Layers,
  MessageSquareText,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { apiRequest } from '../lib/api.ts';
import type { AppRoute, StudentProgressData } from '../types/index.ts';

interface DashboardHomeProps {
  onNavigate: (route: AppRoute) => void;
}

export function DashboardHome({ onNavigate }: DashboardHomeProps) {
  const { profile } = useAuth();
  const [data, setData] = useState<StudentProgressData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const progress = await apiRequest<StudentProgressData>('/api/progress');
      setData(progress);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard summary.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const greetingName = profile?.fullName?.split(' ')[0] || 'Student';

  return (
    <div className="space-y-8">
      {/* Greeting & Daily Focus */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
            {profile?.college || 'Student Learning Workspace'}
            {profile?.semester ? ` · ${profile.semester}` : ''}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Welcome back, {greetingName}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Daily target:{' '}
            <span className="font-mono font-medium text-slate-900 dark:text-slate-200 tabular-nums">
              {profile?.dailyGoalMinutes ?? 90} min
            </span>{' '}
            · Preferred difficulty:{' '}
            <span className="capitalize font-medium text-slate-900 dark:text-slate-200">
              {profile?.preferredDifficulty ?? 'medium'}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/pdf-analyzer')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <FileText className="h-4 w-4" />
            <span>Analyze a PDF</span>
          </button>
          <button
            type="button"
            onClick={loadDashboard}
            disabled={loading}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            aria-label="Refresh dashboard"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300 flex items-center justify-between gap-4"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={loadDashboard}
            className="font-semibold underline whitespace-nowrap"
          >
            Retry
          </button>
        </div>
      )}

      {/* Real Database Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Analyzed PDFs',
            value: loading ? '—' : String(data?.summary.documentsCount ?? 0),
            detail: 'Saved study documents',
            route: '/pdf-analyzer' as AppRoute,
          },
          {
            label: 'Average Quiz Score',
            value:
              loading
                ? '—'
                : data?.summary.averageQuizScore !== null && data?.summary.averageQuizScore !== undefined
                ? `${data.summary.averageQuizScore}%`
                : 'No attempts',
            detail: `${data?.summary.quizAttemptsCount ?? 0} graded attempts`,
            route: '/quizzes' as AppRoute,
          },
          {
            label: 'Flashcards Learned',
            value: loading
              ? '—'
              : `${data?.summary.flashcardsLearned ?? 0}/${data?.summary.flashcardsCount ?? 0}`,
            detail: `${data?.flashcardStats.revision ?? 0} marked for revision`,
            route: '/flashcards' as AppRoute,
          },
          {
            label: 'Study Tasks Done',
            value: loading
              ? '—'
              : `${data?.summary.completedTasksCount ?? 0}/${data?.summary.totalTasksCount ?? 0}`,
            detail: `${data?.summary.totalStudyMinutes ?? 0} total study min`,
            route: '/planner' as AppRoute,
          },
        ].map((metric) => (
          <button
            key={metric.label}
            type="button"
            onClick={() => onNavigate(metric.route)}
            className="text-left p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors"
          >
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{metric.label}</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
              {metric.value}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{metric.detail}</p>
          </button>
        ))}
      </div>

      {/* Quick Launch Learning Modules */}
      <div>
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white mb-4">
          Learning Modules
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            {
              title: 'Smart PDF Analyzer',
              desc: 'Upload PDFs to extract summaries, exam notes, and key definitions.',
              icon: FileText,
              route: '/pdf-analyzer' as AppRoute,
              cta: 'Upload PDF',
            },
            {
              title: 'AI Learning Assistant',
              desc: 'Ask doubts step-by-step and query your uploaded lecture documents.',
              icon: MessageSquareText,
              route: '/assistant' as AppRoute,
              cta: 'Start Chat',
            },
            {
              title: 'Quiz Generator',
              desc: 'Generate Easy, Medium, or Hard MCQ tests with instant explanations.',
              icon: HelpCircle,
              route: '/quizzes' as AppRoute,
              cta: 'Create Quiz',
            },
            {
              title: 'Smart Flashcards',
              desc: 'Study flip-cards with Learned and Revision active-recall tracking.',
              icon: Layers,
              route: '/flashcards' as AppRoute,
              cta: 'Study Decks',
            },
            {
              title: 'Study Planner',
              desc: 'Build an AI-assisted exam schedule and track daily milestones.',
              icon: CalendarClock,
              route: '/planner' as AppRoute,
              cta: 'Plan Schedule',
            },
            {
              title: 'Progress Analytics',
              desc: 'Review quiz score trends, weak topics, and logged study hours.',
              icon: CheckCircle2,
              route: '/progress' as AppRoute,
              cta: 'View Progress',
            },
          ].map((mod) => {
            const Icon = mod.icon;
            return (
              <div
                key={mod.title}
                className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between"
              >
                <div>
                  <Icon className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                  <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white">
                    {mod.title}
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {mod.desc}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(mod.route)}
                  className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:underline self-start"
                >
                  <span>{mod.cta}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Upcoming Tasks & Recent Documents */}
      <div className="grid lg:grid-cols-2 gap-6">
        <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Upcoming Study Tasks
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('/planner')}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Open Planner
            </button>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-12 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse"
                />
              ))}
            </div>
          ) : data && data.pendingTasks.length > 0 ? (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.pendingTasks.slice(0, 5).map((task) => (
                <li key={task.id} className="py-3 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {task.topic}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {task.subject} · {task.estimatedMinutes} min · Priority: {task.priority}
                    </p>
                  </div>
                  <span className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums shrink-0">
                    {task.dueDate}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="py-8 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                No upcoming tasks scheduled yet.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/planner')}
                className="mt-3 px-4 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 rounded-lg transition-colors"
              >
                Create First Study Plan
              </button>
            </div>
          )}
        </section>

        <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Recent Analyzed Documents
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('/pdf-analyzer')}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              View Library
            </button>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-12 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse"
                />
              ))}
            </div>
          ) : data && data.recentDocuments.length > 0 ? (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.recentDocuments.map((doc) => (
                <li key={doc.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {doc.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {doc.subject} · {new Date(doc.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('/pdf-analyzer')}
                    className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
                  >
                    Open
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="py-8 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Upload a PDF lecture note or textbook chapter to generate exam summaries.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/pdf-analyzer')}
                className="mt-3 px-4 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 rounded-lg transition-colors"
              >
                Upload First PDF
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
