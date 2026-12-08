import React from 'react';
import { formatInr, orderStatusLabel, statusToneClasses } from '../../utils/orderStatus';

interface OrderCardInput {
  id?: string | number;
  title: string;
  subtitle?: string;
  price?: number;
  data?: any;
}

/** Live order summary inside the assistant: status, items, totals, delivery and available actions. */
export const OrderStatusCard: React.FC<{
  card: OrderCardInput;
  onShowOrder: (ref: string | number) => void;
  onCancel: (ref: string) => void;
  onReturn: (prompt: { orderId: string; daysRemaining?: number; returnDeadline?: string }) => void;
}> = ({ card, onShowOrder, onCancel, onReturn }) => {
  const d = card.data || {};
  const ref = d.orderNumber || d.orderId || card.id;
  const status = card.subtitle || d.status || 'CONFIRMED';
  const items: any[] = Array.isArray(d.items) ? d.items : [];
  const cancelled = status === 'CANCELLED' || d.status === 'CANCELLED';
  const canCancel = d.cancellation?.eligible && !cancelled;
  const canReturn = d.returnInfo?.eligible && !cancelled && status !== 'RETURN_REQUESTED' && d.status !== 'RETURN_REQUESTED';
  const total = Number(d.total || d.totalAmount || card.price || 0);

  return (
    <div className="bg-white rounded-xl border border-[var(--brand-border)] text-[12px] overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-3.5 py-3 border-b border-[var(--brand-border)]">
        <div className="min-w-0">
          <p className="text-[13px] font-bold text-black truncate">{card.title?.startsWith('Order #') ? card.title : `Order #${ref}`}</p>
          {d.orderDate && (
            <p className="text-[11px] text-[var(--brand-muted)]">
              Placed {new Date(d.orderDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
            </p>
          )}
        </div>
        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold whitespace-nowrap ${statusToneClasses(status)}`}>
          {orderStatusLabel(status)}
        </span>
      </div>

      {items.length > 0 && (
        <ul className="px-3.5 py-2.5 space-y-2 border-b border-[var(--brand-border)]">
          {items.map((it, i) => (
            <li key={i} className="flex items-center gap-2.5">
              <img
                src={it.productImageUrlSnapshot || it.imageUrl || it.image || (it.productId ? `/images/${it.productId}.jpg` : '/shirt.png')}
                alt={it.productName || 'Order item'}
                className="w-10 h-12 rounded-md object-cover bg-[var(--brand-canvas-soft)] flex-shrink-0"
                onError={(e) => {
                  const img = e.currentTarget;
                  if (!img.src.endsWith('/shirt.png')) img.src = '/shirt.png';
                }}
              />
              <div className="flex-1 min-w-0">
                <p className="font-medium text-black truncate">{it.productName || it.name || 'Item'}</p>
                <p className="text-[11px] text-[var(--brand-muted)]">
                  Qty {it.quantity || 1}
                  {it.size ? ` · Size ${it.size}` : ''}
                </p>
              </div>
              <span className="font-semibold text-black tabular-nums">{formatInr(Number(it.price || it.finalPrice || it.unitPrice || 0))}</span>
            </li>
          ))}
        </ul>
      )}

      <dl className="px-3.5 py-2.5 space-y-1 text-[11px]">
        <div className="flex justify-between">
          <dt className="text-[var(--brand-body)]">Total</dt>
          <dd className="font-bold text-black text-[12px] tabular-nums">{formatInr(total)}</dd>
        </div>
        {d.tracking?.estimatedDeliveryDate && (
          <div className="flex justify-between">
            <dt className="text-[var(--brand-body)]">Expected delivery</dt>
            <dd className="font-medium text-black">{d.tracking.estimatedDeliveryDate}</dd>
          </div>
        )}
        {d.tracking?.trackingNumber && (
          <div className="flex justify-between gap-2">
            <dt className="text-[var(--brand-body)]">Tracking</dt>
            <dd className="font-mono text-black truncate">
              {d.tracking.carrier ? `${d.tracking.carrier} · ` : ''}
              {d.tracking.trackingNumber}
            </dd>
          </div>
        )}
        {d.returnInfo?.eligible && (
          <div className="flex justify-between">
            <dt className="text-[var(--brand-body)]">Return window</dt>
            <dd className="font-medium text-[var(--semantic-success)]">{d.returnInfo.daysRemaining || 0} days left</dd>
          </div>
        )}
        {d.cancellation?.status && d.cancellation.status !== 'NONE' && (
          <div className="flex justify-between">
            <dt className="text-[var(--brand-body)]">Cancellation</dt>
            <dd className="font-medium text-[var(--semantic-error)]">{d.cancellation.status}</dd>
          </div>
        )}
      </dl>

      <div className="flex flex-wrap gap-1.5 px-3.5 pb-3">
        <button
          type="button"
          onClick={() => onShowOrder(ref)}
          className="flex-1 h-9 rounded-full bg-black text-white text-[12px] font-semibold hover:bg-[var(--brand-primary-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2"
        >
          View order
        </button>
        {canReturn && (
          <button
            type="button"
            onClick={() =>
              onReturn({ orderId: String(ref), daysRemaining: d.returnInfo.daysRemaining, returnDeadline: d.returnInfo.returnDeadline })
            }
            className="h-9 px-3.5 rounded-full border border-[var(--brand-border-strong)] text-[12px] font-semibold hover:border-black transition-colors"
          >
            Return
          </button>
        )}
        {canCancel && (
          <button
            type="button"
            onClick={() => onCancel(String(ref))}
            className="h-9 px-3.5 rounded-full border border-[var(--semantic-error)]/40 text-[var(--semantic-error)] text-[12px] font-semibold hover:bg-[var(--semantic-error-soft)] transition-colors"
          >
            Cancel
          </button>
        )}
      </div>
    </div>
  );
};
