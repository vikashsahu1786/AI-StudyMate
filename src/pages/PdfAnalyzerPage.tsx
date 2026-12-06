import React, { useCallback, useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  CheckCircle2,
  FileText,
  HelpCircle,
  Layers,
  Loader2,
  MessageSquareText,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiRequest, apiUploadWithProgress } from '../lib/api.ts';
import type { StudyDocument } from '../types/index.ts';

const MAX_PDF_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB

interface PdfAnalyzerPageProps {
  onStudyWithAssistant: (documentId: number) => void;
  onGenerateQuizFromDoc: (documentId: number, topic: string) => void;
  onGenerateFlashcardsFromDoc: (documentId: number, topic: string) => void;
}

type AnalysisTab = 'summary' | 'notes' | 'concepts' | 'definitions' | 'text';

export function PdfAnalyzerPage({
  onStudyWithAssistant,
  onGenerateQuizFromDoc,
  onGenerateFlashcardsFromDoc,
}: PdfAnalyzerPageProps) {
  const [documents, setDocuments] = useState<StudyDocument[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedDoc, setSelectedDoc] = useState<StudyDocument | null>(null);
  const [activeTab, setActiveTab] = useState<AnalysisTab>('summary');

  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStage, setUploadStage] = useState<'idle' | 'uploading' | 'analyzing'>('idle');
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadDocuments = useCallback(async () => {
    setLoadingList(true);
    setError(null);
    try {
      const res = await apiRequest<{ documents: StudyDocument[] }>('/api/documents');
      setDocuments(res.documents);
      if (res.documents.length > 0) {
        setSelectedId((prev) => prev ?? res.documents[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load PDF documents.');
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  useEffect(() => {
    if (!selectedId) {
      setSelectedDoc(null);
      return;
    }

    let cancelled = false;
    setLoadingDetail(true);
    apiRequest<{ document: StudyDocument }>(`/api/documents/${selectedId}`)
      .then((res) => {
        if (!cancelled) setSelectedDoc(res.document);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load document analysis.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const validateAndSelectFile = (chosen: File | null) => {
    setError(null);
    setSuccessMessage(null);
    if (!chosen) return;

    const lowerName = chosen.name.toLowerCase();
    const isPdfExt = lowerName.endsWith('.pdf');
    const isExplicitPdfMime =
      chosen.type === 'application/pdf' || chosen.type === 'application/x-pdf';
    const isExplicitNonPdfMime =
      Boolean(chosen.type) &&
      !isExplicitPdfMime &&
      chosen.type !== 'application/octet-stream' &&
      chosen.type !== 'binary/octet-stream';

    if ((!isPdfExt && !isExplicitPdfMime) || isExplicitNonPdfMime) {
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setError('Only PDF files (.pdf) are allowed. Please select a valid PDF document.');
      return;
    }

    if (chosen.size === 0) {
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setError('The selected PDF file is empty. Please choose a valid PDF.');
      return;
    }

    if (chosen.size > MAX_PDF_SIZE_BYTES) {
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setError('PDF exceeds the 20 MB size limit. Please upload a PDF up to 20 MB.');
      return;
    }

    setFile(chosen);
    setTitle((prev) => (prev.trim() ? prev : chosen.name.replace(/\.pdf$/i, '')));
  };

  const triggerFilePicker = () => {
    if (uploading) return;
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const startPdfUpload = async () => {
    if (uploading) return;

    if (!file) {
      setError('Please select a PDF file first.');
      triggerFilePicker();
      return;
    }

    setUploading(true);
    setUploadProgress(5);
    setUploadStage('uploading');
    setError(null);
    setSuccessMessage(null);

    try {
      const formData = new FormData();
      formData.append('file', file);
      if (title.trim()) formData.append('title', title.trim());
      if (subject.trim()) formData.append('subject', subject.trim());

      const res = await apiUploadWithProgress<{ document: StudyDocument; warning?: string }>(
        '/api/documents/upload',
        formData,
        (percent) => {
          setUploadProgress(percent);
          if (percent >= 100) {
            setUploadStage('analyzing');
          }
        }
      );

      setDocuments((prev) => [res.document, ...prev]);
      setSelectedId(res.document.id);
      setSelectedDoc(res.document);
      setActiveTab(res.document.summary ? 'summary' : 'text');
      if (res.warning) {
        setError(res.warning);
      } else {
        setSuccessMessage(
          `"${res.document.title}" uploaded and saved successfully. It is now ready for notes and PDF Chat.`
        );
      }
      setFile(null);
      setTitle('');
      setSubject('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF upload failed. Please try again.');
    } finally {
      setUploading(false);
      setUploadStage('idle');
      setUploadProgress(0);
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    await startPdfUpload();
  };

  const handleDelete = async (id: number) => {
    setError(null);
    try {
      await apiRequest(`/api/documents/${id}`, { method: 'DELETE' });
      setDocuments((prev) => {
        const remaining = prev.filter((d) => d.id !== id);
        if (selectedId === id) {
          setSelectedId(remaining[0]?.id ?? null);
        }
        return remaining;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete document.');
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Smart PDF Analyzer
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Upload lecture slides, research papers, or syllabus chapters to extract text, summaries,
          key concepts, exam notes, and definitions.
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

      {successMessage && (
        <div
          role="status"
          className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-sm text-emerald-800 dark:text-emerald-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{successMessage}</span>
          </div>
          {selectedDoc && (
            <button
              type="button"
              onClick={() => onStudyWithAssistant(selectedDoc.id)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 underline whitespace-nowrap shrink-0"
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              <span>Chat with this PDF</span>
            </button>
          )}
        </div>
      )}

      {/* Upload Form */}
      <form
        noValidate
        onSubmit={handleUpload}
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf"
          className="hidden"
          onChange={(e) => validateAndSelectFile(e.target.files?.[0] ?? null)}
        />
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6">
            <div
              role="button"
              tabIndex={0}
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                validateAndSelectFile(e.dataTransfer.files?.[0] ?? null);
              }}
              onClick={triggerFilePicker}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  triggerFilePicker();
                }
              }}
              className={`cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                dragActive
                  ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/10'
                  : 'border-slate-300 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-600'
              }`}
            >
              <Upload className="h-7 w-7 mx-auto text-indigo-600 dark:text-indigo-400" />
              {file ? (
                <div className="mt-3">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {file.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                    {formatBytes(file.size)} · Ready to upload
                  </p>
                </div>
              ) : (
                <div className="mt-3">
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    Drop a PDF file here, or click to browse
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Only PDF files (.pdf) up to 20 MB
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-6 space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="pdf-title"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                >
                  Document Title
                </label>
                <input
                  id="pdf-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Operating Systems Unit 3"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label
                  htmlFor="pdf-subject"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                >
                  Subject
                </label>
                <input
                  id="pdf-subject"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g., Computer Science"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            {uploading && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                  <span>
                    {uploadStage === 'analyzing'
                      ? 'Extracting text & generating AI notes...'
                      : 'Uploading PDF...'}
                  </span>
                  <span className="font-mono tabular-nums">{uploadProgress}%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 rounded-full transition-all duration-200"
                    style={{ width: `${Math.max(5, uploadProgress)}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={uploading}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-sm font-semibold text-white transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                {uploading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>
                      {uploadStage === 'analyzing'
                        ? 'Analyzing & Saving PDF...'
                        : `Uploading (${uploadProgress}%)...`}
                    </span>
                  </>
                ) : (
                  <>
                    <FileText className="h-4 w-4" />
                    <span>{file ? 'Upload & Analyze PDF' : 'Select & Upload PDF'}</span>
                  </>
                )}
              </button>
              {file && !uploading && (
                <button
                  type="button"
                  onClick={triggerFilePicker}
                  className="px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:border-indigo-400 transition-colors"
                >
                  Change File
                </button>
              )}
            </div>
          </div>
        </div>
      </form>

      {/* Library + Detailed Analysis Split (only rendered when loading or documents exist) */}
      {(loadingList || documents.length > 0) && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <aside className="lg:col-span-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
            <div className="flex items-center justify-between px-1 pb-3 border-b border-slate-100 dark:border-slate-800">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Your Documents
              </h2>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {documents.length}
              </span>
            </div>

            {loadingList ? (
              <div className="py-6 space-y-2.5">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-14 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
                ))}
              </div>
            ) : (
              <ul className="mt-2 space-y-1.5 max-h-[540px] overflow-y-auto">
                {documents.map((doc) => {
                  const active = doc.id === selectedId;
                  return (
                    <li
                      key={doc.id}
                      className={`group flex items-start justify-between gap-2 rounded-lg p-3 transition-colors ${
                        active
                          ? 'bg-indigo-50 dark:bg-indigo-500/15'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedId(doc.id)}
                        className="flex-1 min-w-0 text-left"
                      >
                        <p
                          className={`text-sm font-medium truncate ${
                            active
                              ? 'text-indigo-700 dark:text-indigo-300'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {doc.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {doc.subject} · {doc.pageCount} {doc.pageCount === 1 ? 'page' : 'pages'} ·{' '}
                          {formatBytes(doc.fileSize)}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(doc.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-md opacity-70 group-hover:opacity-100"
                        aria-label={`Delete ${doc.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>

          <section className="lg:col-span-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
            {loadingDetail ? (
            <div className="py-16 flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 gap-3">
              <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
              <p className="text-sm">Loading document analysis...</p>
            </div>
          ) : !selectedDoc ? (
            <div className="py-16 text-center max-w-md mx-auto">
              <FileText className="h-8 w-8 mx-auto text-slate-300 dark:text-slate-700" />
              <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white">
                Select or upload a PDF document
              </h3>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                Once analyzed, your AI summary, key concepts, exam-oriented notes, definitions, and
                extracted text will appear here.
              </p>
            </div>
          ) : (
            <div>
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                <div className="min-w-0">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedDoc.subject} · {selectedDoc.fileName} · {selectedDoc.pageCount}{' '}
                    {selectedDoc.pageCount === 1 ? 'page' : 'pages'}
                  </p>
                  <h2 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white">
                    {selectedDoc.title}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onStudyWithAssistant(selectedDoc.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-400 transition-colors whitespace-nowrap"
                  >
                    <MessageSquareText className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>Ask AI</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onGenerateQuizFromDoc(selectedDoc.id, selectedDoc.title)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-400 transition-colors whitespace-nowrap"
                  >
                    <HelpCircle className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Quiz</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onGenerateFlashcardsFromDoc(selectedDoc.id, selectedDoc.title)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-400 transition-colors whitespace-nowrap"
                  >
                    <Layers className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
                    <span>Flashcards</span>
                  </button>
                </div>
              </div>

              {/* Segmented Tabs */}
              <div className="mt-4 flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg overflow-x-auto">
                {(
                  [
                    { id: 'summary', label: 'AI Summary' },
                    { id: 'notes', label: 'Exam Notes' },
                    { id: 'concepts', label: 'Key Concepts' },
                    { id: 'definitions', label: 'Topics & Definitions' },
                    { id: 'text', label: 'Extracted Text' },
                  ] as Array<{ id: AnalysisTab; label: string }>
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      activeTab === tab.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="mt-6">
                {activeTab === 'summary' && (
                  <div className="space-y-4 text-sm leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-line">
                    {selectedDoc.summary ||
                      'No AI summary was generated for this PDF yet. Switch to Extracted Text or open Ask AI to study its contents.'}
                  </div>
                )}

                {activeTab === 'notes' && (
                  <div className="study-markdown text-sm text-slate-700 dark:text-slate-300">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {selectedDoc.examNotes || 'No exam notes generated.'}
                    </ReactMarkdown>
                  </div>
                )}

                {activeTab === 'concepts' &&
                  (selectedDoc.keyConcepts.length > 0 ? (
                    <ol className="space-y-3">
                      {selectedDoc.keyConcepts.map((concept, idx) => (
                        <li
                          key={`${idx}-${concept}`}
                          className="flex items-start gap-3 pb-3 border-b border-slate-100 dark:border-slate-800 last:border-0"
                        >
                          <span className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400 pt-0.5 tabular-nums">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="text-sm text-slate-800 dark:text-slate-200">{concept}</span>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      No key concepts extracted for this document yet.
                    </p>
                  ))}

                {activeTab === 'definitions' &&
                  (selectedDoc.topicsAndDefinitions.length > 0 ? (
                    <dl className="divide-y divide-slate-100 dark:divide-slate-800">
                      {selectedDoc.topicsAndDefinitions.map((item, idx) => (
                        <div key={`${idx}-${item.topic}`} className="py-3.5 first:pt-0">
                          <dt className="text-sm font-semibold text-slate-900 dark:text-white">
                            {item.topic}
                          </dt>
                          <dd className="mt-1 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                            {item.definition}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      No topic definitions extracted for this document yet.
                    </p>
                  ))}

                {activeTab === 'text' && (
                  <div className="max-h-[460px] overflow-y-auto rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 font-mono text-xs leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                    {selectedDoc.extractedText || 'Extracted text unavailable.'}
                  </div>
                )}
              </div>
            </div>
          )}
          </section>
        </div>
      )}
    </div>
  );
}
