import React from 'react';
import { Link } from 'react-router-dom';
import { Bell, Heart, MapPin, Package, PenLine, Truck } from 'lucide-react';
import { Button } from '../ui/Button';
import { ButtonLink, Card, ErrorState, SectionHeader, SkeletonRows } from './AccountUI';
import { OrderCard } from './OrdersTab';
import { candidateFor, usePendingReviewTargets } from './accountHelpers';
import type { ReviewTarget } from './ReviewModal';
import {
  useAccountAddresses,
  useAccountNotifications,
  useAccountOrders,
  useReturnableOrders,
} from '../../hooks/useAccountData';
import { useShop } from '../../context/ShopContext';
import { formatOrderDate } from '../../utils/orderStatus';
import type { Order } from '../../types';

const ACTIVE = (o: Order) => {
  const s = String(o.status).toUpperCase();
  return !['DELIVERED', 'CANCELLED', 'RETURNED', 'REFUNDED'].includes(s) && !s.startsWith('RETURN');
};

const Metric: React.FC<{ to: string; icon: React.ElementType; label: string; value: React.ReactNode }> = ({
  to,
  icon: Icon,
  label,
  value,
}) => (
  <Link
    to={to}
    className="group p-4 rounded-2xl border border-[var(--brand-border)] bg-white hover:border-black transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black"
  >
    <Icon className="w-5 h-5 text-black" strokeWidth={1.75} aria-hidden="true" />
    <p className="mt-3 text-2xl font-semibold tabular-nums text-black">{value}</p>
    <p className="text-xs text-[var(--brand-body)] group-hover:text-black">{label}</p>
  </Link>
);

export const OverviewTab: React.FC<{
  onOpenOrder: (order: Order) => void;
  onReturn: (order: Order, needsApproval: boolean) => void;
  onReview: (target: ReviewTarget) => void;
}> = ({ onOpenOrder, onReturn, onReview }) => {
  const { wishlist } = useShop();
  const orders = useAccountOrders();
  const returnable = useReturnableOrders();
  const addresses = useAccountAddresses();
  const notifications = useAccountNotifications();
  const pending = usePendingReviewTargets();

  const sorted = [...(orders.data || [])].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const latest = sorted[0];
  const inProgress = sorted.filter(ACTIVE).length;
  const defaultAddress = (addresses.data || []).find((a) => a.isDefaultShipping) || addresses.data?.[0];
  const unread = (notifications.data || []).filter((n) => !n.isRead);
  const count = (q: { isPending: boolean }, n: number) => (q.isPending ? '–' : n);

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Metric to="/account/orders" icon={Package} label="Orders" value={count(orders, sorted.length)} />
        <Metric to="/account/orders" icon={Truck} label="In progress" value={count(orders, inProgress)} />
        <Metric to="/account/wishlist" icon={Heart} label="Saved pieces" value={wishlist.length} />
        <Metric to="/account/reviews" icon={PenLine} label="To review" value={pending.length} />
      </div>

      <section>
        <SectionHeader
          title="Latest order"
          action={
            sorted.length > 1 && (
              <Link to="/account/orders" className="text-sm font-semibold underline underline-offset-2">
                All orders
              </Link>
            )
          }
        />
        {orders.isPending ? (
          <SkeletonRows rows={1} height="h-40" />
        ) : orders.isError ? (
          <ErrorState message="We could not load your orders." onRetry={() => orders.refetch()} />
        ) : latest ? (
          <OrderCard order={latest} candidate={candidateFor(latest, returnable.data)} onOpen={onOpenOrder} onReturn={onReturn} />
        ) : (
          <Card className="p-6 flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-[var(--brand-body)]">You have not placed an order yet.</p>
            <ButtonLink to="/shop">Start shopping</ButtonLink>
          </Card>
        )}
      </section>

      {pending.length > 0 && (
        <section>
          <SectionHeader
            title="Waiting for your review"
            action={
              pending.length > 2 && (
                <Link to="/account/reviews" className="text-sm font-semibold underline underline-offset-2">
                  See all {pending.length}
                </Link>
              )
            }
          />
          <ul className="grid gap-3 sm:grid-cols-2">
            {pending.slice(0, 2).map((t) => (
              <li key={t.productId}>
                <Card className="p-3 flex items-center gap-3">
                  <img src={t.image} alt="" className="w-12 h-16 rounded-lg object-cover bg-[var(--brand-canvas-soft)]" />
                  <p className="flex-1 min-w-0 text-sm text-black line-clamp-2">{t.name}</p>
                  <Button size="sm" variant="secondary" onClick={() => onReview(t)} aria-label={`Write a review for ${t.name}`}>
                    Review
                  </Button>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <section>
          <SectionHeader title="Default address" />
          <Card className="p-5">
            {addresses.isPending ? (
              <SkeletonRows rows={1} height="h-16" />
            ) : defaultAddress ? (
              <>
                <p className="text-sm font-semibold text-black">{defaultAddress.fullName}</p>
                <p className="mt-1 text-sm text-[var(--brand-body)] leading-relaxed">
                  {defaultAddress.addressLine1}
                  <br />
                  {defaultAddress.city}, {defaultAddress.state} {defaultAddress.postalCode}
                </p>
                <Link to="/account/addresses" className="mt-3 inline-block text-sm font-semibold underline underline-offset-2">
                  Manage addresses
                </Link>
              </>
            ) : (
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-sm text-[var(--brand-body)]">Save an address for faster checkout.</p>
                  <Link to="/account/addresses" className="mt-2 inline-block text-sm font-semibold underline underline-offset-2">
                    Add an address
                  </Link>
                </div>
              </div>
            )}
          </Card>
        </section>

        <section>
          <SectionHeader title="Updates" />
          <Card className="p-5">
            {notifications.isPending ? (
              <SkeletonRows rows={2} height="h-10" />
            ) : unread.length === 0 ? (
              <div className="flex items-start gap-3">
                <Bell className="w-5 h-5 shrink-0" aria-hidden="true" />
                <p className="text-sm text-[var(--brand-body)]">No new updates.</p>
              </div>
            ) : (
              <>
                <ul className="space-y-3">
                  {unread.slice(0, 3).map((n) => (
                    <li key={n.id}>
                      <p className="text-sm font-semibold text-black">{n.title}</p>
                      <p className="text-xs text-[var(--brand-body)] line-clamp-1">{n.message}</p>
                      <p className="text-[11px] text-[var(--brand-muted)]">{formatOrderDate(n.createdAt, true)}</p>
                    </li>
                  ))}
                </ul>
                <Link to="/account/notifications" className="mt-3 inline-block text-sm font-semibold underline underline-offset-2">
                  {unread.length > 3 ? `See all ${unread.length} updates` : 'Open notifications'}
                </Link>
              </>
            )}
          </Card>
        </section>
      </div>
    </div>
  );
};
