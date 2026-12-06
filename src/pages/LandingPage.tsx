import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Brain,
  CalendarClock,
  ClipboardCheck,
  Compass,
  Eye,
  FileSearch,
  FileText,
  GraduationCap,
  HelpCircle,
  Layers,
  LayoutGrid,
  LogIn,
  Mail,
  MapPin,
  Menu,
  MessageSquareText,
  SlidersHorizontal,
  Sparkles,
  Target,
  TrendingUp,
  UploadCloud,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import type { AppRoute } from '../types/index.ts';
import HERO_ILLUSTRATION from '../assets/images/hero_ai_ecosystem_dark_1796485248244.jpg';
import WORKSPACE_IMAGE from '../assets/images/hero_study_workspace_1796479560508.jpg';
import AVATAR_VIKASH from '../assets/images/avatar_vikash_1796479562025.jpg';
import AVATAR_VINEET from '../assets/images/avatar_vineet_1796479562896.jpg';

interface LandingPageProps {
  onNavigate: (route: AppRoute) => void;
}

const REVEAL_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

function ResilientImage({
  src,
  alt,
  className,
  fallbackTitle,
  fallbackIcon: FallbackIcon = GraduationCap,
  loading = 'lazy',
  darkFallback = false,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle: string;
  fallbackIcon?: React.ComponentType<{ className?: string }>;
  loading?: 'eager' | 'lazy';
  darkFallback?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`w-full h-full flex flex-col items-center justify-center p-6 text-center ${
          darkFallback
            ? 'bg-gradient-to-br from-[#0B112B] via-[#171547] to-[#1E1452] text-white'
            : 'bg-gradient-to-br from-blue-50 via-indigo-50/70 to-violet-50 text-slate-800'
        } ${className ?? ''}`}
      >
        <FallbackIcon
          className={`h-10 w-10 mb-2.5 ${darkFallback ? 'text-sky-400' : 'text-indigo-600'}`}
        />
        <p className="text-sm font-semibold">{fallbackTitle}</p>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

function TeamAvatar({
  src,
  name,
  initials,
}: {
  src: string;
  name: string;
  initials: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="h-24 w-24 rounded-full bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 text-white font-display text-2xl font-bold flex items-center justify-center shrink-0 ring-4 ring-indigo-50 shadow-sm">
        {initials}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={`${name} — Team Vikash`}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-24 w-24 rounded-full object-cover object-top ring-4 ring-indigo-50 border border-indigo-200/70 shadow-sm shrink-0"
    />
  );
}

const BRAND_STORY_PARAGRAPHS: string[] = [
  'Learning should never feel confusing, overwhelming, or disconnected.',
  'Students work hard every day, but study materials are scattered across PDFs, notes, books, and different platforms. Understanding difficult concepts and preparing for examinations can take valuable time.',
  'We created AI StudyMate with one simple vision: make learning smarter, simpler, and more personalized.',
  'AI StudyMate brings document analysis, AI-powered explanations, intelligent quizzes, flashcards, and study planning together in one unified platform.',
  'Our mission is to help students spend less time struggling with information and more time understanding what they learn.',
];

const BRAND_VALUES: Array<{
  number: string;
  title: string;
  description: string;
  detail: string;
  icon: React.ComponentType<{ className?: string }>;
  iconSurface: string;
}> = [
  {
    number: '01',
    title: 'Simplicity',
    description: 'Make complex learning easier.',
    detail:
      'Turn dense academic chapters and scattered lecture notes into structured, distraction-free clarity.',
    icon: Compass,
    iconSurface: 'bg-sky-50 text-sky-600',
  },
  {
    number: '02',
    title: 'Intelligence',
    description: 'Use AI to support smarter learning.',
    detail:
      'Apply thoughtful AI assistance to explain concepts, answer PDF doubts, and generate exam-ready material.',
    icon: Brain,
    iconSurface: 'bg-indigo-50 text-indigo-600',
  },
  {
    number: '03',
    title: 'Personalization',
    description: 'Support individual learning needs.',
    detail:
      'Adapt explanations, quiz difficulty levels, flashcards, and daily study schedules to every student.',
    icon: SlidersHorizontal,
    iconSurface: 'bg-violet-50 text-violet-600',
  },
  {
    number: '04',
    title: 'Growth',
    description: 'Help students continuously improve.',
    detail:
      'Track quiz mastery, study consistency, and weak topics so every session builds lasting confidence.',
    icon: TrendingUp,
    iconSurface: 'bg-blue-50 text-blue-600',
  },
];

interface FeatureCardItem {
  title: string;
  description: string;
  detail: string;
  route: AppRoute;
  ctaLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  iconSurface: string;
  spanClass: string;
}

const CORE_FEATURES: FeatureCardItem[] = [
  {
    title: 'AI Chat',
    description: 'Ask questions and get step-by-step explanations.',
    detail:
      'Solve academic doubts in simple language, explore derivations with real examples, and ground answers in your uploaded documents.',
    route: '/assistant',
    ctaLabel: 'Open AI Chat',
    icon: MessageSquareText,
    iconSurface: 'bg-blue-50 text-blue-600',
    spanClass: 'sm:col-span-1 lg:col-span-3',
  },
  {
    title: 'PDF Analyzer',
    description: 'Upload and analyze study documents.',
    detail:
      'Upload lecture slides, lab manuals, or textbook chapters up to 20 MB to extract clean text, structured concepts, and key definitions automatically.',
    route: '/pdf-analyzer',
    ctaLabel: 'Open PDF Analyzer',
    icon: FileSearch,
    iconSurface: 'bg-violet-50 text-violet-600',
    spanClass: 'sm:col-span-1 lg:col-span-3',
  },
  {
    title: 'Smart Summaries',
    description: 'Generate clear exam-oriented notes.',
    detail:
      'Turn lengthy chapters into organized revision summaries, core formulas, and high-yield exam takeaways ready for review.',
    route: '/pdf-analyzer',
    ctaLabel: 'Generate Notes',
    icon: FileText,
    iconSurface: 'bg-indigo-50 text-indigo-600',
    spanClass: 'sm:col-span-1 lg:col-span-2',
  },
  {
    title: 'Quiz Generator',
    description: 'Practice intelligent topic-based quizzes.',
    detail:
      'Create Easy, Medium, and Hard MCQs from topics or PDFs with automatic grading and answer explanations.',
    route: '/quizzes',
    ctaLabel: 'Start a Quiz',
    icon: HelpCircle,
    iconSurface: 'bg-blue-50 text-blue-600',
    spanClass: 'sm:col-span-1 lg:col-span-2',
  },
  {
    title: 'Flashcards',
    description: 'Revise important concepts quickly.',
    detail:
      'Study with interactive 3D flip cards and mark concepts as Learned or Needs Revision for focused active recall.',
    route: '/flashcards',
    ctaLabel: 'Practice Flashcards',
    icon: Layers,
    iconSurface: 'bg-violet-50 text-violet-600',
    spanClass: 'sm:col-span-1 lg:col-span-2',
  },
  {
    title: 'Study Planner',
    description: 'Organize your daily study schedule.',
    detail:
      'Add subjects, set exam deadlines, define daily hour targets, and generate balanced AI-assisted study tasks.',
    route: '/planner',
    ctaLabel: 'Open Study Planner',
    icon: CalendarClock,
    iconSurface: 'bg-indigo-50 text-indigo-600',
    spanClass: 'sm:col-span-1 lg:col-span-3',
  },
  {
    title: 'Progress Dashboard',
    description: 'Track your learning progress.',
    detail:
      'Monitor quiz score trends, logged study time, flashcard mastery, and weak-topic diagnostics in one unified view.',
    route: '/progress',
    ctaLabel: 'View Progress',
    icon: BarChart3,
    iconSurface: 'bg-sky-50 text-sky-600',
    spanClass: 'sm:col-span-2 lg:col-span-3',
  },
];

const WORKFLOW_STEPS: Array<{
  number: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    number: '01',
    title: 'Upload',
    description: 'Upload your PDF or enter a study topic.',
    icon: UploadCloud,
  },
  {
    number: '02',
    title: 'Analyze',
    description: 'AI understands your study material.',
    icon: Brain,
  },
  {
    number: '03',
    title: 'Learn',
    description: 'Get summaries and personalized explanations.',
    icon: BookOpen,
  },
  {
    number: '04',
    title: 'Practice',
    description: 'Generate quizzes and flashcards.',
    icon: ClipboardCheck,
  },
];

const WHY_CHOOSE_BENEFITS: Array<{
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
}> = [
  {
    title: 'Smarter, Personalized Learning',
    description:
      'Break down complex university topics with AI explanations, quiz difficulty tiers, and schedules tailored to your syllabus and weak areas.',
    icon: Brain,
    accentClass: 'bg-blue-50 text-blue-600',
  },
  {
    title: 'Faster Exam Revision',
    description:
      'Condense dense textbooks and lecture PDFs into concise exam notes, key definitions, and graded practice sets in minutes.',
    icon: Zap,
    accentClass: 'bg-violet-50 text-violet-600',
  },
  {
    title: 'All-in-One Learning Platform',
    description:
      'Keep your uploaded PDFs, AI chat history, summaries, flashcards, planner, and progress analytics unified in one private workspace.',
    icon: LayoutGrid,
    accentClass: 'bg-indigo-50 text-indigo-600',
  },
  {
    title: 'AI-Powered PDF Assistance',
    description:
      'Chat directly with your saved documents to verify concepts, trace formulas, and clear doubts without switching tabs.',
    icon: Sparkles,
    accentClass: 'bg-sky-50 text-sky-600',
  },
  {
    title: 'Smart Active-Recall Tools',
    description:
      'Reinforce retention with 3D flip flashcards and targeted revision tracking so high-priority topics stay sharp.',
    icon: Target,
    accentClass: 'bg-violet-50 text-violet-600',
  },
  {
    title: 'Student-Focused Interface',
    description:
      'Clean, distraction-free navigation built for real semester deadlines across Android phones, tablets, and laptops.',
    icon: Compass,
    accentClass: 'bg-blue-50 text-blue-600',
  },
];

const TEAM_MEMBERS = [
  {
    name: 'Vikash Sahu',
    role: 'Team Leader',
    focus: 'Full-Stack Architecture, Database Design & AI Integration',
    institution: 'Bansal Institute of Science & Technology, Bhopal',
    avatar: AVATAR_VIKASH,
    initials: 'VS',
  },
  {
    name: 'Vineet Vishwakarma',
    role: 'Team Member',
    focus: 'Frontend Experience, UI Systems & Product Engineering',
    institution: 'Bansal Institute of Science & Technology, Bhopal',
    avatar: AVATAR_VINEET,
    initials: 'VV',
  },
];

export function LandingPage({ onNavigate }: LandingPageProps) {
  const { user } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const scrollToSection = (sectionId: string) => {
    setMobileMenuOpen(false);
    if (sectionId === 'home') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const openAppRoute = (route: AppRoute) => {
    setMobileMenuOpen(false);
    if (route === '/login' || route === '/signup' || route === '/') {
      onNavigate(route);
      return;
    }
    onNavigate(user ? route : '/login');
  };

  const openGetStarted = () => {
    setMobileMenuOpen(false);
    onNavigate(user ? '/dashboard' : '/signup');
  };

  return (
    <div className="min-h-screen bg-white text-slate-900 relative overflow-x-clip selection:bg-indigo-100 selection:text-indigo-900">
      {/* 1. STICKY NAVIGATION BAR */}
      <header className="sticky top-0 z-50 bg-white/90 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Brand Wordmark */}
          <button
            type="button"
            onClick={() => scrollToSection('home')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/20 shrink-0">
              <GraduationCap className="h-5 w-5" />
            </span>
            <span className="font-display text-lg font-bold tracking-tight text-slate-900">
              AI StudyMate
            </span>
          </button>

          {/* Primary Navigation Links */}
          <nav
            className="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-600"
            aria-label="Primary navigation"
          >
            <button
              type="button"
              onClick={() => scrollToSection('home')}
              className="hover:text-indigo-600 transition-colors duration-150 whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-indigo-600/40"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('brand-story')}
              className="hover:text-indigo-600 transition-colors duration-150 whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-indigo-600/40"
            >
              Brand Story
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('features')}
              className="hover:text-indigo-600 transition-colors duration-150 whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-indigo-600/40"
            >
              Features
            </button>
            <button
              type="button"
              onClick={() => openAppRoute('/assistant')}
              className="hover:text-indigo-600 transition-colors duration-150 whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-indigo-600/40"
            >
              AI Assistant
            </button>
            <button
              type="button"
              onClick={() => openAppRoute('/pdf-analyzer')}
              className="hover:text-indigo-600 transition-colors duration-150 whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-indigo-600/40"
            >
              PDF Analyzer
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('about-team')}
              className="hover:text-indigo-600 transition-colors duration-150 whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-indigo-600/40"
            >
              About Us
            </button>
          </nav>

          {/* Auth & Get Started Actions */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => openAppRoute(user ? '/dashboard' : '/login')}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 text-sm font-semibold text-slate-800 bg-white border border-slate-200/90 hover:border-indigo-300 hover:text-indigo-700 hover:bg-indigo-50/40 rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              <LogIn className="h-4 w-4 text-indigo-600" />
              <span>{user ? 'Dashboard' : 'Login'}</span>
            </button>
            <button
              type="button"
              onClick={openGetStarted}
              className="hidden sm:inline-flex items-center justify-center px-5 py-2 text-sm font-semibold text-white rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 hover:brightness-105 shadow-sm shadow-indigo-600/25 transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              Get Started
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="lg:hidden h-11 w-11 inline-flex items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 transition-colors"
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-slate-200/80 bg-white/95 backdrop-blur-md px-4 py-4 space-y-1">
            <button
              type="button"
              onClick={() => scrollToSection('home')}
              className="flex w-full items-center min-h-[44px] px-3 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-indigo-600"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('brand-story')}
              className="flex w-full items-center min-h-[44px] px-3 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-indigo-600"
            >
              Brand Story
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('features')}
              className="flex w-full items-center min-h-[44px] px-3 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-indigo-600"
            >
              Features
            </button>
            <button
              type="button"
              onClick={() => openAppRoute('/assistant')}
              className="flex w-full items-center min-h-[44px] px-3 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-indigo-600"
            >
              AI Assistant
            </button>
            <button
              type="button"
              onClick={() => openAppRoute('/pdf-analyzer')}
              className="flex w-full items-center min-h-[44px] px-3 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-indigo-600"
            >
              PDF Analyzer
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('about-team')}
              className="flex w-full items-center min-h-[44px] px-3 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-indigo-600"
            >
              About Us
            </button>

            <div className="pt-3 mt-2 border-t border-slate-100 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => openAppRoute(user ? '/dashboard' : '/login')}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
              >
                {user ? 'Dashboard' : 'Login'}
              </button>
              <button
                type="button"
                onClick={openGetStarted}
                className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 text-sm font-semibold text-white shadow-sm"
              >
                Get Started
              </button>
            </div>
          </div>
        )}
      </header>

      <main>
        {/* 2. PREMIUM DEEP NAVY & PURPLE HERO SECTION */}
        <section
          id="home"
          className="relative overflow-hidden pt-14 pb-20 sm:pt-20 sm:pb-28 lg:pt-24 lg:pb-32 bg-gradient-to-br from-[#070B1E] via-[#11153A] to-[#1D1348] text-white"
        >
          {/* Ambient Electric Blue & Royal Purple Aurora Glows */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="animate-hero-orb absolute -top-40 -left-24 h-[520px] w-[520px] rounded-full bg-gradient-to-br from-blue-500/30 via-sky-400/20 to-indigo-600/20 blur-3xl" />
            <div className="animate-hero-orb-reverse absolute -top-24 right-[-10%] h-[560px] w-[560px] rounded-full bg-gradient-to-bl from-violet-500/30 via-purple-600/25 to-blue-500/15 blur-3xl" />
            <div className="animate-hero-orb absolute -bottom-44 left-1/3 h-[420px] w-[620px] rounded-full bg-gradient-to-tr from-sky-500/20 via-indigo-500/20 to-violet-500/25 blur-3xl" />
            <div
              className="absolute inset-0 opacity-[0.07]"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(148,163,184,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.35) 1px, transparent 1px)',
                backgroundSize: '56px 56px',
              }}
            />
          </div>

          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid lg:grid-cols-12 gap-12 lg:gap-12 items-center">
              {/* Left Column: Brand Kicker, Headlines, Description & CTAs */}
              <div className="lg:col-span-6">
                <motion.p
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, ease: REVEAL_EASE }}
                  className="text-sm font-semibold text-sky-300 tracking-wide mb-4"
                >
                  AI StudyMate · Learn Smarter. Understand Better. Achieve More.
                </motion.p>

                <motion.h1
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.52, delay: 0.06, ease: REVEAL_EASE }}
                  className="font-display text-[clamp(2.35rem,4.4vw,3.85rem)] font-extrabold tracking-tight leading-[1.07] text-white"
                >
                  Your Learning Journey,{' '}
                  <span className="animate-hero-gradient bg-gradient-to-r from-sky-300 via-blue-400 to-violet-300 bg-clip-text text-transparent">
                    Powered by AI.
                  </span>
                </motion.h1>

                <motion.p
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.52, delay: 0.12, ease: REVEAL_EASE }}
                  className="mt-5 font-display text-xl sm:text-2xl font-bold text-indigo-100 tracking-tight"
                >
                  Don&apos;t Just Study More. Understand More.
                </motion.p>

                <motion.p
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.52, delay: 0.18, ease: REVEAL_EASE }}
                  className="mt-4 text-base sm:text-[17px] text-slate-300 leading-relaxed max-w-xl"
                >
                  Meet your personal AI-powered learning companion. Turn complex PDFs into clear
                  knowledge, understand difficult concepts, practice with intelligent quizzes, and
                  achieve your academic goals with confidence.
                </motion.p>

                <motion.div
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.52, delay: 0.24, ease: REVEAL_EASE }}
                  className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5"
                >
                  <motion.button
                    type="button"
                    whileHover={{ y: -2, scale: 1.01 }}
                    whileTap={{ scale: 0.99 }}
                    onClick={openGetStarted}
                    className="animate-hero-gradient inline-flex items-center justify-center gap-2 min-h-[50px] px-7 py-3 rounded-xl text-sm sm:text-base font-semibold text-white bg-gradient-to-r from-sky-500 via-blue-600 to-violet-600 shadow-[0_14px_34px_-8px_rgba(56,189,248,0.45)] hover:shadow-[0_18px_40px_-8px_rgba(99,102,241,0.55)] transition-shadow duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
                  >
                    <span>Start Learning</span>
                    <ArrowRight className="h-4 w-4" />
                  </motion.button>

                  <motion.button
                    type="button"
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.99 }}
                    onClick={() => scrollToSection('features')}
                    className="inline-flex items-center justify-center gap-2 min-h-[50px] px-7 py-3 rounded-xl text-sm sm:text-base font-semibold text-white bg-white/10 hover:bg-white/15 backdrop-blur-md border border-white/20 hover:border-sky-300/45 transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
                  >
                    <span>Explore Features</span>
                  </motion.button>
                </motion.div>

                {/* Unboxed Capability Summary Strip */}
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.5, delay: 0.32 }}
                  className="mt-9 pt-6 border-t border-white/12 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm text-slate-300"
                >
                  <span>PDF Analysis</span>
                  <span aria-hidden="true" className="text-sky-400/70">
                    ·
                  </span>
                  <span>AI Learning Assistant</span>
                  <span aria-hidden="true" className="text-sky-400/70">
                    ·
                  </span>
                  <span>Intelligent Quizzes</span>
                  <span aria-hidden="true" className="text-sky-400/70">
                    ·
                  </span>
                  <span>Flashcards &amp; Analytics</span>
                </motion.div>
              </div>

              {/* Right Column: Floating Glassmorphism AI Learning Ecosystem Illustration */}
              <motion.div
                initial={{ opacity: 0, y: 20, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.65, delay: 0.12, ease: REVEAL_EASE }}
                className="lg:col-span-6"
              >
                <div className="relative">
                  {/* Soft Electric Blue & Violet Halo */}
                  <div
                    aria-hidden="true"
                    className="animate-hero-orb-reverse absolute -inset-5 rounded-[2.25rem] bg-gradient-to-tr from-sky-500/25 via-indigo-500/20 to-violet-500/30 blur-2xl"
                  />

                  {/* Glassmorphic Showcase Frame */}
                  <div className="animate-landing-float relative p-[1.5px] rounded-[1.75rem] bg-gradient-to-br from-sky-400/50 via-indigo-400/30 to-violet-400/50 shadow-[0_32px_80px_-20px_rgba(14,165,233,0.3)]">
                    <div className="p-2.5 sm:p-3 rounded-[1.65rem] bg-[#0B1026]/80 backdrop-blur-xl">
                      <div className="aspect-[4/3] w-full overflow-hidden rounded-[1.2rem] bg-[#090D1F]">
                        <ResilientImage
                          src={HERO_ILLUSTRATION}
                          alt="AI StudyMate connected learning workspace illustrating floating PDF lecture documents, AI study assistant chat, smart multiple-choice quiz cards, active-recall flashcards, and learning progress analytics"
                          loading="eager"
                          darkFallback
                          fallbackTitle="AI StudyMate Connected Learning Workspace"
                          className="w-full h-full object-cover"
                        />
                      </div>

                      {/* Clean Glassmorphic Quick-Jump Strip */}
                      <div className="mt-2.5 px-3 py-2.5 rounded-xl bg-white/[0.05] border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                        <span className="font-medium text-sky-200">
                          Unified AI Study Ecosystem
                        </span>
                        <div className="flex items-center gap-3 text-slate-300">
                          <button
                            type="button"
                            onClick={() => openAppRoute('/pdf-analyzer')}
                            className="hover:text-sky-300 transition-colors whitespace-nowrap"
                          >
                            PDFs
                          </button>
                          <span aria-hidden="true" className="text-white/25">
                            /
                          </span>
                          <button
                            type="button"
                            onClick={() => openAppRoute('/assistant')}
                            className="hover:text-sky-300 transition-colors whitespace-nowrap"
                          >
                            AI Tutor
                          </button>
                          <span aria-hidden="true" className="text-white/25">
                            /
                          </span>
                          <button
                            type="button"
                            onClick={() => openAppRoute('/quizzes')}
                            className="hover:text-sky-300 transition-colors whitespace-nowrap"
                          >
                            Quizzes
                          </button>
                          <span aria-hidden="true" className="text-white/25">
                            /
                          </span>
                          <button
                            type="button"
                            onClick={() => openAppRoute('/progress')}
                            className="hover:text-sky-300 transition-colors whitespace-nowrap"
                          >
                            Analytics
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </section>

        {/* 3. BRAND STORY, BRAND VALUES, VISION & MISSION SECTION */}
        <section
          id="brand-story"
          className="relative py-20 sm:py-28 bg-gradient-to-b from-slate-50/70 via-white to-white border-b border-slate-200/75"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            {/* Editorial Two-Column Brand Story Narrative */}
            <div className="grid lg:grid-cols-12 gap-10 lg:gap-14 items-start">
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.55, ease: REVEAL_EASE }}
                className="lg:col-span-5 lg:sticky lg:top-24"
              >
                <p className="text-sm font-semibold text-indigo-600">Our Brand Story</p>
                <h2 className="mt-2.5 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 leading-[1.12]">
                  Every Student Deserves a Smarter Way to Learn.
                </h2>
                <p className="mt-5 font-display text-lg sm:text-xl font-semibold text-indigo-700 leading-snug">
                  Because real learning is not about studying more. It is about understanding more.
                </p>
                <div className="mt-6 pt-6 border-t border-slate-200/80 text-xs sm:text-sm text-slate-500">
                  Built by Team Vikash · Bansal Institute of Science &amp; Technology, Bhopal
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.6, delay: 0.08, ease: REVEAL_EASE }}
                className="lg:col-span-7 space-y-5 text-base sm:text-[17px] text-slate-600 leading-[1.78]"
              >
                {BRAND_STORY_PARAGRAPHS.map((paragraph, index) => (
                  <p
                    key={index}
                    className={
                      index === 0
                        ? 'text-lg sm:text-xl font-semibold text-slate-900 leading-relaxed'
                        : ''
                    }
                  >
                    {paragraph}
                  </p>
                ))}
                <p className="pt-2 font-display text-lg sm:text-xl font-bold text-slate-900 leading-snug">
                  Because real learning is not about studying more. It is about understanding more.
                </p>
              </motion.div>
            </div>

            {/* 4. BRAND VALUES — Four Clean Editorial Cards */}
            <div className="mt-20 pt-16 border-t border-slate-200/75">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-blue-600">Brand Values</p>
                  <h3 className="mt-2 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
                    The Four Principles Behind AI StudyMate
                  </h3>
                </div>
                <p className="text-sm sm:text-base text-slate-600 max-w-md">
                  Every feature in our platform is designed around clarity, thoughtful AI support,
                  and steady student progress.
                </p>
              </div>

              <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {BRAND_VALUES.map((value, idx) => {
                  const Icon = value.icon;
                  return (
                    <motion.div
                      key={value.title}
                      initial={{ opacity: 0, y: 18 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.15 }}
                      transition={{ duration: 0.45, delay: idx * 0.06, ease: REVEAL_EASE }}
                      className="p-6 rounded-2xl bg-white border border-slate-200/85 hover:border-indigo-300 hover:-translate-y-0.5 hover:shadow-[0_18px_36px_-18px_rgba(79,70,229,0.18)] transition-all duration-150 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-5">
                          <div
                            className={`h-11 w-11 rounded-xl ${value.iconSurface} flex items-center justify-center`}
                          >
                            <Icon className="h-5 w-5" />
                          </div>
                          <span className="font-mono text-xs font-semibold text-slate-400 tabular-nums">
                            {value.number}
                          </span>
                        </div>
                        <h4 className="font-display text-lg font-bold text-slate-900">
                          {value.title}
                        </h4>
                        <p className="mt-1.5 text-sm font-semibold text-indigo-700">
                          {value.description}
                        </p>
                        <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
                          {value.detail}
                        </p>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>

            {/* 5. OUR VISION & OUR MISSION */}
            <div className="mt-12 grid md:grid-cols-2 gap-6">
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.5, ease: REVEAL_EASE }}
                className="relative overflow-hidden p-8 sm:p-9 rounded-3xl bg-gradient-to-br from-[#0A102A] via-[#151845] to-[#221759] text-white shadow-[0_24px_54px_-22px_rgba(30,27,75,0.45)]"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-20 -right-20 h-56 w-56 rounded-full bg-sky-400/15 blur-3xl"
                />
                <div className="relative">
                  <div className="h-11 w-11 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-sky-300 mb-5">
                    <Eye className="h-5 w-5" />
                  </div>
                  <p className="text-xs font-semibold text-sky-300 tracking-wide">Our Vision</p>
                  <h3 className="mt-2 font-display text-2xl font-bold text-white leading-snug">
                    Smarter, Simpler Learning for Every Student
                  </h3>
                  <p className="mt-3.5 text-base sm:text-[17px] text-slate-200 leading-relaxed">
                    Every student deserves access to smarter, simpler, and more personalized
                    learning support.
                  </p>
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.5, delay: 0.08, ease: REVEAL_EASE }}
                className="relative overflow-hidden p-8 sm:p-9 rounded-3xl bg-gradient-to-br from-blue-50/90 via-indigo-50/60 to-violet-50/85 border border-indigo-200/75"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-20 -right-20 h-56 w-56 rounded-full bg-indigo-400/15 blur-3xl"
                />
                <div className="relative">
                  <div className="h-11 w-11 rounded-xl bg-white border border-indigo-200/80 flex items-center justify-center text-indigo-600 mb-5 shadow-xs">
                    <Target className="h-5 w-5" />
                  </div>
                  <p className="text-xs font-semibold text-indigo-600 tracking-wide">Our Mission</p>
                  <h3 className="mt-2 font-display text-2xl font-bold text-slate-900 leading-snug">
                    Understanding, Practice, and Revision in One Place
                  </h3>
                  <p className="mt-3.5 text-base sm:text-[17px] text-slate-700 leading-relaxed">
                    Build a practical, accessible, and student-focused AI learning platform that
                    combines understanding, practice, and revision in one place.
                  </p>
                </div>
              </motion.div>
            </div>
          </div>
        </section>

        {/* 6. CORE FEATURES SECTION — 7 Functional Workspace Modules */}
        <section id="features" className="py-20 sm:py-24">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="max-w-2xl">
                <p className="text-sm font-semibold text-indigo-600">Core Features</p>
                <h2 className="mt-2 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
                  Everything You Need to Learn Smarter
                </h2>
              </div>
              <p className="text-sm sm:text-base text-slate-600 max-w-md leading-relaxed">
                Every module below launches directly into your live AI StudyMate workspace—built for
                daily lectures, assignments, and exam preparation.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-5">
              {CORE_FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <button
                    key={feature.title}
                    type="button"
                    onClick={() => openAppRoute(feature.route)}
                    className={`${feature.spanClass} group text-left p-6 sm:p-7 rounded-2xl bg-white/90 backdrop-blur-sm border border-slate-200/85 hover:border-indigo-300 hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-16px_rgba(79,70,229,0.16)] transition-all duration-150 flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600`}
                  >
                    <div>
                      <div
                        className={`h-11 w-11 rounded-xl ${feature.iconSurface} flex items-center justify-center mb-4 transition-transform duration-150 group-hover:scale-105`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <h3 className="font-display text-lg font-bold text-slate-900 group-hover:text-indigo-700 transition-colors">
                        {feature.title}
                      </h3>
                      <p className="mt-1.5 text-sm font-medium text-slate-800">
                        {feature.description}
                      </p>
                      <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                        {feature.detail}
                      </p>
                    </div>

                    <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-xs sm:text-sm font-semibold text-indigo-600">
                      <span>{feature.ctaLabel}</span>
                      <ArrowUpRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* 7. HOW IT WORKS SECTION */}
        <section
          id="how-it-works"
          className="py-20 sm:py-24 bg-gradient-to-b from-slate-50/80 via-indigo-50/35 to-slate-50/80 border-y border-slate-200/75"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-sm font-semibold text-violet-600">How It Works</p>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
                Four Simple Steps to Smarter Exam Prep
              </h2>
              <p className="mt-3 text-base text-slate-600 leading-relaxed">
                Go from a raw syllabus PDF or difficult topic to complete mastery without juggling
                disconnected tools.
              </p>
            </div>

            <div className="relative mt-14">
              <div
                aria-hidden="true"
                className="hidden lg:block absolute top-8 left-12 right-12 h-px bg-gradient-to-r from-blue-200 via-indigo-300 to-violet-200"
              />
              <div
                aria-hidden="true"
                className="lg:hidden absolute top-8 bottom-8 left-7 w-px bg-gradient-to-b from-blue-200 via-indigo-300 to-violet-200"
              />

              <ol className="grid grid-cols-1 lg:grid-cols-4 gap-6 relative">
                {WORKFLOW_STEPS.map((step) => {
                  const Icon = step.icon;
                  return (
                    <li key={step.number} className="relative flex lg:block gap-5 items-start">
                      <div className="relative z-10 flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white border border-indigo-200/90 shadow-xs text-indigo-600">
                        <Icon className="h-6 w-6" />
                      </div>

                      <div className="flex-1 lg:mt-6 p-6 rounded-2xl bg-white/90 backdrop-blur-sm border border-slate-200/80">
                        <div className="flex items-center gap-2 text-xs font-semibold text-indigo-600">
                          <span className="font-mono tabular-nums">Step {step.number}</span>
                        </div>
                        <h3 className="mt-1.5 font-display text-lg font-bold text-slate-900">
                          {step.number}. {step.title}
                        </h3>
                        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                          {step.description}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>
        </section>

        {/* 8. WHY CHOOSE AI STUDYMATE */}
        <section id="why-choose" className="py-20 sm:py-24">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
              <div className="lg:col-span-5 flex flex-col justify-between gap-6">
                <div>
                  <p className="text-sm font-semibold text-blue-600">Why Choose AI StudyMate</p>
                  <h2 className="mt-2 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
                    Smarter Learning Built Around Real Student Workflows
                  </h2>
                  <p className="mt-3 text-base text-slate-600 leading-relaxed">
                    Instead of scattering notes across chats, folders, and revision apps, keep your
                    entire semester organized in one calm, personalized workspace.
                  </p>
                </div>

                <div className="overflow-hidden rounded-2xl border border-slate-200/85 bg-white">
                  <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100">
                    <ResilientImage
                      src={WORKSPACE_IMAGE}
                      alt="Bright modern university library desk with a laptop, engineering textbooks, and handwritten study notebook"
                      fallbackTitle="Focused University Study Workspace"
                      fallbackIcon={BookOpen}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="px-5 py-4 bg-white border-t border-slate-100">
                    <p className="text-sm font-semibold text-slate-900">
                      Built for semester exams, labs, and daily revision
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Private student accounts · Saved PDF library · Persistent study history
                    </p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7 grid sm:grid-cols-2 gap-4 content-center">
                {WHY_CHOOSE_BENEFITS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="p-6 rounded-2xl bg-white border border-slate-200/85 hover:border-indigo-200 transition-colors duration-150"
                    >
                      <div
                        className={`h-10 w-10 rounded-xl ${item.accentClass} flex items-center justify-center mb-4`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <h3 className="font-display text-base font-bold text-slate-900">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* 9. TEAM STORY — Team Vikash with Circular Portraits */}
        <section
          id="about-team"
          className="py-20 sm:py-24 bg-gradient-to-b from-slate-50/70 to-white border-t border-slate-200/75"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.5, ease: REVEAL_EASE }}
              className="text-center max-w-2xl mx-auto"
            >
              <p className="text-sm font-semibold text-indigo-600">Team Story</p>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
                Meet Team Vikash
              </h2>
              <p className="mt-3 text-base text-slate-600 leading-relaxed">
                Born at Bansal Institute of Science &amp; Technology, Bhopal for Hack4Hack
                Buildathon 1.0—built by students who experienced scattered study materials firsthand
                and set out to create a smarter academic companion.
              </p>
              <p className="mt-2 text-xs sm:text-sm font-medium text-indigo-700">
                Bansal Institute of Science &amp; Technology, Bhopal
              </p>
            </motion.div>

            <div className="mt-12 grid sm:grid-cols-2 gap-6 max-w-4xl mx-auto">
              {TEAM_MEMBERS.map((member, idx) => (
                <motion.div
                  key={member.name}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.48, delay: idx * 0.08, ease: REVEAL_EASE }}
                  className="p-6 sm:p-7 rounded-2xl bg-white border border-slate-200/85 hover:border-indigo-300 hover:shadow-[0_18px_36px_-18px_rgba(79,70,229,0.16)] transition-all duration-150 flex flex-col sm:flex-row items-center text-center sm:text-left gap-5"
                >
                  <TeamAvatar
                    src={member.avatar}
                    name={member.name}
                    initials={member.initials}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-indigo-600">{member.role}</p>
                    <h3 className="mt-0.5 font-display text-xl font-bold text-slate-900">
                      {member.name}
                    </h3>
                    <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{member.focus}</p>
                    <p className="mt-2 text-xs text-slate-500">{member.institution}</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* 10. FINAL CALL TO ACTION SECTION */}
        <section className="py-12 sm:py-18">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#090F29] via-[#1B1858] to-[#3B1F82] px-6 py-14 sm:px-14 sm:py-18 text-center shadow-[0_28px_64px_-20px_rgba(30,27,75,0.5)]">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-28 -right-24 h-72 w-72 rounded-full bg-sky-400/20 blur-3xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-28 -left-24 h-72 w-72 rounded-full bg-violet-400/20 blur-3xl"
              />

              <div className="relative max-w-2xl mx-auto">
                <p className="text-sm font-semibold text-sky-300">
                  Learn Smarter. Understand Better. Achieve More.
                </p>
                <h2 className="mt-2.5 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                  Ready to Transform Your Learning Experience?
                </h2>
                <p className="mt-4 text-base sm:text-lg text-slate-200 leading-relaxed">
                  Upload your study PDFs, understand complex topics faster, and prepare for exams
                  with confidence using AI StudyMate.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5">
                  <button
                    type="button"
                    onClick={openGetStarted}
                    className="inline-flex items-center justify-center gap-2 min-h-[50px] px-8 py-3.5 rounded-xl bg-gradient-to-r from-sky-500 via-blue-600 to-violet-600 text-white hover:brightness-110 text-sm sm:text-base font-bold shadow-lg shadow-sky-500/25 transition-all duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    <span>Start Learning</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openAppRoute(user ? '/dashboard' : '/login')}
                    className="inline-flex items-center justify-center gap-2 min-h-[50px] px-7 py-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white text-sm sm:text-base font-semibold transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    <span>{user ? 'Open Dashboard' : 'Login to Workspace'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 11. FOOTER */}
      <footer id="contact" className="border-t border-slate-200/85 bg-slate-50/90">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 pb-10 border-b border-slate-200/80">
            <div className="lg:col-span-4">
              <button
                type="button"
                onClick={() => scrollToSection('home')}
                className="flex items-center gap-2.5 text-left"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 text-white">
                  <GraduationCap className="h-5 w-5" />
                </span>
                <span className="font-display text-base font-bold text-slate-900">
                  AI StudyMate
                </span>
              </button>
              <p className="mt-3.5 text-sm text-slate-600 leading-relaxed max-w-sm">
                Learn Smarter. Understand Better. Achieve More. An AI-powered learning platform
                helping students analyze PDFs, clarify concepts, generate quizzes, and organize exam
                preparation.
              </p>
            </div>

            <div className="lg:col-span-2">
              <h3 className="font-display text-sm font-bold text-slate-900">Quick Links</h3>
              <ul className="mt-3.5 space-y-2.5 text-sm text-slate-600">
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection('home')}
                    className="hover:text-indigo-600 transition-colors"
                  >
                    Home
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection('brand-story')}
                    className="hover:text-indigo-600 transition-colors"
                  >
                    Brand Story
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection('features')}
                    className="hover:text-indigo-600 transition-colors"
                  >
                    Features
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection('about-team')}
                    className="hover:text-indigo-600 transition-colors"
                  >
                    Team Story
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => openAppRoute(user ? '/dashboard' : '/login')}
                    className="hover:text-indigo-600 transition-colors"
                  >
                    {user ? 'Student Dashboard' : 'Login'}
                  </button>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-3">
              <h3 className="font-display text-sm font-bold text-slate-900">Features</h3>
              <ul className="mt-3.5 space-y-2.5 text-sm text-slate-600">
                <li>
                  <button
                    type="button"
                    onClick={() => openAppRoute('/assistant')}
                    className="hover:text-indigo-600 transition-colors"
                  >
                    AI Chat Assistant
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => openAppRoute('/pdf-analyzer')}
                    className="hover:text-indigo-600 transition-colors"
                  >
                    PDF Analyzer &amp; Smart Notes
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => openAppRoute('/quizzes')}
                    className="hover:text-indigo-600 transition-colors"
                  >
                    Quiz Generator
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => openAppRoute('/flashcards')}
                    className="hover:text-indigo-600 transition-colors"
                  >
                    Flashcards
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => openAppRoute('/planner')}
                    className="hover:text-indigo-600 transition-colors"
                  >
                    Study Planner
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => openAppRoute('/progress')}
                    className="hover:text-indigo-600 transition-colors"
                  >
                    Progress Dashboard
                  </button>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-3">
              <h3 className="font-display text-sm font-bold text-slate-900">Contact</h3>
              <ul className="mt-3.5 space-y-3 text-sm text-slate-600">
                <li className="flex items-start gap-2.5">
                  <Mail className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
                  <a
                    href="mailto:vikashsahu1786@gmail.com"
                    className="hover:text-indigo-600 transition-colors break-all"
                  >
                    vikashsahu1786@gmail.com
                  </a>
                </li>
                <li className="flex items-start gap-2.5">
                  <MapPin className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
                  <span>Bansal Institute of Science &amp; Technology, Bhopal</span>
                </li>
                <li className="text-xs text-slate-500 pt-1">
                  Team Vikash · Vikash Sahu &amp; Vineet Vishwakarma
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
            <p>Copyright © 2026 AI StudyMate. All Rights Reserved.</p>
            <p>Learn Smarter. Understand Better. Achieve More.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
