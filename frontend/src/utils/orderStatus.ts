/**
 * Shared order-status presentation for the AI concierge and the admin dashboard.
 * Every badge pairs a text label with its colour, so status is never conveyed by colour alone.
 */

const ORDER_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pending',
  CONFIRMED: 'Confirmed',
  PROCESSING: 'Processing',
  PACKED: 'Packing',
  SHIPPED: 'Shipped',
  OUT_FOR_DELIVERY: 'Out for delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
  RETURN_REQUESTED: 'Return requested',
  RETURN_PENDING_APPROVAL: 'Return pending approval',
  RETURN_APPROVED: 'Return approved',
  RETURNED: 'Returned',
  REFUNDED: 'Refunded',
};

const RETURN_REQUEST_LABELS: Record<string, string> = {
  PENDING_APPROVAL: 'Awaiting approval',
  REQUESTED: 'Awaiting approval',
  AWAITING_APPROVAL: 'Awaiting approval',
  APPROVED: 'Return approved',
  REJECTED: 'Return declined',
  RETURNED: 'Returned',
  REFUNDED: 'Refunded',
};

type Tone = 'neutral' | 'progress' | 'transit' | 'success' | 'warning' | 'danger';

const TONE_CLASSES: Record<Tone, string> = {
  neutral: 'bg-neutral-100 text-neutral-700 border-neutral-200',
  progress: 'bg-blue-50 text-blue-800 border-blue-200',
  transit: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  success: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  warning: 'bg-amber-50 text-amber-900 border-amber-300',
  danger: 'bg-rose-50 text-rose-800 border-rose-200',
};

const STATUS_TONES: Record<string, Tone> = {
  PROCESSING: 'progress',
  PACKED: 'progress',
  SHIPPED: 'transit',
  OUT_FOR_DELIVERY: 'transit',
  DELIVERED: 'success',
  CANCELLED: 'danger',
  RETURN_REQUESTED: 'warning',
  RETURN_PENDING_APPROVAL: 'warning',
  RETURN_APPROVED: 'success',
  RETURNED: 'success',
  REFUNDED: 'success',
  // Return-request statuses
  PENDING_APPROVAL: 'warning',
  AWAITING_APPROVAL: 'warning',
  REQUESTED: 'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
};

const normalize = (status?: string | null) => (status || '').trim().toUpperCase();

export function orderStatusLabel(status?: string | null): string {
  const key = normalize(status);
  return ORDER_STATUS_LABELS[key] || status || 'Unknown';
}

export function returnStatusLabel(status?: string | null): string {
  const key = normalize(status);
  return RETURN_REQUEST_LABELS[key] || orderStatusLabel(status);
}

/** Tailwind classes for a status pill (background, text and border colour). */
export function statusToneClasses(status?: string | null): string {
  return TONE_CLASSES[STATUS_TONES[normalize(status)] || 'neutral'];
}

export function formatInr(amount?: number | string | null): string {
  const value = Number(amount ?? 0);
  return `₹${(Number.isFinite(value) ? value : 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function formatOrderDate(value?: string | null, withTime = false): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}

/** Reasons offered when a customer requests a return (chat widget + order cards). */
export const RETURN_REASONS = [
  'Product damaged',
  'Wrong product',
  'Size/fit issue',
  'Product not as expected',
  'Changed my mind',
  'Other',
];
