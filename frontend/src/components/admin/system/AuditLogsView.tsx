import React, { useEffect, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ChevronLeft, ChevronRight, RefreshCw, Search } from 'lucide-react';
import { Button } from '../../ui/Button';
import { getAuditLogsApi, getSecurityEventsApi } from '../../../services/adminSystemApi';

type Tab = 'admin' | 'security';

const RESOURCE_LABEL: Record<string, string> = {
  PRODUCT: 'Products',
  ORDER: 'Orders',
  COUPON: 'Coupons',
  CUSTOMER: 'Customers',
  KNOWLEDGE_BASE: 'Knowledge base',
  AI_CONVERSATION: 'AI conversations',
  UNANSWERED_QUESTION: 'Unanswered questions',
  SYSTEM: 'System',
};

const SECURITY_ACTIONS = ['LOGIN_SUCCESS', 'GOOGLE_LOGIN_SUCCESS', 'REGISTER', 'PASSWORD_CHANGED', 'PASSWORD_RESET'];

/** PRODUCT_STATUS_CHANGED -> "Product status changed" */
const humanize = (code: string) => {
  const s = code.toLowerCase().replace(/_/g, ' ');
  return (s.charAt(0).toUpperCase() + s.slice(1)).replace(/\b(ai|sku|cod)\b/gi, (w) => w.toUpperCase());
};

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const ErrorState: React.FC<{ onRetry: () => void }> = ({ onRetry }) => (
  <div className="rounded-2xl border border-[#e5e5e5] bg-white p-10 text-center">
    <AlertTriangle className="mx-auto mb-3 h-6 w-6" aria-hidden="true" />
    <p className="text-sm text-[#5e5e5e]">Could not load the audit log. Check that the backend is running, then try again.</p>
    <Button variant="secondary" size="sm" className="mt-4" onClick={onRetry}>Try again</Button>
  </div>
);

const Pager: React.FC<{ page: number; totalPages: number; total: number; onPage: (p: number) => void; busy: boolean }> = ({ page, totalPages, total, onPage, busy }) => (
  <div className="flex items-center justify-between border-t border-[#f0f0f0] px-4 py-3 text-xs text-[#5e5e5e]">
    <span className="tabular-nums">{total.toLocaleString('en-IN')} {total === 1 ? 'entry' : 'entries'}</span>
    {totalPages > 1 && (
      <div className="flex items-center gap-2">
        <span className="tabular-nums">Page {page + 1} of {totalPages}</span>
        <Button variant="secondary" size="sm" disabled={page === 0 || busy} onClick={() => onPage(page - 1)} aria-label="Previous page">
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <Button variant="secondary" size="sm" disabled={page >= totalPages - 1 || busy} onClick={() => onPage(page + 1)} aria-label="Next page">
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    )}
  </div>
);

const selectClass =
  'h-10 rounded-full border border-[#e5e5e5] bg-white px-4 text-sm text-black focus:border-black focus:outline-none';

const AdminActions: React.FC = () => {
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [resource, setResource] = useState('');
  const [outcome, setOutcome] = useState('');
  const [days, setDays] = useState(30);
  const [page, setPage] = useState(0);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(0);
    }, 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const query = useQuery({
    queryKey: ['admin-audit', search, resource, outcome, days, page],
    queryFn: ({ signal }) => getAuditLogsApi({ search, resource, outcome, days, page }, signal),
    placeholderData: keepPreviousData,
  });
  const data = query.data;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5e5e5e]" aria-hidden="true" />
          <label htmlFor="audit-search" className="sr-only">Search the audit log</label>
          <input
            id="audit-search"
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by admin, action, order number or description"
            className="h-10 w-full rounded-full border border-[#e5e5e5] bg-white pl-10 pr-4 text-sm text-black placeholder:text-[#8e8e8e] focus:border-black focus:outline-none"
          />
        </div>
        <label className="sr-only" htmlFor="audit-area">Area</label>
        <select id="audit-area" value={resource} onChange={(e) => { setResource(e.target.value); setPage(0); }} className={selectClass}>
          <option value="">All areas</option>
          {(data?.resources ?? []).map((r) => (
            <option key={r} value={r}>{RESOURCE_LABEL[r] || humanize(r)}</option>
          ))}
        </select>
        <label className="sr-only" htmlFor="audit-outcome">Outcome</label>
        <select id="audit-outcome" value={outcome} onChange={(e) => { setOutcome(e.target.value); setPage(0); }} className={selectClass}>
          <option value="">Any outcome</option>
          <option value="SUCCESS">Succeeded</option>
          <option value="FAILED">Failed</option>
        </select>
        <label className="sr-only" htmlFor="audit-days">Period</label>
        <select id="audit-days" value={days} onChange={(e) => { setDays(Number(e.target.value)); setPage(0); }} className={selectClass}>
          <option value={1}>Today</option>
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
          <option value={0}>All time</option>
        </select>
      </div>

      {query.isError ? (
        <ErrorState onRetry={() => query.refetch()} />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#e5e5e5] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-[#fafafa] text-left text-xs text-[#5e5e5e]">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">When</th>
                  <th scope="col" className="px-4 py-3 font-medium">Admin</th>
                  <th scope="col" className="px-4 py-3 font-medium">Action</th>
                  <th scope="col" className="px-4 py-3 font-medium">Details</th>
                  <th scope="col" className="px-4 py-3 font-medium">Result</th>
                </tr>
              </thead>
              <tbody aria-busy={query.isFetching}>
                {!data ? (
                  Array.from({ length: 6 }).map((_, i) => (
                    <tr key={i} className="border-t border-[#f4f4f4]">
                      <td colSpan={5} className="px-4 py-3"><div className="h-4 animate-pulse rounded bg-[#f4f4f4]" /></td>
                    </tr>
                  ))
                ) : data.content.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-12 text-center text-sm text-[#5e5e5e]">
                      {search || resource || outcome ? 'No entries match these filters.' : 'No admin changes recorded in this period.'}
                    </td>
                  </tr>
                ) : (
                  data.content.map((l) => (
                    <tr key={l.id} className="border-t border-[#f4f4f4] align-top">
                      <td className="whitespace-nowrap px-4 py-3 tabular-nums text-[#5e5e5e]">{when(l.createdAt)}</td>
                      <td className="px-4 py-3">
                        <span className="block text-black">{l.actorName || 'Unknown'}</span>
                        <span className="block text-xs text-[#8a8a8a]">{l.actorEmail}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="block text-black">{humanize(l.action)}</span>
                        <span className="block text-xs text-[#8a8a8a]">
                          {RESOURCE_LABEL[l.resource] || humanize(l.resource)}
                          {l.resourceId ? ` · #${l.resourceId}` : ''}
                        </span>
                      </td>
                      <td className="max-w-[340px] px-4 py-3 text-[#3a3a3a]">
                        {l.summary || <span className="font-mono text-xs text-[#8a8a8a]">{l.httpMethod} {l.path}</span>}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                            l.outcome === 'SUCCESS'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-red-200 bg-red-50 text-red-800'
                          }`}
                        >
                          {l.outcome === 'SUCCESS' ? 'Succeeded' : `Failed${l.statusCode ? ` (${l.statusCode})` : ''}`}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {data && <Pager page={data.page} totalPages={data.totalPages} total={data.totalElements} onPage={setPage} busy={query.isFetching} />}
        </div>
      )}
    </div>
  );
};

const SecurityEvents: React.FC = () => {
  const [action, setAction] = useState('');
  const [page, setPage] = useState(0);
  const query = useQuery({
    queryKey: ['admin-security-events', action, page],
    queryFn: ({ signal }) => getSecurityEventsApi({ action, page }, signal),
    placeholderData: keepPreviousData,
  });
  const data = query.data;

  return (
    <div className="space-y-4">
      <div className="flex">
        <label className="sr-only" htmlFor="security-action">Event type</label>
        <select id="security-action" value={action} onChange={(e) => { setAction(e.target.value); setPage(0); }} className={selectClass}>
          <option value="">All events</option>
          {SECURITY_ACTIONS.map((a) => (
            <option key={a} value={a}>{humanize(a)}</option>
          ))}
        </select>
      </div>
      {query.isError ? (
        <ErrorState onRetry={() => query.refetch()} />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#e5e5e5] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-[#fafafa] text-left text-xs text-[#5e5e5e]">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">When</th>
                  <th scope="col" className="px-4 py-3 font-medium">Account</th>
                  <th scope="col" className="px-4 py-3 font-medium">Event</th>
                  <th scope="col" className="px-4 py-3 font-medium">IP address</th>
                </tr>
              </thead>
              <tbody>
                {!data ? (
                  Array.from({ length: 6 }).map((_, i) => (
                    <tr key={i} className="border-t border-[#f4f4f4]">
                      <td colSpan={4} className="px-4 py-3"><div className="h-4 animate-pulse rounded bg-[#f4f4f4]" /></td>
                    </tr>
                  ))
                ) : data.content.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-12 text-center text-sm text-[#5e5e5e]">No events recorded yet.</td>
                  </tr>
                ) : (
                  data.content.map((e) => (
                    <tr key={e.id} className="border-t border-[#f4f4f4]">
                      <td className="whitespace-nowrap px-4 py-3 tabular-nums text-[#5e5e5e]">{when(e.createdAt)}</td>
                      <td className="px-4 py-3">
                        <span className="block text-black">{e.userName || 'Deleted account'}</span>
                        <span className="block text-xs text-[#8a8a8a]">
                          {e.userEmail}
                          {e.userRole && e.userRole !== 'CUSTOMER' ? ` · ${e.userRole}` : ''}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-black">{humanize(e.action)}</td>
                      <td className="px-4 py-3 font-mono text-xs text-[#5e5e5e]">{e.ipAddress || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {data && <Pager page={data.page} totalPages={data.totalPages} total={data.totalElements} onPage={setPage} busy={query.isFetching} />}
        </div>
      )}
    </div>
  );
};

export const AuditLogsView: React.FC = () => {
  const [tab, setTab] = useState<Tab>('admin');
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[#e5e5e5] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="block text-xs font-bold uppercase tracking-widest text-[#8a8a8a]">System</span>
          <h1 className="mt-1 text-2xl font-extrabold uppercase tracking-tight text-black sm:text-3xl">Audit logs</h1>
          <p className="mt-1 max-w-2xl text-xs font-medium text-[#5e5e5e]">
            Every change made from this dashboard is recorded automatically, including attempts that failed. Entries cannot be edited or deleted.
          </p>
        </div>
        <div role="tablist" aria-label="Log type" className="flex gap-1">
          {([
            ['admin', 'Admin actions'],
            ['security', 'Sign-ins & security'],
          ] as [Tab, string][]).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`h-9 rounded-full px-4 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-1 ${
                tab === id ? 'bg-black text-white' : 'bg-[#f4f4f4] text-[#5e5e5e] hover:text-black'
              }`}
            >
              {label}
            </button>
          ))}
          <RefreshHint />
        </div>
      </div>
      {tab === 'admin' ? <AdminActions /> : <SecurityEvents />}
    </div>
  );
};

/** Lists refresh when filters change; this keeps a manual refresh close at hand. */
const RefreshHint: React.FC = () => {
  const [spin, setSpin] = useState(false);
  const queryClient = useQueryClient();
  return (
    <Button
      variant="secondary"
      size="sm"
      aria-label="Refresh"
      onClick={async () => {
        setSpin(true);
        await queryClient.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith('admin-') });
        setSpin(false);
      }}
    >
      <RefreshCw className={`h-3.5 w-3.5 ${spin ? 'animate-spin' : ''}`} />
    </Button>
  );
};
