import React, { useState } from 'react';
import {
  returnOrder as apiReturnOrder,
  type ReturnCandidate,
  type ReturnOrderResponse,
} from '../../services/orderApi';
import {
  RETURN_REASONS,
  formatInr,
  formatOrderDate,
  orderStatusLabel,
  returnStatusLabel,
  statusToneClasses,
} from '../../utils/orderStatus';

interface CardUiState {
  open: boolean;
  reason: string | null;
  submitting: boolean;
  error: string | null;
  /** Reused across retries so a retried request can't create a second return. */
  idempotencyKey: string | null;
}

const IDLE: CardUiState = { open: false, reason: null, submitting: false, error: null, idempotencyKey: null };

interface ReturnOrderListProps {
  orders: ReturnCandidate[];
  onSubmitted: (orderNumber: string, result: ReturnOrderResponse) => void;
  onShowOrder: (orderRef: string) => void;
}

const fallbackImage = (productId?: number) => (productId ? `/images/${productId}.jpg` : '/shirt.png');

export const ReturnOrderList: React.FC<ReturnOrderListProps> = ({ orders, onSubmitted, onShowOrder }) => {
  const [ui, setUi] = useState<Record<string, CardUiState>>({});

  const stateFor = (orderNumber: string) => ui[orderNumber] || IDLE;
  const patch = (orderNumber: string, next: Partial<CardUiState>) =>
    setUi((prev) => ({ ...prev, [orderNumber]: { ...(prev[orderNumber] || IDLE), ...next } }));

  const submit = async (order: ReturnCandidate) => {
    const current = stateFor(order.orderNumber);
    if (current.submitting) return;
    const key =
      current.idempotencyKey ||
      `return-${order.orderNumber}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    patch(order.orderNumber, { submitting: true, error: null, idempotencyKey: key });
    try {
      const result = await apiReturnOrder(order.orderNumber, { reason: current.reason || '' }, key);
      patch(order.orderNumber, { submitting: false, open: false });
      onSubmitted(order.orderNumber, result);
    } catch (err: any) {
      patch(order.orderNumber, {
        submitting: false,
        error: err?.message || 'We could not submit your return. Please try again.',
      });
    }
  };

  return (
    <ul className="space-y-2.5" aria-label="Orders you can return">
      {orders.map((order) => {
        const state = stateFor(order.orderNumber);
        const items = order.items || [];
        const first = items[0];
        const extraCount = Math.max(items.length - 1, 0);
        const unitCount = items.reduce((sum, it) => sum + (it.quantity || 1), 0);
        const disabledLabel = order.returnStatus ? returnStatusLabel(order.returnStatus) : 'Not eligible';

        return (
          <li
            key={order.orderNumber}
            className="bg-white rounded-2xl border border-neutral-200 p-3 text-xs shadow-xs transition-colors hover:border-neutral-300"
          >
            {/* Header: order id, date, status */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-bold text-neutral-900 tabular-nums">{order.orderNumber}</p>
                <p className="text-[10px] text-neutral-500 tabular-nums">Placed {formatOrderDate(order.orderDate)}</p>
              </div>
              <span
                className={`shrink-0 inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-semibold ${statusToneClasses(order.status)}`}
              >
                {orderStatusLabel(order.status)}
              </span>
            </div>

            {/* Items + total */}
            <div className="mt-2.5 flex items-center gap-2.5">
              <div className="flex -space-x-2 shrink-0">
                {items.slice(0, 3).map((it, idx) => (
                  <img
                    key={`${it.productId ?? 'item'}-${idx}`}
                    src={it.imageUrl || fallbackImage(it.productId)}
                    alt={it.name || 'Ordered item'}
                    loading="lazy"
                    className="w-10 h-12 rounded-lg object-cover bg-neutral-100 border-2 border-white ring-1 ring-neutral-200"
                    onError={(e) => {
                      const img = e.currentTarget;
                      const next = fallbackImage(it.productId);
                      if (!img.src.endsWith(next)) img.src = next;
                      else if (!img.src.endsWith('/shirt.png')) img.src = '/shirt.png';
                    }}
                  />
                ))}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-neutral-800 truncate">{first?.name || 'Order items'}</p>
                <p className="text-[10px] text-neutral-500">
                  {extraCount > 0 ? `+${extraCount} more · ` : ''}
                  {unitCount} {unitCount === 1 ? 'item' : 'items'}
                </p>
              </div>
              <p className="font-bold text-neutral-900 text-sm tabular-nums">{formatInr(order.total)}</p>
            </div>

            {/* Action area */}
            {order.returnEligible ? (
              <div className="mt-3 pt-2.5 border-t border-neutral-100">
                {!state.open ? (
                  <>
                    <p className="text-[10px] text-neutral-500 mb-2">
                      {order.requiresAdminApproval
                        ? 'Over ₹5,000: our team reviews the request before approval.'
                        : 'Up to ₹5,000: approved instantly.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => patch(order.orderNumber, { open: true, error: null })}
                      aria-expanded={false}
                      className="w-full min-h-11 bg-black text-white rounded-full font-semibold text-xs hover:bg-neutral-800 active:scale-[0.98] transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2"
                    >
                      Request Return
                    </button>
                  </>
                ) : (
                  <div className="space-y-2.5" aria-live="polite">
                    <fieldset disabled={state.submitting}>
                      <legend className="text-[11px] font-semibold text-neutral-800 mb-1.5">
                        Reason <span className="font-normal text-neutral-500">(optional)</span>
                      </legend>
                      <div className="flex flex-wrap gap-1.5">
                        {RETURN_REASONS.map((reason) => {
                          const selected = state.reason === reason;
                          return (
                            <button
                              key={reason}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => patch(order.orderNumber, { reason: selected ? null : reason })}
                              className={`px-2.5 py-1.5 rounded-full border text-[11px] font-medium transition cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black ${
                                selected
                                  ? 'bg-black text-white border-black'
                                  : 'bg-white text-neutral-700 border-neutral-300 hover:border-black'
                              }`}
                            >
                              {reason}
                            </button>
                          );
                        })}
                      </div>
                    </fieldset>

                    <p className="text-[10px] text-neutral-600 bg-neutral-50 border border-neutral-200 rounded-xl px-2.5 py-2">
                      {order.requiresAdminApproval
                        ? `Return ${order.orderNumber} (${formatInr(order.total)})? Because it's over ₹5,000, it will be sent for approval.`
                        : `Return ${order.orderNumber} (${formatInr(order.total)})? It will be approved right away.`}
                    </p>

                    {state.error && (
                      <div role="alert" className="text-[11px] text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-2.5 py-2">
                        {state.error}
                      </div>
                    )}

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => submit(order)}
                        disabled={state.submitting}
                        aria-busy={state.submitting}
                        className="flex-1 min-h-11 inline-flex items-center justify-center gap-2 bg-black text-white rounded-full font-semibold text-xs hover:bg-neutral-800 active:scale-[0.98] transition cursor-pointer disabled:opacity-60 disabled:cursor-wait focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2"
                      >
                        {state.submitting && (
                          <span className="w-3 h-3 rounded-full border-2 border-white/40 border-t-white animate-spin" aria-hidden="true" />
                        )}
                        {state.submitting ? 'Submitting…' : state.error ? 'Retry' : 'Confirm Return'}
                      </button>
                      <button
                        type="button"
                        onClick={() => patch(order.orderNumber, { open: false, error: null })}
                        disabled={state.submitting}
                        className="min-h-11 px-4 rounded-full bg-neutral-100 text-neutral-800 font-semibold text-xs hover:bg-neutral-200 transition cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-3 pt-2.5 border-t border-neutral-100 space-y-2">
                {order.ineligibleReason && !order.returnStatus && (
                  <p className="text-[10px] text-neutral-500">{order.ineligibleReason}</p>
                )}
                {order.returnReference && (
                  <p className="text-[10px] text-neutral-500 tabular-nums">Reference: {order.returnReference}</p>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled
                    className={`flex-1 min-h-11 rounded-full border text-xs font-semibold cursor-not-allowed ${statusToneClasses(order.returnStatus)}`}
                  >
                    {disabledLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => onShowOrder(order.orderNumber)}
                    className="min-h-11 px-4 rounded-full bg-white border border-neutral-300 text-neutral-900 font-semibold text-xs hover:border-black transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black"
                  >
                    View
                  </button>
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
};
