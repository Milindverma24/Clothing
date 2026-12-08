import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  MessageSquareReply,
  RefreshCw,
  RotateCcw,
  Search,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import { Button } from '../../ui/Button';
import {
  getUnansweredQuestionsApi,
  reviewUnansweredQuestionApi,
  type UnansweredQuestionItem,
  type UnansweredStatus,
} from '../../../services/aiConversationApi';

interface UnansweredQuestionsViewProps {
  onNavigateToKnowledgeBase?: () => void;
  onViewConversation?: (conversationId: number) => void;
  /** Called after a question changes state, so the sidebar count can refresh. */
  onChanged?: () => void;
}

const TABS: { id: UnansweredStatus | 'ALL'; label: string }[] = [
  { id: 'OPEN', label: 'Open' },
  { id: 'RESOLVED', label: 'Resolved' },
  { id: 'DISMISSED', label: 'Dismissed' },
  { id: 'ALL', label: 'All' },
];

const reasonLabel = (reason: string) => {
  if (reason.includes('HUMAN_HANDOFF')) return 'Customer asked for a person';
  if (reason.includes('RAG_RETRIEVAL_FAILED')) return 'Knowledge base was unreachable';
  if (reason.includes('KNOWLEDGE') || reason.includes('EMPTY') || reason.includes('SIMILARITY')) {
    return 'Not covered by the knowledge base';
  }
  return reason;
};

const statusChip: Record<UnansweredStatus, string> = {
  OPEN: 'bg-amber-50 text-amber-800 border-amber-200',
  RESOLVED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  DISMISSED: 'bg-[#f4f4f4] text-[#5e5e5e] border-[#e5e5e5]',
};

const formatTimestamp = (iso?: string | null) => {
  if (!iso) return '';
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

export const UnansweredQuestionsView: React.FC<UnansweredQuestionsViewProps> = ({
  onNavigateToKnowledgeBase,
  onViewConversation,
  onChanged,
}) => {
  const [status, setStatus] = useState<UnansweredStatus | 'ALL'>('OPEN');
  const [questions, setQuestions] = useState<UnansweredQuestionItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchFilter, setSearchFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [totalElements, setTotalElements] = useState(0);
  const [noteFor, setNoteFor] = useState<{ id: number; next: UnansweredStatus } | null>(null);
  const [note, setNote] = useState('');
  const [savingId, setSavingId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchUnanswered = useCallback(
    async (page = 0) => {
      setIsLoading(true);
      setError(null);
      try {
        const data = await getUnansweredQuestionsApi(page, 20, status);
        setQuestions(data.content || []);
        setTotalPages(Math.max(1, data.totalPages || 1));
        setTotalElements(data.totalElements || 0);
        setCurrentPage(page);
      } catch {
        setError('Could not load questions. Check that the backend is running, then try again.');
      } finally {
        setIsLoading(false);
      }
    },
    [status]
  );

  useEffect(() => {
    fetchUnanswered(0);
  }, [fetchUnanswered]);

  const review = async (q: UnansweredQuestionItem, next: UnansweredStatus, withNote?: string) => {
    setSavingId(q.id);
    setActionError(null);
    try {
      await reviewUnansweredQuestionApi(q.id, next, withNote);
      setNoteFor(null);
      setNote('');
      await fetchUnanswered(currentPage);
      onChanged?.();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Could not update this question.');
    } finally {
      setSavingId(null);
    }
  };

  const filtered = questions.filter((q) => {
    if (!searchFilter) return true;
    const lower = searchFilter.toLowerCase();
    return (
      q.userQuestion.toLowerCase().includes(lower) ||
      q.userName.toLowerCase().includes(lower) ||
      (q.userEmail?.toLowerCase().includes(lower) ?? false)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[#e5e5e5] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="block text-xs font-bold uppercase tracking-widest text-[#8a8a8a]">AI concierge</span>
          <h1 className="mt-1 text-2xl font-extrabold uppercase tracking-tight text-black sm:text-3xl">Unanswered questions</h1>
          <p className="mt-1 max-w-2xl text-xs font-medium text-[#5e5e5e]">
            Questions the assistant could not answer from the knowledge base, and chats where a customer asked for a
            person. Reply in the conversation, or add a document that covers it, then mark the question resolved.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => fetchUnanswered(currentPage)} disabled={isLoading} className="flex items-center gap-1.5">
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
          {onNavigateToKnowledgeBase && (
            <Button variant="primary" size="sm" onClick={onNavigateToKnowledgeBase} className="flex items-center gap-1.5">
              <UploadCloud className="h-3.5 w-3.5" />
              <span>Knowledge base</span>
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div role="tablist" aria-label="Question status" className="flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              type="button"
              aria-selected={status === t.id}
              onClick={() => setStatus(t.id)}
              className={`h-9 rounded-full px-4 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-1 ${
                status === t.id ? 'bg-black text-white' : 'bg-[#f4f4f4] text-[#5e5e5e] hover:text-black'
              }`}
            >
              {t.label}
              {status === t.id && !isLoading && <span className="ml-1.5 tabular-nums opacity-70">{totalElements}</span>}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5e5e5e]" aria-hidden="true" />
          <label htmlFor="unanswered-search" className="sr-only">Search questions on this page</label>
          <input
            id="unanswered-search"
            type="search"
            placeholder="Search question, name or email"
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            className="h-10 w-full rounded-full border border-[#e5e5e5] bg-white pl-10 pr-4 text-sm text-black placeholder:text-[#8e8e8e] focus:border-black focus:outline-none"
          />
        </div>
      </div>

      {actionError && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {actionError}
        </p>
      )}

      {error ? (
        <div className="rounded-2xl border border-[#e5e5e5] bg-white p-10 text-center">
          <AlertTriangle className="mx-auto mb-3 h-6 w-6 text-black" aria-hidden="true" />
          <p className="text-sm text-[#5e5e5e]">{error}</p>
          <Button variant="secondary" size="sm" className="mt-4" onClick={() => fetchUnanswered(currentPage)}>
            Try again
          </Button>
        </div>
      ) : isLoading && questions.length === 0 ? (
        <div className="space-y-3" aria-busy="true" aria-label="Loading questions">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-36 animate-pulse rounded-2xl bg-[#f4f4f4]" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#e5e5e5] bg-white p-10 text-center">
          <CheckCircle2 className="mx-auto mb-3 h-6 w-6 text-emerald-600" aria-hidden="true" />
          <p className="text-sm font-semibold text-black">
            {searchFilter ? 'No questions match your search.' : status === 'OPEN' ? 'Nothing waiting for a reply.' : 'No questions here yet.'}
          </p>
          {status === 'OPEN' && !searchFilter && (
            <p className="mt-1 text-xs text-[#5e5e5e]">New questions appear here as soon as the assistant can't answer one.</p>
          )}
        </div>
      ) : (
        <ul className="space-y-3">
          {filtered.map((q) => {
            const editing = noteFor?.id === q.id;
            const busy = savingId === q.id;
            return (
              <li key={q.id} className="space-y-4 rounded-2xl border border-[#e5e5e5] bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-black">
                      {q.userName}
                      {q.userEmail && <span className="ml-2 font-normal text-[#5e5e5e]">{q.userEmail}</span>}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[#5e5e5e]">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      <span>{formatTimestamp(q.timestamp)}</span>
                      <span aria-hidden="true">·</span>
                      <span>Conversation #{q.conversationId}</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-[#e5e5e5] px-3 py-1 text-[11px] font-medium text-[#5e5e5e]">
                      {reasonLabel(q.reason)}
                    </span>
                    <span className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${statusChip[q.status]}`}>
                      {q.status === 'OPEN' ? 'Open' : q.status === 'RESOLVED' ? 'Resolved' : 'Dismissed'}
                    </span>
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div className="rounded-xl bg-[#f9f9f9] p-4">
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#8a8a8a]">Customer asked</span>
                    <p className="mt-1 text-sm font-medium leading-snug text-black">{q.userQuestion}</p>
                  </div>
                  <div className="rounded-xl bg-[#f9f9f9] p-4">
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#8a8a8a]">Assistant replied</span>
                    <p className="mt-1 line-clamp-3 text-sm leading-relaxed text-[#5e5e5e]">{q.aiResponse}</p>
                  </div>
                </div>

                {q.status !== 'OPEN' && (q.resolvedBy || q.resolutionNote) && (
                  <p className="text-xs text-[#5e5e5e]">
                    {q.status === 'RESOLVED' ? 'Resolved' : 'Dismissed'}
                    {q.resolvedBy ? ` by ${q.resolvedBy}` : ''}
                    {q.resolvedAt ? `, ${formatTimestamp(q.resolvedAt)}` : ''}
                    {q.resolutionNote ? ` — ${q.resolutionNote}` : ''}
                  </p>
                )}

                {editing && (
                  <div className="space-y-2">
                    <label htmlFor={`note-${q.id}`} className="block text-xs font-semibold text-black">
                      {noteFor?.next === 'RESOLVED' ? 'How was it resolved? (optional)' : 'Why dismiss it? (optional)'}
                    </label>
                    <textarea
                      id={`note-${q.id}`}
                      rows={2}
                      maxLength={1000}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder={noteFor?.next === 'RESOLVED' ? 'e.g. Added a gift card section to the FAQ document' : 'e.g. Test message'}
                      className="w-full rounded-lg border border-[#e5e5e5] px-3 py-2 text-sm text-black focus:border-black focus:outline-none"
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2">
                  {onViewConversation && (
                    <Button variant="secondary" size="sm" onClick={() => onViewConversation(q.conversationId)} className="flex items-center gap-1.5">
                      <MessageSquareReply className="h-3.5 w-3.5" />
                      <span>Reply in conversation</span>
                    </Button>
                  )}
                  {q.status === 'OPEN' && !editing && (
                    <>
                      <Button variant="secondary" size="sm" disabled={busy} onClick={() => { setNoteFor({ id: q.id, next: 'DISMISSED' }); setNote(''); }} className="flex items-center gap-1.5">
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Dismiss</span>
                      </Button>
                      <Button variant="primary" size="sm" disabled={busy} onClick={() => { setNoteFor({ id: q.id, next: 'RESOLVED' }); setNote(''); }} className="flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Mark resolved</span>
                      </Button>
                    </>
                  )}
                  {editing && noteFor && (
                    <>
                      <Button variant="secondary" size="sm" disabled={busy} onClick={() => setNoteFor(null)}>
                        Cancel
                      </Button>
                      <Button variant="primary" size="sm" disabled={busy} onClick={() => review(q, noteFor.next, note)}>
                        {busy ? 'Saving…' : noteFor.next === 'RESOLVED' ? 'Save as resolved' : 'Dismiss question'}
                      </Button>
                    </>
                  )}
                  {q.status !== 'OPEN' && (
                    <Button variant="secondary" size="sm" disabled={busy} onClick={() => review(q, 'OPEN')} className="flex items-center gap-1.5">
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>{busy ? 'Reopening…' : 'Reopen'}</span>
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {totalPages > 1 && !error && (
        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-[#5e5e5e]">
            Page {currentPage + 1} of {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" disabled={currentPage === 0 || isLoading} onClick={() => fetchUnanswered(currentPage - 1)} aria-label="Previous page">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="secondary" size="sm" disabled={currentPage >= totalPages - 1 || isLoading} onClick={() => fetchUnanswered(currentPage + 1)} aria-label="Next page">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
