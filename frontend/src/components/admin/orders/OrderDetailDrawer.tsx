import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import type { AdminOrder } from '../../../services/adminOrderApi';
import {
  formatInr,
  formatOrderDate,
  orderStatusLabel,
  returnStatusLabel,
  statusToneClasses,
} from '../../../utils/orderStatus';
import { StatusSelect } from './StatusSelect';

interface OrderDetailDrawerProps {
  order: AdminOrder;
  busy: boolean;
  onClose: () => void;
  onApprove: (order: AdminOrder) => void;
  onReject: (order: AdminOrder) => void;
  onStatusChange: (order: AdminOrder, status: string) => void;
}

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="space-y-2">
    <h3 className="text-[10px] uppercase font-bold tracking-widest text-[#8a8a8a]">{title}</h3>
    {children}
  </section>
);

const Row: React.FC<{ label: string; value?: React.ReactNode }> = ({ label, value }) => (
  <div className="flex justify-between gap-4 text-xs">
    <span className="text-[#8a8a8a] shrink-0">{label}</span>
    <span className="text-black text-right font-medium break-words tabular-nums">{value ?? '—'}</span>
  </div>
);

export const OrderDetailDrawer: React.FC<OrderDetailDrawerProps> = ({
  order,
  busy,
  onClose,
  onApprove,
  onReject,
  onStatusChange,
}) => {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const pendingReturn = order.returnRequests.find((r) => ['PENDING_APPROVAL', 'REQUESTED'].includes(r.status));

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const address = [order.shippingAddress, order.city, order.state, order.postalCode, order.country]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="fixed inset-0 z-[60] flex justify-end bg-black/40" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="h-full w-full max-w-lg bg-white shadow-2xl flex flex-col animate-in slide-in-from-right duration-200"
      >
        {/* Header */}
        <header className="flex items-start justify-between gap-4 p-5 border-b border-[#e5e5e5]">
          <div className="min-w-0 space-y-1.5">
            <span className="text-[10px] uppercase font-bold tracking-widest text-[#8a8a8a] block">Order details</span>
            <h2 id={titleId} className="text-xl font-extrabold tracking-tight text-black tabular-nums">
              {order.orderNumber}
            </h2>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${statusToneClasses(order.status)}`}>
                {orderStatusLabel(order.status)}
              </span>
              <span className="text-[11px] text-[#8a8a8a] tabular-nums">Placed {formatOrderDate(order.createdAt, true)}</span>
            </div>
          </div>
          <button
            ref={closeRef}
            onClick={onClose}
            aria-label="Close order details"
            className="w-9 h-9 rounded-full bg-[#f4f4f4] hover:bg-black hover:text-white flex items-center justify-center transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Pending decision */}
          {order.returnAwaitingApproval && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-amber-950">Return awaiting your approval</p>
                {pendingReturn && <span className="text-[10px] font-mono text-amber-900">{pendingReturn.reference}</span>}
              </div>
              <p className="text-xs text-amber-950/80 leading-relaxed">
                This order is over ₹5,000, so its return needs an admin decision. Fulfillment is paused until you approve or reject it.
                {pendingReturn?.previousOrderStatus && (
                  <> Requested while the order was <strong>{orderStatusLabel(pendingReturn.previousOrderStatus).toLowerCase()}</strong>.</>
                )}
              </p>
              {pendingReturn?.reason && (
                <p className="text-xs text-amber-950">
                  <span className="font-semibold">Reason:</span> {pendingReturn.reason}
                </p>
              )}
              <div className="flex gap-2">
                <button
                  onClick={() => onApprove(order)}
                  disabled={busy}
                  className="flex-1 min-h-10 rounded-full bg-black text-white text-xs font-bold hover:bg-[#222] transition disabled:opacity-50 cursor-pointer"
                >
                  Approve return
                </button>
                <button
                  onClick={() => onReject(order)}
                  disabled={busy}
                  className="flex-1 min-h-10 rounded-full border border-[#b91c1c] text-[#b91c1c] bg-white text-xs font-bold hover:bg-[#fef2f2] transition disabled:opacity-50 cursor-pointer"
                >
                  Reject return
                </button>
              </div>
            </div>
          )}

          <Section title="Fulfillment">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-[#8a8a8a]">Move to</span>
              <StatusSelect order={order} disabled={busy} onChange={(status) => onStatusChange(order, status)} />
            </div>
            <Row label="Carrier" value={order.carrier} />
            <Row label="Tracking" value={order.trackingNumber ? <span className="font-mono">{order.trackingNumber}</span> : undefined} />
            <Row label="Estimated delivery" value={order.estimatedDelivery ? formatOrderDate(order.estimatedDelivery) : undefined} />
            <Row label="Channel" value={order.orderSource === 'AI_CHATBOT' ? 'AI concierge' : 'Storefront'} />
          </Section>

          <Section title="Customer">
            <Row label="Name" value={order.customerName} />
            <Row label="Email" value={order.customerEmail} />
            <Row label="Phone" value={order.customerPhone} />
            <Row label="Ship to" value={address || undefined} />
          </Section>

          <Section title={`Items (${order.items.length})`}>
            <ul className="divide-y divide-[#eeeeee]">
              {order.items.map((it) => (
                <li key={it.id} className="py-2.5 flex items-center gap-3 text-xs">
                  <img
                    src={it.imageUrl || (it.productId ? `/images/${it.productId}.jpg` : '/shirt.png')}
                    alt={it.productName}
                    loading="lazy"
                    className="w-11 h-13 object-cover rounded-lg bg-[#f4f4f4] border border-[#e5e5e5]"
                    onError={(e) => {
                      if (!e.currentTarget.src.endsWith('/shirt.png')) e.currentTarget.src = '/shirt.png';
                    }}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-black truncate">{it.productName}</p>
                    <p className="text-[11px] text-[#8a8a8a]">
                      {[it.sku, it.size && `Size ${it.size}`, it.color, `Qty ${it.quantity}`].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <span className="font-bold text-black tabular-nums">{formatInr(it.finalPrice ?? it.unitPrice)}</span>
                </li>
              ))}
            </ul>
          </Section>

          <Section title="Payment">
            <Row label="Subtotal" value={formatInr(order.subtotal)} />
            {Number(order.discount) > 0 && (
              <Row label={`Discount${order.couponCode ? ` (${order.couponCode})` : ''}`} value={`−${formatInr(order.discount)}`} />
            )}
            <Row label="Shipping" value={Number(order.shipping) > 0 ? formatInr(order.shipping) : 'Free'} />
            <div className="flex justify-between pt-2 border-t border-[#eeeeee]">
              <span className="text-xs font-bold text-black">Total</span>
              <span className="text-base font-extrabold text-black tabular-nums">{formatInr(order.total)}</span>
            </div>
            <Row label="Method" value={order.paymentMethod} />
            {order.refundReference && <Row label="Refund reference" value={<span className="font-mono">{order.refundReference}</span>} />}
            {order.returnTrackingNumber && (
              <Row label="Return tracking" value={<span className="font-mono">{order.returnTrackingNumber}</span>} />
            )}
          </Section>

          <Section title="Return history">
            {order.returnRequests.length === 0 ? (
              <p className="text-xs text-[#8a8a8a]">No returns requested for this order.</p>
            ) : (
              <ol className="space-y-3">
                {order.returnRequests.map((r) => (
                  <li key={r.id} className="rounded-xl border border-[#e5e5e5] p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-black">{r.reference}</span>
                      <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${statusToneClasses(r.status)}`}>
                        {returnStatusLabel(r.status)}
                      </span>
                    </div>
                    <Row label="Approval" value={r.approvalMode === 'AUTO' ? 'Automatic (≤ ₹5,000)' : 'Admin review (> ₹5,000)'} />
                    <Row label="Requested" value={formatOrderDate(r.requestedAt, true)} />
                    {r.resolvedAt && <Row label="Resolved" value={formatOrderDate(r.resolvedAt, true)} />}
                    {r.previousOrderStatus && <Row label="Stage at request" value={orderStatusLabel(r.previousOrderStatus)} />}
                    {r.resolution && r.resolution !== 'REJECTED' && <Row label="Outcome" value={orderStatusLabel(r.resolution)} />}
                    <Row label="Amount" value={formatInr(r.refundAmount)} />
                    {r.reason && <Row label="Reason" value={r.reason} />}
                    {r.comment && <Row label="Customer note" value={r.comment} />}
                    {r.adminNote && <Row label="Admin note" value={r.adminNote} />}
                    {r.source && <Row label="Channel" value={r.source === 'AI_CONCIERGE' ? 'AI concierge' : 'Account portal'} />}
                  </li>
                ))}
              </ol>
            )}
          </Section>
        </div>
      </aside>
    </div>
  );
};
