import React, { useEffect, useState } from 'react';
import { Check, Loader2, Moon, Sun, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { apiRequest } from '../lib/api.ts';
import type { StudentProfile } from '../types/index.ts';

export function ProfilePage() {
  const { profile, user, setProfileState } = useAuth();
  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [college, setCollege] = useState(profile?.college ?? '');
  const [branch, setBranch] = useState(profile?.branch ?? '');
  const [semester, setSemester] = useState(profile?.semester ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName);
      setCollege(profile.college);
      setBranch(profile.branch);
      setSemester(profile.semester);
      setBio(profile.bio);
    }
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setError('Full name cannot be empty.');
      return;
    }

    setSaving(true);
    setError(null);
    setSavedMsg(null);

    try {
      const res = await apiRequest<{ profile: StudentProfile }>('/api/profile', {
        method: 'PATCH',
        body: {
          fullName: fullName.trim(),
          college: college.trim(),
          branch: branch.trim(),
          semester: semester.trim(),
          bio: bio.trim(),
        },
      });
      setProfileState(res.profile);
      setSavedMsg('Profile saved successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Student Profile
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Keep your academic details up to date for personalized exam notes and study plans.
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

      {savedMsg && (
        <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-sm text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <Check className="h-4 w-4" />
          <span>{savedMsg}</span>
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5"
      >
        <div className="flex items-center gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-indigo-600 text-white shrink-0">
            <User className="h-6 w-6" />
          </span>
          <div>
            <p className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              {profile?.fullName || user?.displayName || 'Student'}
            </p>
            <p className="text-sm text-slate-500 dark:text-slate-400">{profile?.email || user?.email}</p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="prof-name"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
            >
              Full Name
            </label>
            <input
              id="prof-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="prof-sem"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
            >
              Semester / Academic Year
            </label>
            <input
              id="prof-sem"
              type="text"
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="prof-college"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
            >
              College / University
            </label>
            <input
              id="prof-college"
              type="text"
              value={college}
              onChange={(e) => setCollege(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="prof-branch"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
            >
              Branch / Major
            </label>
            <input
              id="prof-branch"
              type="text"
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="prof-bio"
            className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
          >
            Academic Goals &amp; Focus Areas
          </label>
          <textarea
            id="prof-bio"
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="e.g., Preparing for end-semester university exams and GATE CS fundamentals."
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-sm font-semibold text-white transition-colors disabled:opacity-50"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Save Profile Changes</span>
          </button>
        </div>
      </form>
    </div>
  );
}

export function SettingsPage() {
  const { profile, setProfileState } = useAuth();
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(profile?.dailyGoalMinutes ?? 90);
  const [preferredDifficulty, setPreferredDifficulty] = useState<'easy' | 'medium' | 'hard'>(
    profile?.preferredDifficulty ?? 'medium'
  );
  const [preferredLanguage, setPreferredLanguage] = useState(
    profile?.preferredLanguage ?? 'English'
  );
  const [theme, setTheme] = useState<'light' | 'dark'>(profile?.theme ?? 'light');
  const [emailReminders, setEmailReminders] = useState(profile?.emailReminders ?? true);

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setDailyGoalMinutes(profile.dailyGoalMinutes);
      setPreferredDifficulty(profile.preferredDifficulty);
      setPreferredLanguage(profile.preferredLanguage);
      setTheme(profile.theme);
      setEmailReminders(profile.emailReminders);
    }
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      const res = await apiRequest<{ profile: StudentProfile }>('/api/profile', {
        method: 'PATCH',
        body: {
          dailyGoalMinutes,
          preferredDifficulty,
          preferredLanguage,
          theme,
          emailReminders,
        },
      });
      setProfileState(res.profile);
      setSavedMsg('Workspace settings updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Workspace Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Customize your AI response language, default quiz difficulty, daily targets, and display
          theme.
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

      {savedMsg && (
        <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-sm text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <Check className="h-4 w-4" />
          <span>{savedMsg}</span>
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-6"
      >
        <div className="grid sm:grid-cols-2 gap-6">
          <div>
            <label
              htmlFor="set-lang"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
            >
              AI Response Language (Multilingual Support)
            </label>
            <select
              id="set-lang"
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            >
              {['English', 'Hindi', 'Hinglish', 'Spanish', 'French', 'German'].map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="set-diff"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
            >
              Default Quiz Difficulty
            </label>
            <select
              id="set-diff"
              value={preferredDifficulty}
              onChange={(e) =>
                setPreferredDifficulty(e.target.value as 'easy' | 'medium' | 'hard')
              }
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="set-goal"
            className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
          >
            Daily Study Target: <span className="font-mono font-semibold">{dailyGoalMinutes} minutes</span>
          </label>
          <input
            id="set-goal"
            type="range"
            min={30}
            max={360}
            step={15}
            value={dailyGoalMinutes}
            onChange={(e) => setDailyGoalMinutes(Number(e.target.value))}
            className="w-full accent-indigo-600"
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">Interface Theme</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Switch between bright daylight canvas and dark study mode
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                theme === 'light'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              <span>Light</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                theme === 'dark'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              <span>Dark</span>
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Study Plan Reminders
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Keep daily milestone tracking enabled for scheduled deadlines
            </p>
          </div>
          <input
            type="checkbox"
            checked={emailReminders}
            onChange={(e) => setEmailReminders(e.target.checked)}
            aria-label="Enable study plan reminders"
            className="h-4.5 w-4.5 accent-indigo-600 rounded"
          />
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-sm font-semibold text-white transition-colors disabled:opacity-50"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Save Settings</span>
          </button>
        </div>
      </form>
    </div>
  );
}
