import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarClock,
  Check,
  Loader2,
  Plus,
  Trash2,
  Wand2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { apiRequest } from '../lib/api.ts';
import type { StudyTask } from '../types/index.ts';

function defaultDateOffset(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function StudyPlannerPage() {
  const { profile } = useAuth();
  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [filter, setFilter] = useState<'all' | 'pending' | 'completed'>('all');

  // Manual Task Form
  const [subject, setSubject] = useState('');
  const [topic, setTopic] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState(() => defaultDateOffset(2));
  const [estimatedMinutes, setEstimatedMinutes] = useState(45);
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');

  // AI Plan Generator Form
  const [aiSubjects, setAiSubjects] = useState('');
  const [aiExamDate, setAiExamDate] = useState(() => defaultDateOffset(14));
  const [aiDailyMinutes, setAiDailyMinutes] = useState(profile?.dailyGoalMinutes ?? 90);
  const [aiFocusNotes, setAiFocusNotes] = useState('');

  const [loading, setLoading] = useState(true);
  const [savingTask, setSavingTask] = useState(false);
  const [generatingPlan, setGeneratingPlan] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ tasks: StudyTask[] }>('/api/tasks');
      setTasks(res.tasks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load study tasks.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !topic.trim()) {
      setError('Please enter both Subject and Topic.');
      return;
    }

    setSavingTask(true);
    setError(null);
    try {
      const res = await apiRequest<{ task: StudyTask }>('/api/tasks', {
        method: 'POST',
        body: {
          subject: subject.trim(),
          topic: topic.trim(),
          description: description.trim(),
          dueDate,
          estimatedMinutes,
          priority,
        },
      });
      setTasks((prev) => [res.task, ...prev]);
      setSubject('');
      setTopic('');
      setDescription('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create study task.');
    } finally {
      setSavingTask(false);
    }
  };

  const handleGeneratePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const subjectList = aiSubjects
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (subjectList.length === 0) {
      setError('Enter one or more subjects separated by commas (e.g., DBMS, Operating Systems, Algorithms).');
      return;
    }

    setGeneratingPlan(true);
    setError(null);
    try {
      const res = await apiRequest<{ tasks: StudyTask[] }>('/api/tasks/generate-plan', {
        method: 'POST',
        body: {
          subjects: subjectList,
          examDate: aiExamDate,
          dailyGoalMinutes: aiDailyMinutes,
          focusNotes: aiFocusNotes.trim() || undefined,
        },
      });
      setTasks((prev) => [...res.tasks, ...prev]);
      setAiSubjects('');
      setAiFocusNotes('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate AI study schedule.');
    } finally {
      setGeneratingPlan(false);
    }
  };

  const handleToggle = async (task: StudyTask) => {
    setError(null);
    try {
      const res = await apiRequest<{ task: StudyTask }>(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        body: { completed: !task.completed },
      });
      setTasks((prev) => prev.map((t) => (t.id === res.task.id ? res.task : t)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update task.');
    }
  };

  const handleDelete = async (id: number) => {
    setError(null);
    try {
      await apiRequest(`/api/tasks/${id}`, { method: 'DELETE' });
      setTasks((prev) => prev.filter((t) => t.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete task.');
    }
  };

  const filteredTasks = tasks.filter((t) => {
    if (filter === 'pending') return !t.completed;
    if (filter === 'completed') return t.completed;
    return true;
  });

  const completedCount = tasks.filter((t) => t.completed).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Personalized Study Planner
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Organize subjects and deadlines manually, or generate a day-by-day AI exam schedule tailored
          to your daily study budget.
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

      {/* Two side-by-side creation panels */}
      <div className="grid lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleGeneratePlan}
          className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Wand2 className="h-4.5 w-4.5 text-indigo-600 dark:text-indigo-400" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              AI Study Schedule Generator
            </h2>
          </div>

          <div>
            <label
              htmlFor="plan-subjects"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
            >
              Subjects / Topics (comma-separated)
            </label>
            <input
              id="plan-subjects"
              type="text"
              value={aiSubjects}
              onChange={(e) => setAiSubjects(e.target.value)}
              placeholder="e.g., Data Structures, Operating Systems, Computer Networks"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="plan-date"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
              >
                Target Exam / Deadline Date
              </label>
              <input
                id="plan-date"
                type="date"
                value={aiExamDate}
                onChange={(e) => setAiExamDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="plan-mins"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
              >
                Daily Goal (minutes)
              </label>
              <input
                id="plan-mins"
                type="number"
                min={30}
                max={480}
                step={15}
                value={aiDailyMinutes}
                onChange={(e) => setAiDailyMinutes(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="plan-notes"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
            >
              Focus Priorities (Optional)
            </label>
            <input
              id="plan-notes"
              type="text"
              value={aiFocusNotes}
              onChange={(e) => setAiFocusNotes(e.target.value)}
              placeholder="e.g., Extra practice on SQL joins and CPU scheduling numericals"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <button
            type="submit"
            disabled={generatingPlan}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-sm font-semibold text-white transition-colors disabled:opacity-50"
          >
            {generatingPlan ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Generating Study Schedule...</span>
              </>
            ) : (
              <>
                <Wand2 className="h-4 w-4" />
                <span>Generate AI Schedule</span>
              </>
            )}
          </button>
        </form>

        <form
          onSubmit={handleAddTask}
          className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Plus className="h-4.5 w-4.5 text-blue-600 dark:text-blue-400" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Add Study Task
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="task-subject"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
              >
                Subject
              </label>
              <input
                id="task-subject"
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g., Algorithms"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label
                htmlFor="task-topic"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
              >
                Topic / Goal
              </label>
              <input
                id="task-topic"
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g., Dijkstra & Bellman-Ford"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="task-due"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
              >
                Due Date
              </label>
              <input
                id="task-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label
                htmlFor="task-duration"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
              >
                Minutes
              </label>
              <input
                id="task-duration"
                type="number"
                min={10}
                max={360}
                step={5}
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label
                htmlFor="task-priority"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
              >
                Priority
              </label>
              <select
                id="task-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as 'low' | 'medium' | 'high')}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="task-desc"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
            >
              Notes (Optional)
            </label>
            <input
              id="task-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Solve 5 previous-year university questions"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <button
            type="submit"
            disabled={savingTask}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white text-sm font-semibold transition-colors disabled:opacity-50"
          >
            {savingTask ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            <span>Add Task to Schedule</span>
          </button>
        </form>
      </div>

      {/* Tasks Schedule Table */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Scheduled Study Tasks
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
              {completedCount} of {tasks.length} completed
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'pending', label: 'Upcoming' },
                { id: 'completed', label: 'Completed' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  filter === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="py-6 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
            ))}
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="py-12 text-center">
            <CalendarClock className="h-8 w-8 mx-auto text-slate-300 dark:text-slate-700" />
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              No study tasks match this filter yet.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredTasks.map((task) => (
              <li key={task.id} className="py-4 flex items-start justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => handleToggle(task)}
                    aria-label={task.completed ? 'Mark task incomplete' : 'Mark task complete'}
                    className={`mt-0.5 h-5 w-5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                      task.completed
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'border-slate-300 dark:border-slate-600 hover:border-indigo-500'
                    }`}
                  >
                    {task.completed && <Check className="h-3.5 w-3.5" />}
                  </button>

                  <div className="min-w-0">
                    <p
                      className={`text-sm font-semibold ${
                        task.completed
                          ? 'line-through text-slate-400 dark:text-slate-500'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {task.topic}
                    </p>
                    {task.description && (
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                        {task.description}
                      </p>
                    )}
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {task.subject} · <span className="font-mono tabular-nums">{task.estimatedMinutes} min</span> · Priority:{' '}
                      <span
                        className={`capitalize font-medium ${
                          task.priority === 'high'
                            ? 'text-red-600 dark:text-red-400'
                            : task.priority === 'medium'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {task.priority}
                      </span>
                      {task.aiGenerated ? ' · AI Planned' : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                    {task.dueDate}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDelete(task.id)}
                    className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded"
                    aria-label={`Delete ${task.topic}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
