import React, { useState } from 'react';
import { ArrowLeft, GraduationCap, Loader2, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import type { AppRoute } from '../types/index.ts';

interface AuthPageProps {
  onNavigate: (route: AppRoute) => void;
}

function GoogleIcon() {
  return (
    <svg className="h-4.5 w-4.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export function LoginPage({ onNavigate }: AuthPageProps) {
  const { signInWithGoogle, authError, clearAuthError } = useAuth();
  const [submitting, setSubmitting] = useState(false);

  const handleGoogleLogin = async () => {
    setSubmitting(true);
    const ok = await signInWithGoogle();
    setSubmitting(false);
    if (ok) {
      onNavigate('/dashboard');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col justify-between p-6">
      <div className="max-w-7xl w-full mx-auto">
        <button
          type="button"
          onClick={() => {
            clearAuthError();
            onNavigate('/');
          }}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to AI StudyMate</span>
        </button>
      </div>

      <div className="max-w-md w-full mx-auto my-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8">
        <div className="flex items-center gap-2.5 mb-6">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <GraduationCap className="h-5 w-5" />
          </span>
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            AI StudyMate
          </span>
        </div>

        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Sign in to your workspace
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Access your uploaded PDFs, AI chat history, quiz scores, flashcards, and personalized
          study schedule.
        </p>

        {authError && (
          <div
            role="alert"
            className="mt-5 p-3.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300"
          >
            {authError}
          </div>
        )}

        <button
          type="button"
          disabled={submitting}
          onClick={handleGoogleLogin}
          className="mt-6 w-full flex items-center justify-center gap-3 px-4 py-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-sm font-semibold text-slate-900 dark:text-white transition-colors disabled:opacity-60"
        >
          {submitting ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : <GoogleIcon />}
          <span>{submitting ? 'Signing in...' : 'Continue with Google'}</span>
        </button>

        <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800 flex items-start gap-2.5 text-xs text-slate-500 dark:text-slate-400">
          <ShieldCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
          <p>
            Protected with verified Google Authentication. Your documents, quizzes, and study plans
            are isolated strictly to your private student account.
          </p>
        </div>

        <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
          New to AI StudyMate?{' '}
          <button
            type="button"
            onClick={() => {
              clearAuthError();
              onNavigate('/signup');
            }}
            className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
          >
            Set up your student profile
          </button>
        </p>
      </div>

      <p className="text-center text-xs text-slate-500 dark:text-slate-400">
        AI StudyMate · Team Vikash · Bansal Institute of Science &amp; Technology, Bhopal
      </p>
    </div>
  );
}

export function SignupPage({ onNavigate }: AuthPageProps) {
  const { signInWithGoogle, authError, clearAuthError } = useAuth();
  const [fullName, setFullName] = useState('');
  const [college, setCollege] = useState('Bansal Institute of Science & Technology, Bhopal');
  const [branch, setBranch] = useState('Computer Science & Engineering');
  const [semester, setSemester] = useState('Semester 6');
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(90);
  const [submitting, setSubmitting] = useState(false);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const ok = await signInWithGoogle({
      fullName: fullName.trim() || undefined,
      college: college.trim() || undefined,
      branch: branch.trim() || undefined,
      semester: semester.trim() || undefined,
      dailyGoalMinutes,
    });
    setSubmitting(false);
    if (ok) {
      onNavigate('/dashboard');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col justify-between p-6">
      <div className="max-w-7xl w-full mx-auto">
        <button
          type="button"
          onClick={() => {
            clearAuthError();
            onNavigate('/');
          }}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to AI StudyMate</span>
        </button>
      </div>

      <div className="max-w-lg w-full mx-auto my-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8">
        <div className="flex items-center gap-2.5 mb-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <GraduationCap className="h-5 w-5" />
          </span>
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            AI StudyMate
          </span>
        </div>

        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Create your student workspace
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          Personalize your academic profile and sign in securely with Google to start studying.
        </p>

        {authError && (
          <div
            role="alert"
            className="mt-4 p-3.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300"
          >
            {authError}
          </div>
        )}

        <form onSubmit={handleSignup} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="signup-name"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Full Name
            </label>
            <input
              id="signup-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g., Vikash Sahu"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label
              htmlFor="signup-college"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              College / University
            </label>
            <input
              id="signup-college"
              type="text"
              value={college}
              onChange={(e) => setCollege(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="signup-branch"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Branch / Major
              </label>
              <input
                id="signup-branch"
                type="text"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label
                htmlFor="signup-semester"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Semester / Year
              </label>
              <input
                id="signup-semester"
                type="text"
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="signup-goal"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Daily Study Goal: <span className="font-mono">{dailyGoalMinutes} min/day</span>
            </label>
            <input
              id="signup-goal"
              type="range"
              min={30}
              max={300}
              step={15}
              value={dailyGoalMinutes}
              onChange={(e) => setDailyGoalMinutes(Number(e.target.value))}
              className="w-full accent-indigo-600"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="mt-2 w-full flex items-center justify-center gap-3 px-4 py-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-sm font-semibold text-white transition-colors disabled:opacity-60"
          >
            {submitting ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : <GoogleIcon />}
            <span>{submitting ? 'Setting up workspace...' : 'Complete Signup with Google'}</span>
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
          Already have an account?{' '}
          <button
            type="button"
            onClick={() => {
              clearAuthError();
              onNavigate('/login');
            }}
            className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
          >
            Sign in
          </button>
        </p>
      </div>

      <p className="text-center text-xs text-slate-500 dark:text-slate-400">
        AI StudyMate · Learn Smarter. Understand Better. Achieve More.
      </p>
    </div>
  );
}
