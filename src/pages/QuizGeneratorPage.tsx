import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  HelpCircle,
  Loader2,
  RotateCcw,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { apiRequest } from '../lib/api.ts';
import type {
  QuizAttempt,
  QuizGradeResult,
  QuizQuestion,
  QuizSummary,
  StudyDocument,
} from '../types/index.ts';

interface QuizGeneratorPageProps {
  prefill?: { documentId?: number | null; topic?: string } | null;
  onConsumePrefill?: () => void;
}

export function QuizGeneratorPage({ prefill, onConsumePrefill }: QuizGeneratorPageProps) {
  const { profile } = useAuth();
  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [documents, setDocuments] = useState<StudyDocument[]>([]);

  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>(
    profile?.preferredDifficulty ?? 'medium'
  );
  const [count, setCount] = useState(5);
  const [documentId, setDocumentId] = useState<number | null>(null);

  const [activeQuiz, setActiveQuiz] = useState<QuizSummary | null>(null);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [answers, setAnswers] = useState<number[]>([]);
  const [gradeResults, setGradeResults] = useState<QuizGradeResult[] | null>(null);
  const [latestAttempt, setLatestAttempt] = useState<QuizAttempt | null>(null);

  const [loadingList, setLoadingList] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (prefill) {
      if (prefill.topic) setTopic(prefill.topic);
      if (prefill.documentId !== undefined) setDocumentId(prefill.documentId ?? null);
      onConsumePrefill?.();
    }
  }, [prefill, onConsumePrefill]);

  const loadData = useCallback(async () => {
    setLoadingList(true);
    try {
      const [quizRes, docRes] = await Promise.all([
        apiRequest<{ quizzes: QuizSummary[] }>('/api/quizzes'),
        apiRequest<{ documents: StudyDocument[] }>('/api/documents'),
      ]);
      setQuizzes(quizRes.quizzes);
      setDocuments(docRes.documents);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load quizzes.');
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openQuiz = async (quizId: number) => {
    setError(null);
    setGradeResults(null);
    setLatestAttempt(null);
    try {
      const res = await apiRequest<{
        quiz: QuizSummary;
        questions: QuizQuestion[];
        attempts: QuizAttempt[];
      }>(`/api/quizzes/${quizId}`);
      setActiveQuiz(res.quiz);
      setQuestions(res.questions);
      setAnswers(new Array(res.questions.length).fill(-1));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open quiz.');
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = topic.trim();
    if (!trimmed) {
      setError('Please enter a topic or select a PDF document to generate questions.');
      return;
    }

    setGenerating(true);
    setError(null);
    setGradeResults(null);
    setLatestAttempt(null);

    try {
      const res = await apiRequest<{
        quiz: QuizSummary;
        questions: QuizQuestion[];
      }>('/api/quizzes/generate', {
        method: 'POST',
        body: {
          topic: trimmed,
          difficulty,
          count,
          documentId,
        },
      });

      setActiveQuiz(res.quiz);
      setQuestions(res.questions);
      setAnswers(new Array(res.questions.length).fill(-1));
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate quiz.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmit = async () => {
    if (!activeQuiz || submitting) return;
    if (answers.some((a) => a === -1)) {
      setError('Please answer every question before submitting your quiz.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await apiRequest<{
        attempt: QuizAttempt;
        results: QuizGradeResult[];
      }>(`/api/quizzes/${activeQuiz.id}/submit`, {
        method: 'POST',
        body: { answers },
      });

      setLatestAttempt(res.attempt);
      setGradeResults(res.results);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit quiz.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteQuiz = async (id: number) => {
    setError(null);
    try {
      await apiRequest(`/api/quizzes/${id}`, { method: 'DELETE' });
      setQuizzes((prev) => prev.filter((q) => q.id !== id));
      if (activeQuiz?.id === id) {
        setActiveQuiz(null);
        setQuestions([]);
        setGradeResults(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete quiz.');
    }
  };

  const answeredCount = answers.filter((a) => a !== -1).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Intelligent Quiz Generator
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Generate adaptive MCQs from any academic topic or uploaded PDF, submit answers for instant
          grading, and review detailed explanations.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {/* Generator Controls */}
      <form
        onSubmit={handleGenerate}
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6"
      >
        <div className="grid sm:grid-cols-2 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-4">
            <label
              htmlFor="quiz-topic"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
            >
              Topic or Syllabus Unit
            </label>
            <input
              id="quiz-topic"
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g., Database Normalization & ACID"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="lg:col-span-3">
            <label
              htmlFor="quiz-doc"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
            >
              Source PDF (Optional)
            </label>
            <select
              id="quiz-doc"
              value={documentId ?? ''}
              onChange={(e) => {
                const val = e.target.value ? Number(e.target.value) : null;
                setDocumentId(val);
                if (val && !topic.trim()) {
                  const found = documents.find((d) => d.id === val);
                  if (found) setTopic(found.title);
                }
              }}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">Topic Only</option>
              {documents.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.title}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Difficulty
            </span>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(['easy', 'medium', 'hard'] as const).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setDifficulty(level)}
                  className={`py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                    difficulty === level
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-1">
            <label
              htmlFor="quiz-count"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
            >
              MCQs
            </label>
            <select
              id="quiz-count"
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="w-full px-2.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white"
            >
              {[5, 8, 10, 12].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <button
              type="submit"
              disabled={generating}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-sm font-semibold text-white transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Generating...</span>
                </>
              ) : (
                <>
                  <HelpCircle className="h-4 w-4" />
                  <span>Generate Quiz</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      {/* Split Layout: Saved Quizzes + Active Quiz Runner */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Saved Quizzes
            </h2>
            <span className="font-mono text-xs text-slate-500 tabular-nums">{quizzes.length}</span>
          </div>

          {loadingList ? (
            <div className="py-4 space-y-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-14 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
              ))}
            </div>
          ) : quizzes.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Generate your first AI practice quiz above.
            </p>
          ) : (
            <ul className="mt-2 space-y-1.5 max-h-[540px] overflow-y-auto">
              {quizzes.map((q) => {
                const active = activeQuiz?.id === q.id;
                return (
                  <li
                    key={q.id}
                    className={`group flex items-start justify-between gap-2 rounded-lg p-3 transition-colors ${
                      active
                        ? 'bg-indigo-50 dark:bg-indigo-500/15'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openQuiz(q.id)}
                      className="flex-1 min-w-0 text-left"
                    >
                      <p
                        className={`text-sm font-medium truncate ${
                          active
                            ? 'text-indigo-700 dark:text-indigo-300'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {q.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 capitalize">
                        {q.difficulty} · {q.questionCount} Qs
                        {q.bestPercentage !== null ? ` · Best ${q.bestPercentage}%` : ' · Not taken'}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteQuiz(q.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded opacity-70 group-hover:opacity-100"
                      aria-label={`Delete ${q.title}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        <section className="lg:col-span-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 min-h-[420px]">
          {!activeQuiz ? (
            <div className="py-16 text-center max-w-md mx-auto">
              <HelpCircle className="h-8 w-8 mx-auto text-slate-300 dark:text-slate-700" />
              <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white">
                Ready to test your knowledge
              </h3>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                Generate a new quiz from any subject or PDF, or open a saved quiz from the left panel.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                    {activeQuiz.topic} · {activeQuiz.difficulty} difficulty ·{' '}
                    <span className="font-mono tabular-nums">
                      {answeredCount}/{questions.length} answered
                    </span>
                  </p>
                  <h2 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white">
                    {activeQuiz.title}
                  </h2>
                </div>

                {latestAttempt && (
                  <button
                    type="button"
                    onClick={() => {
                      setGradeResults(null);
                      setLatestAttempt(null);
                      setAnswers(new Array(questions.length).fill(-1));
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-400 transition-colors whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Retake Quiz</span>
                  </button>
                )}
              </div>

              {/* Score Summary Banner after grading */}
              {latestAttempt && (
                <div className="p-5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                      Quiz Graded &amp; Saved to Progress
                    </p>
                    <p className="mt-1 font-mono text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
                      {latestAttempt.score}/{latestAttempt.totalQuestions} ({latestAttempt.percentage}%)
                    </p>
                  </div>
                  {latestAttempt.weakTopics.length > 0 ? (
                    <div className="sm:text-right">
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                        Topics to Review
                      </p>
                      <p className="mt-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                        {latestAttempt.weakTopics.join(' · ')}
                      </p>
                    </div>
                  ) : (
                    <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                      Perfect score across all subtopics.
                    </p>
                  )}
                </div>
              )}

              {/* Question List */}
              <div className="space-y-6">
                {questions.map((q, qIndex) => {
                  const graded = gradeResults?.[qIndex];
                  const selected = answers[qIndex];

                  return (
                    <div
                      key={q.id}
                      className="pb-6 border-b border-slate-100 dark:border-slate-800 last:border-0"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white leading-relaxed">
                          <span className="font-mono text-indigo-600 dark:text-indigo-400 mr-2">
                            Q{qIndex + 1}.
                          </span>
                          {q.question}
                        </p>
                        <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                          {q.topicTag}
                        </span>
                      </div>

                      <div className="mt-3 grid gap-2">
                        {q.options.map((opt, optIdx) => {
                          const isSelected = selected === optIdx;
                          const isCorrectOption = graded && optIdx === graded.correctIndex;
                          const isWrongSelected =
                            graded && isSelected && optIdx !== graded.correctIndex;

                          let style =
                            'border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200';
                          if (graded) {
                            if (isCorrectOption) {
                              style =
                                'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200';
                            } else if (isWrongSelected) {
                              style =
                                'border-red-400 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200';
                            }
                          } else if (isSelected) {
                            style =
                              'border-indigo-600 bg-indigo-50/80 dark:bg-indigo-500/15 text-indigo-900 dark:text-indigo-200';
                          }

                          return (
                            <button
                              key={optIdx}
                              type="button"
                              disabled={Boolean(graded)}
                              onClick={() => {
                                setAnswers((prev) => {
                                  const next = [...prev];
                                  next[qIndex] = optIdx;
                                  return next;
                                });
                              }}
                              className={`w-full text-left px-4 py-2.5 rounded-lg border text-sm transition-colors flex items-center justify-between gap-3 ${style}`}
                            >
                              <span>
                                <span className="font-mono text-xs mr-2.5 opacity-70">
                                  {String.fromCharCode(65 + optIdx)}.
                                </span>
                                {opt}
                              </span>
                              {isCorrectOption && (
                                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                              )}
                              {isWrongSelected && (
                                <XCircle className="h-4 w-4 text-red-600 shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {graded && (
                        <div className="mt-3 p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            Explanation:{' '}
                          </span>
                          {graded.explanation}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {!gradeResults && questions.length > 0 && (
                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleSubmit}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-sm font-semibold text-white transition-colors disabled:opacity-50"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Grading Quiz...</span>
                      </>
                    ) : (
                      <span>Submit &amp; Calculate Score</span>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
