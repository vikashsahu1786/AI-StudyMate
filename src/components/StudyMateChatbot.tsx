import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AlertCircle,
  ArrowUpRight,
  BookOpen,
  CalendarClock,
  FileSearch,
  FileText,
  GraduationCap,
  HelpCircle,
  Layers,
  Mail,
  MessageCircle,
  RotateCcw,
  SendHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { auth } from '../lib/firebase.ts';
import type { AppRoute } from '../types/index.ts';

interface StudyMateChatbotProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
}

interface SuggestedAction {
  route: AppRoute;
  label: string;
}

interface WidgetMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  suggestedAction?: SuggestedAction | null;
}

interface QuickReplyItem {
  label: string;
  prompt: string;
  icon: React.ComponentType<{ className?: string }>;
}

const VALID_SUGGESTED_ROUTES = new Set<string>([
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

const QUICK_REPLIES: QuickReplyItem[] = [
  {
    label: 'Help Me Study',
    prompt: 'Help me study effectively today. How can you assist me with difficult concepts?',
    icon: BookOpen,
  },
  {
    label: 'Analyze My PDF',
    prompt: 'How do I upload and analyze a study PDF, and can you summarize my uploaded PDFs?',
    icon: FileSearch,
  },
  {
    label: 'Create Smart Notes',
    prompt: 'How does Smart Notes generation work, and how should I organize my revision notes?',
    icon: FileText,
  },
  {
    label: 'Generate Quiz',
    prompt: 'How do I use the Quiz Generator, and can you give me a quick practice question?',
    icon: HelpCircle,
  },
  {
    label: 'Create Flashcards',
    prompt: 'How can I create and revise flashcards for active recall on AI StudyMate?',
    icon: Layers,
  },
  {
    label: 'Study Planner',
    prompt: 'How does the Study Planner work, and can you suggest a daily study routine for exams?',
    icon: CalendarClock,
  },
  {
    label: 'Website FAQs',
    prompt: 'What are the main features and FAQs of AI StudyMate, including pricing and login help?',
    icon: Sparkles,
  },
  {
    label: 'Contact Support',
    prompt: 'How can I contact AI StudyMate technical support or troubleshoot PDF/login issues?',
    icon: Mail,
  },
];

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function StudyMateChatbot({ currentRoute, onNavigate }: StudyMateChatbotProps) {
  const { user, profile } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<WidgetMessage[]>([]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isSending, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 140);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  const sendMessage = async (rawText: string, isRetry = false) => {
    const trimmed = rawText.trim();
    if (!trimmed || isSending) return;

    setErrorMsg(null);
    setLastFailedPrompt(null);

    const baseMessages =
      isRetry &&
      messages.length > 0 &&
      messages[messages.length - 1].role === 'user' &&
      messages[messages.length - 1].content.trim() === trimmed
        ? messages.slice(0, -1)
        : messages;

    const historyForRequest = baseMessages.slice(-10).map((m) => ({
      role: m.role,
      content: m.content.slice(0, 4000),
    }));

    if (!isRetry) {
      const userMsg: WidgetMessage = {
        id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        role: 'user',
        content: trimmed,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setInput('');
    }

    setIsSending(true);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 35_000);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      };

      // Attach verified Firebase ID token when signed in for strictly read-only personalization
      if (auth.currentUser) {
        try {
          const token = await auth.currentUser.getIdToken();
          if (token) {
            headers.Authorization = `Bearer ${token}`;
          }
        } catch {
          // Proceed safely as guest if token refresh fails
        }
      }

      const response = await fetch('/api/assistant/widget', {
        method: 'POST',
        headers,
        credentials: 'same-origin',
        signal: controller.signal,
        body: JSON.stringify({
          message: trimmed,
          history: historyForRequest,
          currentRoute,
        }),
      });

      const contentType = response.headers.get('content-type') || '';
      const isJsonResponse = contentType.includes('application/json');

      let data: {
        reply?: string;
        error?: string;
        code?: string;
        timestamp?: string;
        suggestedAction?: { route: string; label: string } | null;
      } | null = null;

      if (isJsonResponse) {
        try {
          data = await response.json();
        } catch {
          data = null;
        }
      }

      if (!response.ok) {
        if (data?.error) {
          throw new Error(data.error);
        }
        if (response.status === 429) {
          throw new Error(
            'Gemini API quota or rate limit reached. Please wait a moment and try again.'
          );
        }
        if (response.status === 503) {
          throw new Error(
            'AI service configuration is unavailable. Please verify GEMINI_API_KEY in Settings > Secrets.'
          );
        }
        if (response.status === 504) {
          throw new Error(
            'The request timed out while waiting for Gemini AI. Please try again.'
          );
        }
        if (response.status === 502) {
          throw new Error(
            'Unable to connect to the Gemini AI service right now. Please try again shortly.'
          );
        }
        if (response.status === 404 || response.status === 405) {
          throw new Error(
            `Chatbot backend endpoint is unavailable (HTTP ${response.status}). Please ensure the API server is running.`
          );
        }
        throw new Error(
          `Server error while contacting AI StudyMate Assistant (HTTP ${response.status}). Please try again.`
        );
      }

      if (!isJsonResponse || !data) {
        throw new Error(
          'Received an unexpected non-JSON response from the server. Please refresh the page or verify the backend API is running.'
        );
      }

      if (!data.reply || !data.reply.trim()) {
        throw new Error(
          'AI StudyMate Assistant returned an empty response. Please try asking again.'
        );
      }

      const validAction: SuggestedAction | null =
        data.suggestedAction &&
        VALID_SUGGESTED_ROUTES.has(data.suggestedAction.route) &&
        data.suggestedAction.route !== currentRoute
          ? {
              route: data.suggestedAction.route as AppRoute,
              label: data.suggestedAction.label,
            }
          : null;

      const assistantMsg: WidgetMessage = {
        id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        role: 'assistant',
        content: data.reply,
        timestamp: data.timestamp || new Date().toISOString(),
        suggestedAction: validAction,
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      let message = 'Something went wrong while contacting AI StudyMate Assistant.';
      if (err instanceof Error && err.name === 'AbortError') {
        message =
          'Request timed out after 35 seconds while waiting for Gemini AI. Please try again.';
      } else if (err instanceof TypeError) {
        message =
          'Network connection failed. Please check your internet connection and try again.';
      } else if (err instanceof Error && err.message) {
        message = err.message;
      }
      setErrorMsg(message);
      setLastFailedPrompt(trimmed);
    } finally {
      window.clearTimeout(timeoutId);
      setIsSending(false);
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void sendMessage(input);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void sendMessage(input);
    }
  };

  const handleClearChat = () => {
    setMessages([]);
    setErrorMsg(null);
    setLastFailedPrompt(null);
    inputRef.current?.focus();
  };

  const handleSuggestedNavigation = (route: AppRoute) => {
    setIsOpen(false);
    onNavigate(route);
  };

  const studentFirstName =
    profile?.fullName?.trim().split(/\s+/)[0] || user?.displayName?.trim().split(/\s+/)[0] || null;

  return (
    <>
      {/* Floating Chat Window */}
      <AnimatePresence>
        {isOpen && (
          <motion.section
            key="studymate-chatbot-panel"
            role="dialog"
            aria-label="AI StudyMate Assistant Chat"
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="fixed z-50 inset-x-3 bottom-20 sm:inset-x-auto sm:right-5 sm:bottom-22 sm:w-[412px] h-[min(78dvh,610px)] sm:h-[min(620px,calc(100dvh-7rem))] flex flex-col rounded-3xl overflow-hidden bg-gradient-to-b from-[#0A102B]/98 via-[#0E1436]/98 to-[#13133D]/98 backdrop-blur-2xl border border-white/15 shadow-[0_32px_90px_-20px_rgba(2,6,23,0.85)] text-slate-100"
          >
            {/* Subtle Ambient Top Glow */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-20 -right-16 h-48 w-48 rounded-full bg-gradient-to-br from-sky-500/25 via-blue-500/15 to-violet-500/25 blur-3xl"
            />

            {/* Header */}
            <header className="relative shrink-0 px-4 py-3.5 border-b border-white/10 bg-white/[0.04] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-sky-500 via-blue-600 to-violet-600 flex items-center justify-center text-white shadow-md shadow-sky-500/25 shrink-0">
                  <GraduationCap className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-sm font-bold text-white truncate">
                    AI StudyMate Assistant
                  </h2>
                  <p className="text-[11px] text-slate-300 truncate">
                    Study Tutor &amp; Support · English / हिंदी
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearChat}
                    title="Clear chat"
                    aria-label="Clear chat"
                    className="h-9 px-2.5 inline-flex items-center gap-1.5 rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-white/10 transition-colors focus-visible:outline-2 focus-visible:outline-sky-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Clear</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  title="Close assistant"
                  aria-label="Close assistant"
                  className="h-9 w-9 inline-flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors focus-visible:outline-2 focus-visible:outline-sky-400"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </header>

            {/* Messages Area */}
            <div className="relative flex-1 overflow-y-auto px-4 py-4 space-y-4 scroll-smooth">
              {/* Welcome & Attractive Empty State */}
              {messages.length === 0 ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-white/[0.06] border border-white/10">
                    <div className="flex items-center gap-2 text-sky-300 text-xs font-semibold mb-1.5">
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      <span>Welcome to AI StudyMate</span>
                    </div>
                    <p className="text-sm text-slate-100 leading-relaxed">
                      {studentFirstName
                        ? `Hi ${studentFirstName}! I'm your AI StudyMate Assistant.`
                        : "Hi! I'm your AI StudyMate Assistant."}{' '}
                      Ask me to explain difficult concepts, help with PDFs, quizzes, flashcards, or
                      answer any AI StudyMate support questions in <strong>English</strong> or{' '}
                      <strong>हिंदी</strong>.
                    </p>
                    <p className="mt-2.5 text-[11px] text-slate-400">
                      Private session · Temporary in-memory chat (not saved to database)
                    </p>
                  </div>

                  {/* Quick Reply Options */}
                  <div>
                    <p className="text-[11px] font-semibold text-slate-400 mb-2.5 px-0.5">
                      Quick Actions &amp; Topics
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {QUICK_REPLIES.map((item) => {
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.label}
                            type="button"
                            disabled={isSending}
                            onClick={() => void sendMessage(item.prompt)}
                            className="group text-left px-3 py-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.11] border border-white/10 hover:border-sky-400/45 transition-all duration-150 flex items-center gap-2 min-h-[42px] focus-visible:outline-2 focus-visible:outline-sky-400 disabled:opacity-50"
                          >
                            <Icon className="h-3.5 w-3.5 text-sky-300 shrink-0 group-hover:text-sky-200" />
                            <span className="text-xs font-medium text-slate-100 truncate">
                              {item.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {messages.map((msg) => {
                    const isUser = msg.role === 'user';
                    return (
                      <motion.div
                        key={msg.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                        className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed ${
                            isUser
                              ? 'bg-gradient-to-br from-sky-500 via-blue-600 to-violet-600 text-white rounded-br-md shadow-md shadow-blue-900/30'
                              : 'bg-white/[0.07] border border-white/10 text-slate-100 rounded-bl-md'
                          }`}
                        >
                          {isUser ? (
                            <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                          ) : (
                            <div className="space-y-2 break-words [&_p]:leading-relaxed [&_ul]:list-disc [&_ul]:pl-4 [&_ul]:space-y-1 [&_ol]:list-decimal [&_ol]:pl-4 [&_ol]:space-y-1 [&_strong]:text-white [&_strong]:font-semibold [&_code]:font-mono [&_code]:text-[12px] [&_code]:bg-white/10 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded [&_pre]:bg-slate-950/80 [&_pre]:p-2.5 [&_pre]:rounded-xl [&_pre]:overflow-x-auto [&_h1]:font-display [&_h1]:text-sm [&_h1]:font-bold [&_h2]:font-display [&_h2]:text-sm [&_h2]:font-bold [&_h3]:font-display [&_h3]:text-xs [&_h3]:font-semibold">
                              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                {msg.content}
                              </ReactMarkdown>
                            </div>
                          )}

                          {!isUser && msg.suggestedAction && (
                            <div className="mt-2.5 pt-2 border-t border-white/10">
                              <button
                                type="button"
                                onClick={() =>
                                  handleSuggestedNavigation(msg.suggestedAction!.route)
                                }
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300 hover:text-sky-200 transition-colors"
                              >
                                <span>{msg.suggestedAction.label}</span>
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        <span className="mt-1 px-1 text-[10px] font-mono tabular-nums text-slate-400">
                          {isUser ? 'You' : 'AI StudyMate'} · {formatTime(msg.timestamp)}
                        </span>
                      </motion.div>
                    );
                  })}

                  {/* Typing Indicator */}
                  {isSending && (
                    <div
                      className="flex flex-col items-start"
                      aria-live="polite"
                      aria-label="AI StudyMate is typing"
                    >
                      <div className="px-4 py-3 rounded-2xl rounded-bl-md bg-white/[0.07] border border-white/10 flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-sky-300 animate-bounce [animation-delay:0ms]" />
                        <span className="h-2 w-2 rounded-full bg-blue-400 animate-bounce [animation-delay:140ms]" />
                        <span className="h-2 w-2 rounded-full bg-violet-400 animate-bounce [animation-delay:280ms]" />
                      </div>
                      <span className="mt-1 px-1 text-[10px] text-slate-400">Thinking...</span>
                    </div>
                  )}
                </>
              )}

              {/* Friendly Error Banner with Retry */}
              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/30 text-rose-100 text-xs flex items-start justify-between gap-2.5"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <AlertCircle className="h-4 w-4 text-rose-300 shrink-0 mt-0.5" />
                    <p className="leading-relaxed break-words">{errorMsg}</p>
                  </div>
                  {lastFailedPrompt && (
                    <button
                      type="button"
                      onClick={() => void sendMessage(lastFailedPrompt, true)}
                      className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold transition-colors"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Retry</span>
                    </button>
                  )}
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Compact Quick-Reply Bar When Conversation Active */}
            {messages.length > 0 && !isSending && (
              <div className="shrink-0 px-3 pt-2 pb-1 border-t border-white/8 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {QUICK_REPLIES.slice(0, 5).map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => void sendMessage(item.prompt)}
                    className="shrink-0 px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] border border-white/10 text-[11px] font-medium text-slate-200 whitespace-nowrap transition-colors"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}

            {/* Composer Input */}
            <form
              onSubmit={handleSubmit}
              className="shrink-0 p-3 border-t border-white/10 bg-[#070B1E]/85"
            >
              <div className="flex items-end gap-2">
                <textarea
                  ref={inputRef}
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask in English or हिंदी..."
                  disabled={isSending}
                  maxLength={2000}
                  aria-label="Message AI StudyMate Assistant"
                  className="flex-1 resize-none max-h-28 min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white/[0.07] border border-white/15 focus:border-sky-400/70 focus:outline-none text-sm text-white placeholder:text-slate-400 leading-snug"
                />
                <button
                  type="submit"
                  disabled={isSending || !input.trim()}
                  aria-label="Send message"
                  className="h-11 w-11 shrink-0 inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-sky-500 via-blue-600 to-violet-600 text-white shadow-md shadow-sky-500/25 hover:brightness-110 disabled:opacity-45 disabled:hover:brightness-100 transition-all focus-visible:outline-2 focus-visible:outline-sky-300"
                >
                  <SendHorizontal className="h-4 w-4" />
                </button>
              </div>
            </form>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Bottom-Right Floating Launcher Button */}
      <motion.button
        type="button"
        whileHover={{ scale: 1.04 }}
        whileTap={{ scale: 0.96 }}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={isOpen ? 'Close AI StudyMate Assistant' : 'Open AI StudyMate Assistant'}
        aria-expanded={isOpen}
        className="fixed bottom-5 right-5 z-50 h-14 px-4 sm:px-5 rounded-2xl bg-gradient-to-r from-[#0C1438] via-[#1B256B] to-[#4C229B] text-white border border-sky-400/40 shadow-[0_18px_42px_-10px_rgba(37,99,235,0.55)] hover:shadow-[0_22px_48px_-10px_rgba(56,189,248,0.65)] inline-flex items-center gap-2.5 transition-shadow duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 via-blue-500 to-violet-500 text-white shrink-0">
          {isOpen ? <X className="h-4 w-4" /> : <MessageCircle className="h-4 w-4" />}
        </span>
        <span className="font-display text-sm font-semibold tracking-tight whitespace-nowrap hidden sm:inline">
          {isOpen ? 'Close Chat' : 'Ask StudyMate'}
        </span>
      </motion.button>
    </>
  );
}
