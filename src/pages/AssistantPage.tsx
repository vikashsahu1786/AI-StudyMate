import React, { useCallback, useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  BookOpen,
  FileText,
  Loader2,
  MessageSquarePlus,
  Send,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import type { ChatMessage, ChatSessionSummary, StudyDocument } from '../types/index.ts';

interface AssistantPageProps {
  initialDocumentId?: number | null;
  onConsumeInitialDocument?: () => void;
}

const STARTER_PROMPTS = [
  'Explain dynamic programming step by step with a simple example',
  'Compare TCP vs UDP protocols in a clear exam revision table',
  'Derive and explain Bayes Theorem with a practical numerical problem',
  'Summarize the key concepts and likely exam questions from my linked PDF',
];

function createSessionId() {
  return `chat_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function AssistantPage({
  initialDocumentId,
  onConsumeInitialDocument,
}: AssistantPageProps) {
  const [sessions, setSessions] = useState<ChatSessionSummary[]>([]);
  const [documents, setDocuments] = useState<StudyDocument[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>(() => createSessionId());
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<number | null>(initialDocumentId ?? null);

  const [input, setInput] = useState('');
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadInitialData = useCallback(async () => {
    setLoadingSessions(true);
    try {
      const [sessRes, docRes] = await Promise.all([
        apiRequest<{ sessions: ChatSessionSummary[] }>('/api/chat/sessions'),
        apiRequest<{ documents: StudyDocument[] }>('/api/documents'),
      ]);
      setSessions(sessRes.sessions);
      setDocuments(docRes.documents);

      if (initialDocumentId) {
        setSelectedDocId(initialDocumentId);
        onConsumeInitialDocument?.();
      } else if (sessRes.sessions.length > 0) {
        const first = sessRes.sessions[0];
        setActiveSessionId(first.sessionId);
        if (first.documentId) setSelectedDocId(first.documentId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load chat workspace.');
    } finally {
      setLoadingSessions(false);
    }
  }, [initialDocumentId, onConsumeInitialDocument]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  useEffect(() => {
    const existsInSaved = sessions.some((s) => s.sessionId === activeSessionId);
    if (!existsInSaved) {
      setMessages([]);
      return;
    }

    let cancelled = false;
    setLoadingMessages(true);
    apiRequest<{ messages: ChatMessage[] }>(
      `/api/chat/sessions/${encodeURIComponent(activeSessionId)}`
    )
      .then((res) => {
        if (!cancelled) setMessages(res.messages);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load conversation history.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingMessages(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeSessionId, sessions]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleNewChat = () => {
    setActiveSessionId(createSessionId());
    setMessages([]);
    setError(null);
  };

  const handleDeleteSession = async (sessionId: string) => {
    setError(null);
    try {
      await apiRequest(`/api/chat/sessions/${encodeURIComponent(sessionId)}`, {
        method: 'DELETE',
      });
      setSessions((prev) => {
        const next = prev.filter((s) => s.sessionId !== sessionId);
        if (activeSessionId === sessionId) {
          if (next.length > 0) {
            setActiveSessionId(next[0].sessionId);
          } else {
            setActiveSessionId(createSessionId());
            setMessages([]);
          }
        }
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete session.');
    }
  };

  const sendMessage = async (textOverride?: string) => {
    const content = (textOverride ?? input).trim();
    if (!content || sending) return;

    setError(null);
    setSending(true);
    setInput('');

    const optimisticUser: ChatMessage = {
      id: -Date.now(),
      sessionId: activeSessionId,
      sessionTitle: content.slice(0, 52),
      documentId: selectedDocId,
      role: 'user',
      content,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const res = await apiRequest<{
        userMessage: ChatMessage;
        assistantMessage: ChatMessage;
      }>('/api/chat', {
        method: 'POST',
        body: {
          sessionId: activeSessionId,
          message: content,
          documentId: selectedDocId,
        },
      });

      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticUser.id),
        res.userMessage,
        res.assistantMessage,
      ]);

      const sessRes = await apiRequest<{ sessions: ChatSessionSummary[] }>('/api/chat/sessions');
      setSessions(sessRes.sessions);
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id));
      setInput(content);
      setError(err instanceof Error ? err.message : 'Failed to get AI response.');
    } finally {
      setSending(false);
    }
  };

  const linkedDoc = documents.find((d) => d.id === selectedDocId) ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            AI Learning Assistant
          </h1>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            Get step-by-step explanations, worked examples, and answers grounded in your uploaded PDFs.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5">
            <FileText className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <label htmlFor="chat-doc-select" className="sr-only">
              Link PDF Context
            </label>
            <select
              id="chat-doc-select"
              value={selectedDocId ?? ''}
              onChange={(e) => setSelectedDocId(e.target.value ? Number(e.target.value) : null)}
              className="bg-transparent text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none max-w-[200px]"
            >
              <option value="">General Academic Mode</option>
              {documents.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  PDF: {doc.title}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleNewChat}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
            <span>New Chat</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-5 items-stretch">
        {/* Session History Sidebar */}
        <aside className="lg:col-span-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 flex flex-col max-h-[680px]">
          <p className="px-2 pb-2 text-xs font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
            Chat History ({sessions.length})
          </p>

          {loadingSessions ? (
            <div className="py-4 space-y-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-12 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
              ))}
            </div>
          ) : sessions.length === 0 ? (
            <p className="py-8 px-2 text-xs text-center text-slate-500 dark:text-slate-400">
              Your saved study conversations will appear here.
            </p>
          ) : (
            <ul className="mt-2 space-y-1 overflow-y-auto flex-1">
              {sessions.map((s) => {
                const active = s.sessionId === activeSessionId;
                return (
                  <li
                    key={s.sessionId}
                    className={`group flex items-start justify-between gap-1 rounded-lg p-2.5 transition-colors ${
                      active
                        ? 'bg-indigo-50 dark:bg-indigo-500/15'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSessionId(s.sessionId);
                        if (s.documentId) setSelectedDocId(s.documentId);
                      }}
                      className="flex-1 min-w-0 text-left"
                    >
                      <p
                        className={`text-xs font-semibold truncate ${
                          active
                            ? 'text-indigo-700 dark:text-indigo-300'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {s.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        {s.messageCount} msgs · {new Date(s.lastMessageAt).toLocaleDateString()}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSession(s.sessionId)}
                      className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded opacity-70 group-hover:opacity-100"
                      aria-label="Delete conversation"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        {/* Main Chat Viewport */}
        <section className="lg:col-span-9 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col h-[680px]">
          {linkedDoc && (
            <div className="px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-indigo-50/60 dark:bg-indigo-950/30 flex items-center justify-between gap-3 text-xs">
              <span className="text-indigo-800 dark:text-indigo-300 font-medium truncate">
                Document context active: <strong>{linkedDoc.title}</strong> ({linkedDoc.subject})
              </span>
              <button
                type="button"
                onClick={() => setSelectedDocId(null)}
                className="text-indigo-700 dark:text-indigo-300 hover:underline shrink-0"
              >
                Clear link
              </button>
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {loadingMessages ? (
              <div className="py-16 flex justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
              </div>
            ) : messages.length === 0 ? (
              <div className="max-w-xl mx-auto py-10 text-center">
                <BookOpen className="h-8 w-8 mx-auto text-indigo-600 dark:text-indigo-400" />
                <h2 className="mt-3 font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Ask anything you are studying
                </h2>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                  Request intuitive explanations, derivations, code walkthroughs, or exam revision
                  answers{linkedDoc ? ` grounded in "${linkedDoc.title}"` : ''}.
                </p>

                <div className="mt-6 grid sm:grid-cols-2 gap-2.5 text-left">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendMessage(prompt)}
                      className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-600 text-xs text-slate-700 dark:text-slate-300 leading-relaxed transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-xl px-4 py-3 text-sm ${
                        isUser
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {isUser ? (
                        <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                      ) : (
                        <div className="study-markdown">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {sending && (
              <div className="flex justify-start">
                <div className="rounded-xl px-4 py-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center gap-2.5 text-sm text-slate-600 dark:text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                  <span>Preparing step-by-step explanation...</span>
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-end gap-3"
          >
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
              placeholder="Ask a question, paste a problem, or ask for examples... (Enter to send)"
              className="flex-1 resize-none rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-sm font-semibold text-white transition-colors disabled:opacity-50 shrink-0"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
