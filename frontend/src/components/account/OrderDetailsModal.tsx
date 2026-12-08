import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { PenLine, RotateCcw, Truck, XCircle } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { StatusPill } from './AccountUI';
import { accountKeys, useOrderDetail } from '../../hooks/useAccountData';
import { cancelOrder, type ReturnCandidate } from '../../services/orderApi';
import { useShop } from '../../context/ShopContext';
import { formatInr, formatOrderDate } from '../../utils/orderStatus';
import type { Order, OrderItem } from '../../types';
import type { ReviewTarget } from './ReviewModal';
import { imageFallback, orderImage } from './accountHelpers';

const STEPS = [
  { key: 'CONFIRMED', label: 'Confirmed' },
  { key: 'PROCESSING', label: 'Processing' },
  { key: 'PACKED', label: 'Packed' },
  { key: 'SHIPPED', label: 'Shipped' },
  { key: 'OUT_FOR_DELIVERY', label: 'Out for delivery' },
  { key: 'DELIVERED', label: 'Delivered' },
];

/** Index of the furthest completed delivery step; return states imply the order was delivered. */
function stepIndex(status: string): number {
  const s = status.toUpperCase();
  if (s === 'PENDING') return 0;
  const i = STEPS.findIndex((step) => step.key === s);
  if (i >= 0) return i;
  if (s.startsWith('RETURN') || s === 'RETURNED' || s === 'REFUNDED') return STEPS.length - 1;
  return 0;
}

/** Placeholder references the server issues before a return is approved are not useful to show. */
const realRef = (value?: string | null) => (value && !value.toUpperCase().includes('PENDING') ? value : null);

export const OrderDetailsModal: React.FC<{
  order: Order | null;
  returnCandidate?: ReturnCandidate;
  pendingReviewIds: number[];
  onClose: () => void;
  onReturn: (order: Order, needsApproval: boolean) => void;
  onReview: (target: ReviewTarget) => void;
}> = ({ order, returnCandidate, pendingReviewIds, onClose, onReturn, onReview }) => {
  const queryClient = useQueryClient();
  const { products, showToast } = useShop();
  const ref = order ? order.orderNumber || String(order.id) : null;
  const detail = useOrderDetail(ref);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const cancel = useMutation({
    mutationFn: (reason: string) => cancelOrder(ref as string, reason || 'Changed my mind'),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: accountKeys.all });
      showToast(res?.message || 'Your order has been cancelled');
      setConfirmCancel(false);
    },
  });

  if (!order) return null;

  const status = (detail.data?.status || order.status || '').toUpperCase();
  const cancelled = status === 'CANCELLED';
  const current = stepIndex(status);
  const actions = detail.data?.actionDetails || [];
  const cancelAction = actions.find((a) => a.type === 'CANCEL_ORDER');
  const tracking = detail.data?.tracking;
  const carrier = tracking?.carrier || order.carrier;
  const trackingNumber = tracking?.trackingNumber || order.trackingNumber;
  const eta = tracking?.estimatedDeliveryDate || order.estimatedDelivery;
  const returnStatus = order.returnStatus || returnCandidate?.returnStatus || null;
  const canReturn = Boolean(returnCandidate?.returnEligible) && !returnStatus;
  const address = order.shippingAddress;

  const productLink = (item: OrderItem) => {
    const match = products.find((p) => String(p.externalProductId ?? p.id) === String(item.productId));
    return `/products/${match?.slug || item.productId}`;
  };

  return (
    <>
      <Modal
        open
        size="lg"
        title={`Order ${order.orderNumber || `#${order.id}`}`}
        description={`Placed ${formatOrderDate(order.createdAt, true)}`}
        onClose={onClose}
        busy={confirmCancel}
      >
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill status={status} />
            {returnStatus && <StatusPill status={returnStatus} kind="return" />}
            {detail.isFetching && <span className="text-xs text-[var(--brand-muted)]">Refreshing...</span>}
          </div>

          {/* Delivery progress */}
          {cancelled ? (
            <div className="flex items-start gap-3 p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-900">
              <XCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-semibold">This order was cancelled</p>
                {detail.data?.cancellation?.refundAmount != null && (
                  <p className="mt-0.5">
                    Refund of {formatInr(detail.data.cancellation.refundAmount)}
                    {detail.data.cancellation.refundStatus ? ` · ${detail.data.cancellation.refundStatus.toLowerCase()}` : ''}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <ol className="grid grid-cols-6 gap-1" aria-label="Delivery progress">
              {STEPS.map((step, i) => {
                const done = i <= current;
                return (
                  <li key={step.key} className="flex flex-col items-center text-center gap-1.5" aria-current={i === current ? 'step' : undefined}>
                    <span
                      className={`w-full h-1.5 rounded-full ${done ? 'bg-black' : 'bg-[var(--brand-border)]'}`}
                      aria-hidden="true"
                    />
                    <span className={`text-[10px] sm:text-[11px] leading-tight ${done ? 'font-semibold text-black' : 'text-[var(--brand-muted)]'}`}>
                      {step.label}
                      <span className="sr-only">{done ? ' (done)' : ' (upcoming)'}</span>
                    </span>
                  </li>
                );
              })}
            </ol>
          )}

          {(trackingNumber || eta) && !cancelled && (
            <div className="flex items-start gap-3 p-4 rounded-xl bg-[var(--brand-canvas-soft)] text-sm">
              <Truck className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-0.5">
                {trackingNumber && (
                  <p>
                    <span className="text-[var(--brand-body)]">{carrier ? `${carrier} · ` : ''}Tracking </span>
                    <span className="font-mono font-semibold">{trackingNumber}</span>
                  </p>
                )}
                {eta && status !== 'DELIVERED' && <p className="text-[var(--brand-body)]">Expected by {formatOrderDate(eta)}</p>}
              </div>
            </div>
          )}

          {/* Return progress */}
          {returnStatus && (
            <div className="p-4 rounded-xl border border-[var(--brand-border)] text-sm space-y-1">
              <p className="font-semibold text-black">Return</p>
              <p className="text-[var(--brand-body)]">
                {['AWAITING_APPROVAL', 'PENDING_APPROVAL', 'REQUESTED'].includes(returnStatus.toUpperCase())
                  ? 'Our team is reviewing your request. Returns on orders over ₹5,000 are approved manually; we will notify you of the decision.'
                  : returnStatus.toUpperCase() === 'REJECTED'
                    ? 'This return was declined. Check your notifications for the reason, or contact support.'
                    : 'Your return is approved. Your refund is processed once the pickup is complete.'}
              </p>
              {order.returnReason && <p className="text-[var(--brand-body)]">Reason: {order.returnReason}</p>}
              {order.refundAmount != null && order.refundAmount > 0 && (
                <p className="text-[var(--brand-body)]">Refund amount: {formatInr(order.refundAmount)}</p>
              )}
              {realRef(order.returnTrackingNumber) && (
                <p className="text-[var(--brand-body)]">
                  Pickup reference <span className="font-mono">{order.returnTrackingNumber}</span>
                </p>
              )}
              {order.pickupDate && <p className="text-[var(--brand-body)]">Pickup on {formatOrderDate(order.pickupDate)}</p>}
            </div>
          )}

          {/* Items */}
          <section aria-labelledby="order-items-heading">
            <h3 id="order-items-heading" className="text-sm font-semibold text-black mb-3">
              {order.items.length} item{order.items.length === 1 ? '' : 's'}
            </h3>
            <ul className="divide-y divide-[var(--brand-border)] border-y border-[var(--brand-border)]">
              {order.items.map((item) => {
                const reviewable = pendingReviewIds.includes(Number(item.productId));
                return (
                  <li key={String(item.id)} className="flex gap-3 py-3">
                    <Link to={productLink(item)} className="shrink-0" onClick={onClose}>
                      <img
                        src={orderImage(item)}
                        alt={item.productName}
                        onError={imageFallback}
                        className="w-16 h-20 rounded-lg object-cover bg-[var(--brand-canvas-soft)]"
                      />
                    </Link>
                    <div className="flex-1 min-w-0">
                      <Link
                        to={productLink(item)}
                        onClick={onClose}
                        className="text-sm font-medium text-black line-clamp-2 hover:underline underline-offset-2"
                      >
                        {item.productName}
                      </Link>
                      <p className="mt-0.5 text-xs text-[var(--brand-body)]">
                        {[item.size && `Size ${item.size}`, item.color, `Qty ${item.quantity}`].filter(Boolean).join(' · ')}
                      </p>
                      {reviewable && (
                        <button
                          type="button"
                          onClick={() =>
                            onReview({ productId: Number(item.productId), name: item.productName, image: orderImage(item) })
                          }
                          className="mt-1.5 inline-flex items-center gap-1.5 min-h-9 text-xs font-semibold text-black underline underline-offset-2"
                        >
                          <PenLine className="w-3.5 h-3.5" aria-hidden="true" /> Write a review
                        </button>
                      )}
                    </div>
                    <p className="text-sm font-semibold tabular-nums text-black">
                      {formatInr(item.finalPrice ?? item.unitPrice * item.quantity)}
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>

          <div className="grid gap-6 sm:grid-cols-2">
            <section aria-labelledby="order-address-heading" className="text-sm">
              <h3 id="order-address-heading" className="font-semibold text-black mb-1.5">
                Delivery address
              </h3>
              <p className="text-[var(--brand-body)] leading-relaxed">
                {order.customerName}
                <br />
                {address?.address}
                <br />
                {[address?.city, address?.state, address?.postalCode].filter(Boolean).join(', ')}
                {order.customerPhone && (
                  <>
                    <br />
                    {order.customerPhone}
                  </>
                )}
              </p>
              {order.paymentMethod && (
                <p className="mt-2 text-[var(--brand-body)]">Paid with {order.paymentMethod.replace(/_/g, ' ').toLowerCase()}</p>
              )}
            </section>
            <section aria-labelledby="order-total-heading" className="text-sm">
              <h3 id="order-total-heading" className="font-semibold text-black mb-1.5">
                Summary
              </h3>
              <dl className="space-y-1 tabular-nums">
                <div className="flex justify-between">
                  <dt className="text-[var(--brand-body)]">Subtotal</dt>
                  <dd>{formatInr(order.subtotal)}</dd>
                </div>
                {order.discount > 0 && (
                  <div className="flex justify-between">
                    <dt className="text-[var(--brand-body)]">Discount{order.couponCode ? ` (${order.couponCode})` : ''}</dt>
                    <dd>-{formatInr(order.discount)}</dd>
                  </div>
                )}
                <div className="flex justify-between">
                  <dt className="text-[var(--brand-body)]">Shipping</dt>
                  <dd>{order.shipping > 0 ? formatInr(order.shipping) : 'Free'}</dd>
                </div>
                <div className="flex justify-between pt-1.5 border-t border-[var(--brand-border)] font-semibold text-black">
                  <dt>Total</dt>
                  <dd>{formatInr(order.total)}</dd>
                </div>
              </dl>
            </section>
          </div>

          {detail.isError && (
            <p className="text-xs text-[var(--brand-muted)]">
              Live tracking is unavailable right now. The details above are from your order record.
            </p>
          )}

          {(cancelAction?.enabled || canReturn || (returnCandidate && !returnCandidate.returnEligible && !returnStatus && status === 'DELIVERED')) && (
            <div className="flex flex-wrap items-center justify-end gap-2 pt-4 border-t border-[var(--brand-border)]">
              {returnCandidate && !returnCandidate.returnEligible && !returnStatus && returnCandidate.ineligibleReason && (
                <p className="mr-auto text-xs text-[var(--brand-muted)]">{returnCandidate.ineligibleReason}</p>
              )}
              {cancelAction?.enabled && (
                <Button variant="secondary" size="sm" onClick={() => setConfirmCancel(true)}>
                  <XCircle className="w-4 h-4 mr-1.5" aria-hidden="true" /> Cancel order
                </Button>
              )}
              {canReturn && (
                <Button size="sm" onClick={() => onReturn(order, Boolean(returnCandidate?.requiresAdminApproval))}>
                  <RotateCcw className="w-4 h-4 mr-1.5" aria-hidden="true" /> Return order
                </Button>
              )}
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmCancel}
        title="Cancel this order?"
        description={`Order ${order.orderNumber || `#${order.id}`} for ${formatInr(order.total)} will be cancelled and any payment refunded to the original method. This cannot be undone.`}
        confirmLabel="Cancel order"
        confirmVariant="danger"
        noteLabel="Reason (optional)"
        notePlaceholder="For example, ordered the wrong size"
        busy={cancel.isPending}
        error={cancel.isError ? (cancel.error as Error).message : null}
        onConfirm={(note) => cancel.mutate(note.trim())}
        onCancel={() => {
          setConfirmCancel(false);
          cancel.reset();
        }}
      />
    </>
  );
};
