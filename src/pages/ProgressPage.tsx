import React, { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, ArrowRight, RefreshCw } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import type { AppRoute, StudentProgressData } from '../types/index.ts';

interface ProgressPageProps {
  onNavigate: (route: AppRoute) => void;
  onPracticeWeakTopic: (topic: string) => void;
}

export function ProgressPage({ onNavigate, onPracticeWeakTopic }: ProgressPageProps) {
  const [data, setData] = useState<StudentProgressData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadProgress = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<StudentProgressData>('/api/progress');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load progress analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProgress();
  }, [loadProgress]);

  const completionPct =
    data && data.summary.totalTasksCount > 0
      ? Math.round((data.summary.completedTasksCount / data.summary.totalTasksCount) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Progress Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Real-time metrics computed directly from your completed tasks, graded quiz attempts,
            flashcards, and study sessions.
          </p>
        </div>

        <button
          type="button"
          onClick={loadProgress}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors self-start"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Analytics</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Topics Completed</p>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {loading ? '—' : `${data?.summary.completedTasksCount ?? 0}`}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {completionPct}% of {data?.summary.totalTasksCount ?? 0} planned tasks
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Average Quiz Score</p>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {loading
              ? '—'
              : data?.summary.averageQuizScore !== null && data?.summary.averageQuizScore !== undefined
              ? `${data.summary.averageQuizScore}%`
              : 'N/A'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Across {data?.summary.quizAttemptsCount ?? 0} graded quizzes
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Logged Study Time</p>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {loading ? '—' : `${data?.summary.totalStudyMinutes ?? 0} min`}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {data?.summary.documentsCount ?? 0} PDFs analyzed
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Flashcards Mastered</p>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {loading ? '—' : `${data?.flashcardStats.learned ?? 0}/${data?.flashcardStats.total ?? 0}`}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {data?.flashcardStats.revision ?? 0} awaiting revision
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid lg:grid-cols-2 gap-6">
        <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Quiz Score Trend
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Percentage scores across your recent quiz submissions
          </p>

          <div className="mt-6 h-64">
            {data && data.quizTrend.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.quizTrend} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="scoreGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4F46E5" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#4F46E5" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" opacity={0.45} />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} stroke="#94A3B8" />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} stroke="#94A3B8" />
                  <Tooltip
                    formatter={(value: unknown) => [`${value}%`, 'Score']}
                    labelFormatter={(_label, payload) =>
                      payload?.[0]?.payload?.quizTitle ?? 'Quiz Attempt'
                    }
                  />
                  <Area
                    type="monotone"
                    dataKey="percentage"
                    stroke="#4F46E5"
                    strokeWidth={2.5}
                    fill="url(#scoreGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No quiz attempts recorded yet.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('/quizzes')}
                  className="mt-3 px-4 py-2 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-xs font-semibold text-indigo-700 dark:text-indigo-300"
                >
                  Take Your First Quiz
                </button>
              </div>
            )}
          </div>
        </section>

        <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Study Activity (Last 7 Days)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Total minutes logged from PDF analysis, AI tutoring, quizzes, flashcards, and tasks
          </p>

          <div className="mt-6 h-64">
            {data && data.dailyActivity.some((d) => d.minutes > 0) ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.dailyActivity}
                  margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" opacity={0.45} />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} stroke="#94A3B8" />
                  <YAxis tick={{ fontSize: 12 }} stroke="#94A3B8" />
                  <Tooltip formatter={(value: unknown) => [`${value} min`, 'Study Time']} />
                  <Bar dataKey="minutes" fill="#2563EB" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Complete a study activity to start tracking your 7-day learning streak.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Weak Topics + Subject Mastery + Pending Tasks */}
      <div className="grid lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4.5 w-4.5 text-amber-600 dark:text-amber-400" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Identified Weak Topics
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Subtopics missed during graded quizzes, ranked by frequency
          </p>

          {data && data.weakTopics.length > 0 ? (
            <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {data.weakTopics.map((item) => (
                <li key={item.topic} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {item.topic}
                    </p>
                    <p className="text-xs text-amber-700 dark:text-amber-400 font-mono tabular-nums">
                      Missed {item.misses} {item.misses === 1 ? 'time' : 'times'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPracticeWeakTopic(item.topic)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap shrink-0"
                  >
                    <span>Practice Quiz</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No weak topics flagged yet. Take quizzes to automatically pinpoint knowledge gaps.
            </p>
          )}
        </section>

        <section className="lg:col-span-7 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Pending Study Tasks &amp; Subject Progress
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Tasks remaining before upcoming deadlines
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/planner')}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Manage Planner
            </button>
          </div>

          {data && data.subjectBreakdown.length > 0 && (
            <div className="mt-4 space-y-3 pb-5 border-b border-slate-100 dark:border-slate-800">
              {data.subjectBreakdown.map((sub) => (
                <div key={sub.subject}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {sub.subject}
                    </span>
                    <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {sub.completed}/{sub.total} ({sub.rate}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 rounded-full"
                      style={{ width: `${sub.rate}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {data && data.pendingTasks.length > 0 ? (
            <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {data.pendingTasks.slice(0, 6).map((task) => (
                <li key={task.id} className="py-2.5 flex items-center justify-between gap-4 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 dark:text-white truncate">
                      {task.topic}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {task.subject} · {task.estimatedMinutes} min
                    </p>
                  </div>
                  <span className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums shrink-0">
                    Due {task.dueDate}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              All scheduled study tasks are complete, or no tasks have been added yet.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
