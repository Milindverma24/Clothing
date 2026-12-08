import React, { useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ChevronLeft, ChevronRight, RefreshCw, Search } from 'lucide-react';
import {
  approveAdminReturn,
  rejectAdminReturn,
  searchAdminOrders,
  updateAdminOrderStatus,
  ADMIN_ORDERS_QUERY_KEY,
  type AdminOrder,
} from '../../../services/adminOrderApi';
import { formatInr, formatOrderDate, orderStatusLabel, returnStatusLabel, statusToneClasses } from '../../../utils/orderStatus';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { OrderDetailDrawer } from './OrderDetailDrawer';
import { StatusSelect } from './StatusSelect';

const PAGE_SIZE = 20;

const FILTER_TABS = [
  { id: 'all', label: 'All', statuses: [] as string[] },
  { id: 'new', label: 'New', statuses: ['PENDING', 'CONFIRMED'] },
  { id: 'processing', label: 'Processing', statuses: ['PROCESSING'] },
  { id: 'packing', label: 'Packing', statuses: ['PACKED'] },
  { id: 'shipped', label: 'Shipped', statuses: ['SHIPPED', 'OUT_FOR_DELIVERY'] },
  { id: 'delivered', label: 'Delivered', statuses: ['DELIVERED'] },
  { id: 'approval', label: 'Return pending approval', statuses: ['RETURN_PENDING_APPROVAL', 'RETURN_REQUESTED'] },
  { id: 'returned', label: 'Returned', statuses: ['RETURN_APPROVED', 'RETURNED', 'REFUNDED'] },
  { id: 'cancelled', label: 'Cancelled', statuses: ['CANCELLED'] },
] as const;

type TabId = (typeof FILTER_TABS)[number]['id'];

type PendingAction =
  | { kind: 'approve'; order: AdminOrder }
  | { kind: 'reject'; order: AdminOrder }
  | { kind: 'cancel'; order: AdminOrder };

const useDebounced = (value: string, delay = 300) => {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
};

const approvalOutcome = (order: AdminOrder) => {
  const stage = order.returnRequests.find((r) => ['PENDING_APPROVAL', 'REQUESTED'].includes(r.status))?.previousOrderStatus;
  return stage === 'PROCESSING' || stage === 'PACKED'
    ? 'It has not shipped yet, so the order will be cancelled.'
    : 'The order will move to Return approved and a pickup will be arranged.';
};

export const AdminOrdersView: React.FC = () => {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TabId>('all');
  const [searchInput, setSearchInput] = useState('');
  // Page is tied to the filter it was chosen under, so a new search or tab starts at page 1.
  const [pageState, setPageState] = useState({ filterKey: '', page: 0 });
  const [selected, setSelected] = useState<AdminOrder | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const q = useDebounced(searchInput);
  const activeTab = FILTER_TABS.find((t) => t.id === tab) || FILTER_TABS[0];

  const filterKey = `${tab}|${q}`;
  const page = pageState.filterKey === filterKey ? pageState.page : 0;
  const setPage = (update: (p: number) => number) => setPageState({ filterKey, page: update(page) });
  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 4500);
    return () => clearTimeout(t);
  }, [feedback]);

  const ordersQuery = useQuery({
    queryKey: [...ADMIN_ORDERS_QUERY_KEY, 'search', { q, tab, page }],
    queryFn: () => searchAdminOrders({ q, statuses: [...activeTab.statuses], page, size: PAGE_SIZE }),
    placeholderData: keepPreviousData,
    refetchInterval: 15000,
    refetchOnWindowFocus: true,
  });

  const data = ordersQuery.data;
  const counts = data?.statusCounts || {};
  const tabCount = (statuses: readonly string[]) =>
    statuses.length === 0
      ? Object.values(counts).reduce((a, b) => a + b, 0)
      : statuses.reduce((sum, s) => sum + (counts[s] || 0), 0);
  const approvalCount = tabCount(FILTER_TABS.find((t) => t.id === 'approval')!.statuses);

  // Keep the drawer in sync with the latest server data.
  const liveSelected = useMemo(
    () => (selected ? data?.orders.find((o) => o.id === selected.id) || selected : null),
    [selected, data]
  );

  const onMutated = (order: AdminOrder, text: string) => {
    queryClient.invalidateQueries({ queryKey: ADMIN_ORDERS_QUERY_KEY });
    setSelected((cur) => (cur && cur.id === order.id ? order : cur));
    setFeedback({ tone: 'success', text });
  };

  const statusMutation = useMutation({
    mutationFn: ({ order, status }: { order: AdminOrder; status: string }) => updateAdminOrderStatus(order.id, status),
    onMutate: ({ order }) => setBusyOrderId(order.id),
    onSuccess: (order) => onMutated(order, `${order.orderNumber} moved to ${orderStatusLabel(order.status)}.`),
    onError: (err: Error) => setFeedback({ tone: 'error', text: err.message }),
    onSettled: () => setBusyOrderId(null),
  });

  const decisionMutation = useMutation({
    mutationFn: ({ kind, order, note }: { kind: 'approve' | 'reject'; order: AdminOrder; note: string }) =>
      kind === 'approve' ? approveAdminReturn(order.id, note) : rejectAdminReturn(order.id, note),
    onMutate: ({ order }) => {
      setBusyOrderId(order.id);
      setDialogError(null);
    },
    onSuccess: (order, { kind }) => {
      setPendingAction(null);
      onMutated(
        order,
        kind === 'approve'
          ? `Return for ${order.orderNumber} approved. Order is now ${orderStatusLabel(order.status)}.`
          : `Return for ${order.orderNumber} rejected. Order restored to ${orderStatusLabel(order.status)}.`
      );
    },
    onError: (err: Error) => setDialogError(err.message),
    onSettled: () => setBusyOrderId(null),
  });

  const requestStatusChange = (order: AdminOrder, status: string) => {
    if (status === 'CANCELLED') {
      setDialogError(null);
      setPendingAction({ kind: 'cancel', order });
      return;
    }
    statusMutation.mutate({ order, status });
  };

  const confirmPending = (note: string) => {
    if (!pendingAction) return;
    if (pendingAction.kind === 'cancel') {
      statusMutation.mutate(
        { order: pendingAction.order, status: 'CANCELLED' },
        { onSettled: () => setPendingAction(null) }
      );
      return;
    }
    decisionMutation.mutate({ kind: pendingAction.kind, order: pendingAction.order, note });
  };

  const rangeStart = data && data.totalElements > 0 ? data.page * data.size + 1 : 0;
  const rangeEnd = data ? Math.min((data.page + 1) * data.size, data.totalElements) : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#e5e5e5]">
        <div>
          <span className="text-xs uppercase font-bold tracking-widest text-[#8a8a8a] block">Order fulfillment</span>
          <h1 className="text-2xl sm:text-3xl font-extrabold uppercase tracking-tight text-black">
            Orders{data ? ` (${tabCount([])})` : ''}
          </h1>
          <p className="text-[11px] text-[#8a8a8a] mt-1" aria-live="polite">
            {ordersQuery.isFetching ? 'Syncing with database…' : ordersQuery.dataUpdatedAt ? `Live · updated ${new Date(ordersQuery.dataUpdatedAt).toLocaleTimeString()}` : ''}
          </p>
        </div>
        <button
          onClick={() => ordersQuery.refetch()}
          disabled={ordersQuery.isFetching}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-black hover:bg-black hover:text-white text-xs font-semibold text-black transition-all self-start sm:self-auto disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${ordersQuery.isFetching ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {feedback && (
        <div
          role={feedback.tone === 'error' ? 'alert' : 'status'}
          className={`rounded-xl px-4 py-3 text-xs font-medium border ${
            feedback.tone === 'error'
              ? 'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Approval queue */}
      {approvalCount > 0 && tab !== 'approval' && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4">
          <div>
            <p className="text-sm font-bold text-amber-950">
              {approvalCount} {approvalCount === 1 ? 'return needs' : 'returns need'} your approval
            </p>
            <p className="text-xs text-amber-900/80">Orders over ₹5,000 wait here until approved or rejected. Fulfillment is paused meanwhile.</p>
          </div>
          <button
            onClick={() => setTab('approval')}
            className="px-4 py-2 rounded-full bg-black text-white text-xs font-bold hover:bg-[#222] transition self-start sm:self-auto"
          >
            Review queue
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white border border-[#e5e5e5] rounded-2xl p-4 shadow-sm space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-[#8a8a8a] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <label htmlFor="admin-order-search" className="sr-only">
            Search orders
          </label>
          <input
            id="admin-order-search"
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by order ID, customer name, email or tracking number"
            className="w-full pl-9 pr-4 py-2.5 bg-[#f8f8f8] border border-[#e5e5e5] rounded-full text-xs text-black focus:outline-none focus:border-black transition-colors"
          />
        </div>
        <div role="tablist" aria-label="Filter orders by status" className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
          {FILTER_TABS.map((t) => {
            const active = t.id === tab;
            const count = tabCount(t.statuses);
            const urgent = t.id === 'approval' && count > 0;
            return (
              <button
                key={t.id}
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.id)}
                className={`whitespace-nowrap inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all border ${
                  active
                    ? urgent
                      ? 'bg-amber-600 border-amber-600 text-white'
                      : 'bg-black border-black text-white'
                    : urgent
                    ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                    : 'bg-white border-[#e5e5e5] text-[#5e5e5e] hover:border-black hover:text-black'
                }`}
              >
                {t.label}
                <span
                  className={`min-w-5 px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                    active ? 'bg-white/20 text-white' : urgent ? 'bg-amber-600 text-white' : 'bg-[#f4f4f4] text-black'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-[#e5e5e5] rounded-2xl overflow-hidden shadow-sm">
        {ordersQuery.isError && !data ? (
          <div className="p-10 text-center space-y-3">
            <AlertCircle className="w-6 h-6 text-[#b91c1c] mx-auto" aria-hidden="true" />
            <p className="text-sm font-semibold text-black">Couldn't load orders</p>
            <p className="text-xs text-[#8a8a8a]">{(ordersQuery.error as Error)?.message}</p>
            <button
              onClick={() => ordersQuery.refetch()}
              className="px-4 py-2 rounded-full bg-black text-white text-xs font-bold hover:bg-[#222] transition"
            >
              Try again
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-xs">
              <thead className="bg-[#f4f4f4] text-[#5e5e5e] font-semibold uppercase text-[10px] tracking-wider">
                <tr>
                  <th scope="col" className="py-3 px-4">Order</th>
                  <th scope="col" className="py-3 px-4">Customer</th>
                  <th scope="col" className="py-3 px-4">Items</th>
                  <th scope="col" className="py-3 px-4 text-right">Total</th>
                  <th scope="col" className="py-3 px-4">Status</th>
                  <th scope="col" className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eeeeee]">
                {ordersQuery.isLoading &&
                  Array.from({ length: 6 }).map((_, i) => (
                    <tr key={`skeleton-${i}`} aria-hidden="true">
                      {Array.from({ length: 6 }).map((__, j) => (
                        <td key={j} className="py-4 px-4">
                          <div className="h-3 rounded bg-[#f0f0f0] animate-pulse" style={{ width: `${50 + ((i + j) % 4) * 12}%` }} />
                        </td>
                      ))}
                    </tr>
                  ))}

                {data?.orders.map((order) => {
                  const busy = busyOrderId === order.id;
                  const latestReturn = order.returnRequests[0];
                  return (
                    <tr
                      key={order.id}
                      className={`transition-colors ${
                        order.returnAwaitingApproval ? 'bg-amber-50/50 hover:bg-amber-50' : 'hover:bg-[#fcfcfc]'
                      } ${busy ? 'opacity-60' : ''}`}
                    >
                      <td className="py-3.5 px-4 align-top">
                        <button
                          onClick={() => setSelected(order)}
                          className="font-mono font-bold text-black hover:underline underline-offset-2 text-left"
                        >
                          {order.orderNumber}
                        </button>
                        <p className="text-[11px] text-[#8a8a8a] tabular-nums">{formatOrderDate(order.createdAt, true)}</p>
                        {order.orderSource === 'AI_CHATBOT' && (
                          <span className="mt-1 inline-block text-[9px] font-bold uppercase tracking-wider text-[#5e5e5e] bg-[#f0f0f0] rounded-full px-1.5 py-0.5">
                            AI concierge
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 align-top max-w-[220px]">
                        <p className="font-semibold text-black truncate">{order.customerName}</p>
                        <p className="text-[11px] text-[#8a8a8a] truncate">{order.customerEmail}</p>
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <div className="flex items-center gap-1.5">
                          {order.items.slice(0, 3).map((it) => (
                            <img
                              key={it.id}
                              src={it.imageUrl || (it.productId ? `/images/${it.productId}.jpg` : '/shirt.png')}
                              alt={it.productName}
                              loading="lazy"
                              className="w-7 h-9 object-cover rounded bg-[#f4f4f4] border border-[#e5e5e5]"
                              onError={(e) => {
                                if (!e.currentTarget.src.endsWith('/shirt.png')) e.currentTarget.src = '/shirt.png';
                              }}
                            />
                          ))}
                          <span className="text-[11px] text-[#8a8a8a] ml-1 tabular-nums">
                            {order.items.reduce((n, it) => n + (it.quantity || 0), 0)} pcs
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 align-top text-right font-bold text-black tabular-nums">{formatInr(order.total)}</td>
                      <td className="py-3.5 px-4 align-top">
                        <span className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-semibold ${statusToneClasses(order.status)}`}>
                          {orderStatusLabel(order.status)}
                        </span>
                        {latestReturn && (
                          <p className="text-[10px] text-[#8a8a8a] mt-1">
                            <span className="font-mono">{latestReturn.reference}</span> · {returnStatusLabel(latestReturn.status)}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <div className="flex items-center justify-end gap-1.5">
                          {order.returnAwaitingApproval ? (
                            <>
                              <button
                                onClick={() => {
                                  setDialogError(null);
                                  setPendingAction({ kind: 'approve', order });
                                }}
                                disabled={busy}
                                className="px-3 py-1.5 rounded-full bg-black text-white text-[11px] font-bold hover:bg-[#222] transition disabled:opacity-50"
                              >
                                Approve
                              </button>
                              <button
                                onClick={() => {
                                  setDialogError(null);
                                  setPendingAction({ kind: 'reject', order });
                                }}
                                disabled={busy}
                                className="px-3 py-1.5 rounded-full border border-[#b91c1c] text-[#b91c1c] bg-white text-[11px] font-bold hover:bg-[#fef2f2] transition disabled:opacity-50"
                              >
                                Reject
                              </button>
                            </>
                          ) : (
                            <StatusSelect order={order} disabled={busy} onChange={(status) => requestStatusChange(order, status)} />
                          )}
                          <button
                            onClick={() => setSelected(order)}
                            className="px-3 py-1.5 rounded-full border border-[#e5e5e5] text-[11px] font-semibold text-black hover:border-black transition"
                          >
                            View
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {data && data.orders.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-14 text-center space-y-2">
                      <p className="text-sm font-semibold text-black">No orders found</p>
                      <p className="text-xs text-[#8a8a8a]">
                        {q || tab !== 'all' ? 'Try a different search or status filter.' : 'Orders placed on the storefront or via the AI concierge appear here.'}
                      </p>
                      {(q || tab !== 'all') && (
                        <button
                          onClick={() => {
                            setSearchInput('');
                            setTab('all');
                          }}
                          className="mt-2 px-4 py-1.5 rounded-full border border-black text-xs font-semibold hover:bg-black hover:text-white transition"
                        >
                          Clear filters
                        </button>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {data && data.totalElements > 0 && (
          <div className="flex items-center justify-between gap-4 px-4 py-3 border-t border-[#e5e5e5] bg-[#fafafa] text-xs">
            <span className="text-[#5e5e5e] tabular-nums">
              {rangeStart}–{rangeEnd} of {data.totalElements}
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(p - 1, 0))}
                disabled={page === 0}
                aria-label="Previous page"
                className="p-1.5 rounded-full border border-[#e5e5e5] bg-white disabled:opacity-30 hover:bg-black hover:text-white transition"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="tabular-nums text-[#5e5e5e]">
                Page {data.page + 1} of {Math.max(data.totalPages, 1)}
              </span>
              <button
                onClick={() => setPage((p) => p + 1)}
                disabled={data.page + 1 >= data.totalPages}
                aria-label="Next page"
                className="p-1.5 rounded-full border border-[#e5e5e5] bg-white disabled:opacity-30 hover:bg-black hover:text-white transition"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {liveSelected && (
        <OrderDetailDrawer
          order={liveSelected}
          busy={busyOrderId === liveSelected.id}
          onClose={() => setSelected(null)}
          onApprove={(order) => {
            setDialogError(null);
            setPendingAction({ kind: 'approve', order });
          }}
          onReject={(order) => {
            setDialogError(null);
            setPendingAction({ kind: 'reject', order });
          }}
          onStatusChange={requestStatusChange}
        />
      )}

      <ConfirmDialog
        open={pendingAction?.kind === 'approve'}
        title={`Approve return for ${pendingAction?.order.orderNumber ?? ''}?`}
        description={
          pendingAction && (
            <>
              A refund of <strong>{formatInr(pendingAction.order.total)}</strong> will be issued and the items restocked.{' '}
              {approvalOutcome(pendingAction.order)} The customer is notified and this can't be undone.
            </>
          )
        }
        confirmLabel="Approve return"
        noteLabel="Note (optional)"
        notePlaceholder="Visible in the order's return history"
        busy={decisionMutation.isPending}
        error={dialogError}
        onConfirm={confirmPending}
        onCancel={() => setPendingAction(null)}
      />
      <ConfirmDialog
        open={pendingAction?.kind === 'reject'}
        title={`Reject return for ${pendingAction?.order.orderNumber ?? ''}?`}
        description="The order goes back to the fulfillment status it had before the request, and the customer sees your note."
        confirmLabel="Reject return"
        confirmVariant="danger"
        noteLabel="Reason for the customer (optional)"
        notePlaceholder="e.g. Item shows signs of wear"
        busy={decisionMutation.isPending}
        error={dialogError}
        onConfirm={confirmPending}
        onCancel={() => setPendingAction(null)}
      />
      <ConfirmDialog
        open={pendingAction?.kind === 'cancel'}
        title={`Cancel order ${pendingAction?.order.orderNumber ?? ''}?`}
        description={
          pendingAction && (
            <>
              The order ({formatInr(pendingAction.order.total)}) is cancelled and its items are restocked. The customer is notified. This can't be undone.
            </>
          )
        }
        confirmLabel="Cancel order"
        confirmVariant="danger"
        busy={statusMutation.isPending}
        error={null}
        onConfirm={confirmPending}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
};
