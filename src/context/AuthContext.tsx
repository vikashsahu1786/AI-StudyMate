import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { apiRequest } from '../lib/api.ts';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import type { StudentProfile } from '../types/index.ts';

export interface SignupOnboardingPayload {
  fullName?: string;
  college?: string;
  branch?: string;
  semester?: string;
  dailyGoalMinutes?: number;
}

interface AuthContextValue {
  user: User | null;
  profile: StudentProfile | null;
  loading: boolean;
  authError: string | null;
  signInWithGoogle: (onboarding?: SignupOnboardingPayload) => Promise<boolean>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  setProfileState: (profile: StudentProfile) => void;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const applyTheme = useCallback((theme: 'light' | 'dark') => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, []);

  const fetchProfile = useCallback(async () => {
    try {
      const data = await apiRequest<{ profile: StudentProfile }>('/api/profile');
      setProfile(data.profile);
      applyTheme(data.profile.theme === 'dark' ? 'dark' : 'light');
      return data.profile;
    } catch (error) {
      console.error('Profile sync error:', error);
      return null;
    }
  }, [applyTheme]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        await fetchProfile();
      } else {
        setProfile(null);
        applyTheme('light');
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, [fetchProfile, applyTheme]);

  const signInWithGoogle = useCallback(
    async (onboarding?: SignupOnboardingPayload): Promise<boolean> => {
      setAuthError(null);
      try {
        await signInWithPopup(auth, googleAuthProvider);
        if (onboarding && Object.values(onboarding).some((v) => v !== undefined && v !== '')) {
          const cleanPayload: Record<string, string | number> = {};
          if (onboarding.fullName?.trim()) cleanPayload.fullName = onboarding.fullName.trim();
          if (onboarding.college?.trim()) cleanPayload.college = onboarding.college.trim();
          if (onboarding.branch?.trim()) cleanPayload.branch = onboarding.branch.trim();
          if (onboarding.semester?.trim()) cleanPayload.semester = onboarding.semester.trim();
          if (onboarding.dailyGoalMinutes) cleanPayload.dailyGoalMinutes = onboarding.dailyGoalMinutes;

          const updated = await apiRequest<{ profile: StudentProfile }>('/api/profile', {
            method: 'PATCH',
            body: cleanPayload,
          });
          setProfile(updated.profile);
          applyTheme(updated.profile.theme === 'dark' ? 'dark' : 'light');
        } else {
          await fetchProfile();
        }
        return true;
      } catch (error: unknown) {
        const err = error as { code?: string; message?: string };
        if (err?.code === 'auth/popup-closed-by-user') {
          setAuthError('Sign-in window was closed before completing authentication.');
        } else if (err?.code === 'auth/popup-blocked') {
          setAuthError('Pop-up was blocked by your browser. Please allow pop-ups and try again.');
        } else {
          setAuthError(err?.message || 'Unable to sign in with Google. Please try again.');
        }
        return false;
      }
    },
    [applyTheme, fetchProfile]
  );

  const logout = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
    setProfile(null);
    applyTheme('light');
  }, [applyTheme]);

  const refreshProfile = useCallback(async () => {
    await fetchProfile();
  }, [fetchProfile]);

  const setProfileState = useCallback(
    (next: StudentProfile) => {
      setProfile(next);
      applyTheme(next.theme === 'dark' ? 'dark' : 'light');
    },
    [applyTheme]
  );

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        authError,
        signInWithGoogle,
        logout,
        refreshProfile,
        setProfileState,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
