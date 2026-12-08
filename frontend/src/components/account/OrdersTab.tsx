import React, { useMemo, useState } from 'react';
import { Package, RotateCcw } from 'lucide-react';
import { Button } from '../ui/Button';
import { ButtonLink, Card, EmptyState, ErrorState, SectionHeader, SkeletonRows, StatusPill } from './AccountUI';
import { candidateFor, imageFallback, orderImage } from './accountHelpers';
import { useAccountOrders, useReturnableOrders } from '../../hooks/useAccountData';
import type { ReturnCandidate } from '../../services/orderApi';
import { formatInr, formatOrderDate } from '../../utils/orderStatus';
import type { Order } from '../../types';

type Filter = 'all' | 'active' | 'delivered' | 'returns' | 'cancelled';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'In progress' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'returns', label: 'Returns' },
  { id: 'cancelled', label: 'Cancelled' },
];

const isReturn = (o: Order) => Boolean(o.returnStatus) || /^RETURN|^REFUNDED$/.test(String(o.status).toUpperCase());

function matches(order: Order, filter: Filter): boolean {
  const s = String(order.status).toUpperCase();
  switch (filter) {
    case 'active':
      return !['DELIVERED', 'CANCELLED'].includes(s) && !isReturn(order);
    case 'delivered':
      return s === 'DELIVERED' && !isReturn(order);
    case 'returns':
      return isReturn(order);
    case 'cancelled':
      return s === 'CANCELLED';
    default:
      return true;
  }
}

/** One order as a summary card: status, the first pieces, total and the next useful action. */
export const OrderCard: React.FC<{
  order: Order;
  candidate?: ReturnCandidate;
  onOpen: (order: Order) => void;
  onReturn: (order: Order, needsApproval: boolean) => void;
}> = ({ order, candidate, onOpen, onReturn }) => {
  const shown = order.items.slice(0, 3);
  const extra = order.items.length - shown.length;
  const canReturn = Boolean(candidate?.returnEligible) && !order.returnStatus;
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-black">{order.orderNumber || `Order #${order.id}`}</p>
          <p className="text-xs text-[var(--brand-body)] mt-0.5">
            {formatOrderDate(order.createdAt)} · {order.items.length} item{order.items.length === 1 ? '' : 's'} ·{' '}
            <span className="tabular-nums">{formatInr(order.total)}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <StatusPill status={order.status} />
          {order.returnStatus && <StatusPill status={order.returnStatus} kind="return" />}
        </div>
      </div>

      <ul className="mt-4 flex items-center gap-2" aria-label="Pieces in this order">
        {shown.map((item) => (
          <li key={String(item.id)}>
            <img
              src={orderImage(item)}
              alt={item.productName}
              loading="lazy"
              onError={imageFallback}
              className="w-14 h-[72px] rounded-lg object-cover bg-[var(--brand-canvas-soft)]"
            />
          </li>
        ))}
        {extra > 0 && (
          <li className="w-14 h-[72px] rounded-lg bg-[var(--brand-canvas-soft)] flex items-center justify-center text-xs font-semibold">
            +{extra}
          </li>
        )}
        <li className="flex-1 min-w-0 pl-1 hidden sm:block">
          <p className="text-sm text-black truncate">{order.items[0]?.productName}</p>
          {order.trackingNumber && String(order.status).toUpperCase() !== 'CANCELLED' && (
            <p className="text-xs text-[var(--brand-body)] mt-0.5 truncate">
              {order.carrier ? `${order.carrier} · ` : ''}Tracking <span className="font-mono">{order.trackingNumber}</span>
            </p>
          )}
        </li>
      </ul>

      <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
        {candidate && !candidate.returnEligible && !order.returnStatus && candidate.ineligibleReason &&
          String(order.status).toUpperCase() === 'DELIVERED' && (
            <p className="mr-auto text-xs text-[var(--brand-muted)]">{candidate.ineligibleReason}</p>
          )}
        {canReturn && (
          <Button variant="subtle" size="sm" onClick={() => onReturn(order, Boolean(candidate?.requiresAdminApproval))}>
            <RotateCcw className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" /> Return
          </Button>
        )}
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onOpen(order)}
          aria-label={`View details for order ${order.orderNumber || order.id}`}
        >
          View details
        </Button>
      </div>
    </Card>
  );
};

export const OrdersTab: React.FC<{
  onOpen: (order: Order) => void;
  onReturn: (order: Order, needsApproval: boolean) => void;
}> = ({ onOpen, onReturn }) => {
  const orders = useAccountOrders();
  const returnable = useReturnableOrders();
  const [filter, setFilter] = useState<Filter>('all');

  const sorted = useMemo(
    () => [...(orders.data || [])].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))),
    [orders.data]
  );
  const visible = sorted.filter((o) => matches(o, filter));

  return (
    <div>
      <SectionHeader title="Orders" subtitle="Track deliveries, cancel before dispatch, and start returns." />

      {orders.isPending ? (
        <SkeletonRows rows={3} height="h-40" />
      ) : orders.isError ? (
        <ErrorState message="We could not load your orders." onRetry={() => orders.refetch()} />
      ) : sorted.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No orders yet"
          message="When you place an order it will appear here with live tracking."
          action={<ButtonLink to="/shop">Start shopping</ButtonLink>}
        />
      ) : (
        <>
          <div role="tablist" aria-label="Filter orders" className="flex gap-2 overflow-x-auto pb-1 mb-5 -mx-1 px-1">
            {FILTERS.map((f) => {
              const count = sorted.filter((o) => matches(o, f.id)).length;
              const active = filter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(f.id)}
                  className={`shrink-0 h-9 px-4 rounded-full text-xs font-semibold border transition-colors ${
                    active
                      ? 'bg-black text-white border-black'
                      : 'bg-white text-black border-[var(--brand-border-strong)] hover:border-black'
                  }`}
                >
                  {f.label} <span className={active ? 'text-white/70' : 'text-[var(--brand-muted)]'}>{count}</span>
                </button>
              );
            })}
          </div>
          {visible.length === 0 ? (
            <p className="py-10 text-center text-sm text-[var(--brand-body)]">No orders in this view.</p>
          ) : (
            <div className="space-y-3">
              {visible.map((order) => (
                <OrderCard
                  key={String(order.id)}
                  order={order}
                  candidate={candidateFor(order, returnable.data)}
                  onOpen={onOpen}
                  onReturn={onReturn}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
