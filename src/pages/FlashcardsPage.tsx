import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Layers,
  Loader2,
  Plus,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import type { Flashcard, StudyDocument } from '../types/index.ts';

interface FlashcardsPageProps {
  prefill?: { documentId?: number | null; topic?: string } | null;
  onConsumePrefill?: () => void;
}

export function FlashcardsPage({ prefill, onConsumePrefill }: FlashcardsPageProps) {
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [documents, setDocuments] = useState<StudyDocument[]>([]);

  const [topic, setTopic] = useState('');
  const [count, setCount] = useState(8);
  const [documentId, setDocumentId] = useState<number | null>(null);

  const [selectedDeck, setSelectedDeck] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'all' | 'revision' | 'learned'>('all');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const [showManualForm, setShowManualForm] = useState(false);
  const [manualDeck, setManualDeck] = useState('');
  const [manualFront, setManualFront] = useState('');
  const [manualBack, setManualBack] = useState('');

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (prefill) {
      if (prefill.topic) setTopic(prefill.topic);
      if (prefill.documentId !== undefined) setDocumentId(prefill.documentId ?? null);
      onConsumePrefill?.();
    }
  }, [prefill, onConsumePrefill]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cardsRes, docsRes] = await Promise.all([
        apiRequest<{ flashcards: Flashcard[] }>('/api/flashcards'),
        apiRequest<{ documents: StudyDocument[] }>('/api/documents'),
      ]);
      setCards(cardsRes.flashcards);
      setDocuments(docsRes.documents);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load flashcards.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const decks = useMemo(() => {
    const names = Array.from(new Set(cards.map((c) => c.deckTitle)));
    return names;
  }, [cards]);

  const filteredCards = useMemo(() => {
    return cards.filter((c) => {
      if (selectedDeck !== 'ALL' && c.deckTitle !== selectedDeck) return false;
      if (statusFilter === 'learned' && c.status !== 'learned') return false;
      if (statusFilter === 'revision' && c.status === 'learned') return false;
      return true;
    });
  }, [cards, selectedDeck, statusFilter]);

  useEffect(() => {
    setCurrentIndex(0);
    setFlipped(false);
  }, [selectedDeck, statusFilter]);

  const activeCard = filteredCards[currentIndex] ?? null;

  const goNext = useCallback(() => {
    if (filteredCards.length === 0) return;
    setFlipped(false);
    setCurrentIndex((prev) => (prev + 1) % filteredCards.length);
  }, [filteredCards.length]);

  const goPrev = useCallback(() => {
    if (filteredCards.length === 0) return;
    setFlipped(false);
    setCurrentIndex((prev) => (prev - 1 + filteredCards.length) % filteredCards.length);
  }, [filteredCards.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'ArrowRight') goNext();
      if (e.code === 'ArrowLeft') goPrev();
      if (e.code === 'Space' && activeCard) {
        e.preventDefault();
        setFlipped((f) => !f);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goNext, goPrev, activeCard]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) {
      setError('Please enter a subject or topic to generate flashcards.');
      return;
    }

    setGenerating(true);
    setError(null);
    try {
      const res = await apiRequest<{ deckTitle: string; flashcards: Flashcard[] }>(
        '/api/flashcards/generate',
        {
          method: 'POST',
          body: {
            topic: topic.trim(),
            count,
            documentId,
          },
        }
      );

      setCards((prev) => [...res.flashcards, ...prev]);
      setSelectedDeck(res.deckTitle);
      setStatusFilter('all');
      setCurrentIndex(0);
      setFlipped(false);
      setTopic('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate flashcards.');
    } finally {
      setGenerating(false);
    }
  };

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualDeck.trim() || !manualFront.trim() || !manualBack.trim()) {
      setError('Please complete Deck Name, Question, and Answer.');
      return;
    }

    setError(null);
    try {
      const res = await apiRequest<{ flashcard: Flashcard }>('/api/flashcards', {
        method: 'POST',
        body: {
          deckTitle: manualDeck.trim(),
          topic: manualDeck.trim(),
          front: manualFront.trim(),
          back: manualBack.trim(),
        },
      });

      setCards((prev) => [res.flashcard, ...prev]);
      setSelectedDeck(res.flashcard.deckTitle);
      setManualFront('');
      setManualBack('');
      setShowManualForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add flashcard.');
    }
  };

  const handleMarkStatus = async (status: 'learned' | 'revision') => {
    if (!activeCard) return;
    setUpdatingId(activeCard.id);
    setError(null);
    try {
      const res = await apiRequest<{ flashcard: Flashcard }>(`/api/flashcards/${activeCard.id}`, {
        method: 'PATCH',
        body: { status },
      });
      setCards((prev) => prev.map((c) => (c.id === res.flashcard.id ? res.flashcard : c)));
      if (filteredCards.length > 1) {
        setFlipped(false);
        setCurrentIndex((prev) => Math.min(prev + 1, filteredCards.length - 1));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update flashcard.');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDeleteCard = async (id: number) => {
    setError(null);
    try {
      await apiRequest(`/api/flashcards/${id}`, { method: 'DELETE' });
      setCards((prev) => prev.filter((c) => c.id !== id));
      setCurrentIndex((prev) => Math.max(0, prev - 1));
      setFlipped(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete flashcard.');
    }
  };

  const learnedCount = cards.filter((c) => c.status === 'learned').length;
  const revisionCount = cards.filter((c) => c.status === 'revision').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Smart Flashcards
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Active-recall study decks generated from topics or PDFs. Click a card or press Space to
            flip.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowManualForm((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-400 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>{showManualForm ? 'Close Custom Card' : 'Add Custom Card'}</span>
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

      {/* AI Flashcard Generator */}
      <form
        onSubmit={handleGenerate}
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6"
      >
        <div className="grid sm:grid-cols-2 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-5">
            <label
              htmlFor="fc-topic"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
            >
              Topic for Flashcard Deck
            </label>
            <input
              id="fc-topic"
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g., Operating System Deadlocks & Scheduling"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="lg:col-span-3">
            <label
              htmlFor="fc-doc"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
            >
              Source PDF (Optional)
            </label>
            <select
              id="fc-doc"
              value={documentId ?? ''}
              onChange={(e) => {
                const val = e.target.value ? Number(e.target.value) : null;
                setDocumentId(val);
                if (val && !topic.trim()) {
                  const found = documents.find((d) => d.id === val);
                  if (found) setTopic(found.title);
                }
              }}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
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
            <label
              htmlFor="fc-count"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
            >
              Cards
            </label>
            <select
              id="fc-count"
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white"
            >
              {[6, 8, 10, 12, 15].map((n) => (
                <option key={n} value={n}>
                  {n} cards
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
                  <span>Building...</span>
                </>
              ) : (
                <>
                  <Layers className="h-4 w-4" />
                  <span>Generate Deck</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      {showManualForm && (
        <form
          onSubmit={handleCreateManual}
          className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
        >
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Create Custom Flashcard
          </h2>
          <div className="grid sm:grid-cols-3 gap-4">
            <input
              type="text"
              value={manualDeck}
              onChange={(e) => setManualDeck(e.target.value)}
              placeholder="Deck Title"
              className="px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={manualFront}
              onChange={(e) => setManualFront(e.target.value)}
              placeholder="Front (Question / Prompt)"
              className="px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={manualBack}
              onChange={(e) => setManualBack(e.target.value)}
              placeholder="Back (Concise Answer)"
              className="px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white"
            >
              Save Flashcard
            </button>
          </div>
        </form>
      )}

      {/* Deck Filters + Interactive Study Stage */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-4">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Mastery Summary
            </p>
            <p className="mt-1 font-mono text-sm text-slate-900 dark:text-white tabular-nums">
              {learnedCount} learned · {revisionCount} needs revision · {cards.length} total
            </p>
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'revision', label: 'To Review' },
                { id: 'learned', label: 'Learned' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="border-t border-slate-100 dark:border-slate-800 pt-3">
            <p className="px-2 pb-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
              Decks
            </p>
            {loading ? (
              <div className="space-y-2">
                {[1, 2].map((i) => (
                  <div key={i} className="h-10 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
                ))}
              </div>
            ) : (
              <ul className="space-y-1 max-h-[380px] overflow-y-auto">
                <li>
                  <button
                    type="button"
                    onClick={() => setSelectedDeck('ALL')}
                    className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center justify-between ${
                      selectedDeck === 'ALL'
                        ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <span>All Flashcards</span>
                    <span className="font-mono text-xs tabular-nums">{cards.length}</span>
                  </button>
                </li>
                {decks.map((deck) => {
                  const deckCount = cards.filter((c) => c.deckTitle === deck).length;
                  const active = selectedDeck === deck;
                  return (
                    <li key={deck}>
                      <button
                        type="button"
                        onClick={() => setSelectedDeck(deck)}
                        className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center justify-between gap-2 ${
                          active
                            ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <span className="truncate">{deck}</span>
                        <span className="font-mono text-xs tabular-nums shrink-0">{deckCount}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>

        {/* 3D Flip Card Stage */}
        <section className="lg:col-span-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between min-h-[440px]">
          {!activeCard ? (
            <div className="my-auto py-16 text-center max-w-md mx-auto">
              <Layers className="h-8 w-8 mx-auto text-slate-300 dark:text-slate-700" />
              <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white">
                No flashcards in this view
              </h3>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                Generate a new deck above or switch your deck filter to start reviewing.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="min-w-0">
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {activeCard.deckTitle} · Status:{' '}
                    <span className="font-semibold capitalize text-slate-800 dark:text-slate-200">
                      {activeCard.status === 'revision' ? 'Needs Revision' : activeCard.status}
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                    {currentIndex + 1} / {filteredCards.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteCard(activeCard.id)}
                    className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded"
                    aria-label="Delete flashcard"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Flip Container */}
              <div className="my-6 flashcard-scene">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setFlipped((f) => !f)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setFlipped((f) => !f);
                    }
                  }}
                  aria-label={flipped ? 'Show question side' : 'Reveal answer side'}
                  className={`flashcard-inner relative w-full min-h-[250px] cursor-pointer select-none ${
                    flipped ? 'is-flipped' : ''
                  }`}
                >
                  {/* Front Face */}
                  <div className="flashcard-face absolute inset-0 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-8 flex flex-col justify-between">
                    <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                      Question
                    </span>
                    <p className="font-display text-lg sm:text-xl font-semibold text-slate-900 dark:text-white leading-relaxed text-center my-4">
                      {activeCard.front}
                    </p>
                    <span className="text-xs text-slate-500 dark:text-slate-400 text-center">
                      Click card or press Space to reveal answer
                    </span>
                  </div>

                  {/* Back Face */}
                  <div className="flashcard-face flashcard-back absolute inset-0 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 p-8 flex flex-col justify-between">
                    <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                      Answer
                    </span>
                    <p className="text-base sm:text-lg text-slate-900 dark:text-slate-100 leading-relaxed text-center my-4">
                      {activeCard.back}
                    </p>
                    <span className="text-xs text-slate-500 dark:text-slate-400 text-center">
                      Mark whether you mastered this concept below
                    </span>
                  </div>
                </div>
              </div>

              {/* Navigation & Mastery Controls */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={goPrev}
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>Previous</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFlipped((f) => !f)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    <span>Flip</span>
                  </button>
                  <button
                    type="button"
                    onClick={goNext}
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={updatingId === activeCard.id}
                    onClick={() => handleMarkStatus('revision')}
                    className="px-3.5 py-2 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/70 transition-colors whitespace-nowrap"
                  >
                    Needs Revision
                  </button>
                  <button
                    type="button"
                    disabled={updatingId === activeCard.id}
                    onClick={() => handleMarkStatus('learned')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Mark Learned</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
