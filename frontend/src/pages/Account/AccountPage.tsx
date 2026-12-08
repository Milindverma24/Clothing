import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useShop } from '../../context/ShopContext';
import {
  accountKeys,
  useAccountAddresses,
  useAccountNotifications,
  useAccountOrders,
  usePendingReviews,
  useReturnableOrders,
} from '../../hooks/useAccountData';
import { AccountNav } from '../../components/account/AccountNav';
import { ACCOUNT_TABS, candidateFor, type AccountTab } from '../../components/account/accountHelpers';
import { OverviewTab } from '../../components/account/OverviewTab';
import { OrdersTab } from '../../components/account/OrdersTab';
import { OrderDetailsModal } from '../../components/account/OrderDetailsModal';
import { ReturnRequestModal } from '../../components/account/ReturnRequestModal';
import { ReviewModal, type ReviewTarget } from '../../components/account/ReviewModal';
import { WishlistTab } from '../../components/account/WishlistTab';
import { AddressesTab } from '../../components/account/AddressesTab';
import { ProfileTab } from '../../components/account/ProfileTab';
import { SecurityTab } from '../../components/account/SecurityTab';
import { ReviewsTab } from '../../components/account/ReviewsTab';
import { NotificationsTab } from '../../components/account/NotificationsTab';
import { SettingsTab } from '../../components/account/SettingsTab';
import type { Order } from '../../types';

/**
 * Customer account shell. The section comes from the path (/account/orders) or the legacy ?tab= query,
 * and /account/orders/:ref opens that order, so notification links and the navbar menu land in place.
 */
export const AccountPage: React.FC = () => {
  const { user, isAuthenticated, isLoading: authLoading, logout } = useAuth();
  const { wishlist, showToast } = useShop();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { pathname, search } = useLocation();
  const [searchParams] = useSearchParams();

  const segments = pathname.replace(/^\/account\/?/, '').split('/').filter(Boolean);
  const requested = searchParams.get('tab') || segments[0] || 'overview';
  const tab: AccountTab = (ACCOUNT_TABS as readonly string[]).includes(requested) ? (requested as AccountTab) : 'overview';
  const urlOrderRef =
    tab === 'orders' ? (segments[0] === 'orders' && segments[1] ? decodeURIComponent(segments[1]) : searchParams.get('order')) : null;

  const [openedRef, setOpenedRef] = useState<string | null>(null);
  const [returnTarget, setReturnTarget] = useState<{ order: Order; needsApproval: boolean } | null>(null);
  const [reviewTarget, setReviewTarget] = useState<ReviewTarget | null>(null);

  const enabled = isAuthenticated;
  const orders = useAccountOrders(enabled);
  const returnable = useReturnableOrders(enabled);
  const addresses = useAccountAddresses(enabled);
  const notifications = useAccountNotifications(enabled);
  const pendingReviews = usePendingReviews(enabled);

  // Set while the customer signs out on purpose, so they land on the storefront, not the sign-in page.
  const signingOut = useRef(false);

  useEffect(() => {
    if (!authLoading && !isAuthenticated && !signingOut.current) {
      queryClient.removeQueries({ queryKey: accountKeys.all });
      navigate(`/login?redirect=${encodeURIComponent(pathname + search)}`, { replace: true });
    }
  }, [authLoading, isAuthenticated, navigate, pathname, search, queryClient]);

  if (authLoading || !user) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 py-24 text-center" role="status">
        <div className="inline-block w-8 h-8 border-2 border-black border-t-transparent rounded-full animate-spin mb-4" aria-hidden="true" />
        <p className="text-sm text-[var(--brand-body)]">Loading your account...</p>
      </div>
    );
  }

  const detailRef = openedRef ?? urlOrderRef;
  const detailOrder = detailRef
    ? (orders.data || []).find((o) => o.orderNumber === detailRef || String(o.id) === detailRef) || null
    : null;

  const openOrder = (order: Order) => setOpenedRef(order.orderNumber || String(order.id));
  const closeOrder = () => {
    setOpenedRef(null);
    if (urlOrderRef) navigate('/account/orders', { replace: true });
  };
  const startReturn = (order: Order, needsApproval: boolean) => {
    closeOrder();
    setReturnTarget({ order, needsApproval });
  };
  const startReview = (target: ReviewTarget) => {
    closeOrder();
    setReviewTarget(target);
  };

  const signOut = () => {
    signingOut.current = true;
    logout();
    queryClient.removeQueries({ queryKey: accountKeys.all });
    showToast('You are signed out');
    navigate('/');
  };

  const unread = (notifications.data || []).filter((n) => !n.isRead).length;
  const initials = `${user.firstName?.charAt(0) || ''}${user.lastName?.charAt(0) || ''}`.toUpperCase() || 'N';

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
      <div className="flex items-center justify-between gap-3 mb-6">
        <Link
          to="/shop"
          className="inline-flex items-center gap-1.5 min-h-11 text-sm font-medium text-[var(--brand-body)] hover:text-black"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Continue shopping
        </Link>
        <button
          type="button"
          onClick={signOut}
          className="inline-flex items-center gap-1.5 min-h-11 px-4 rounded-full text-sm font-medium hover:bg-[var(--brand-canvas-soft)]"
        >
          <LogOut className="w-4 h-4" aria-hidden="true" /> Sign out
        </button>
      </div>

      <header className="flex items-center gap-4 pb-6 mb-6 border-b border-[var(--brand-border)]">
        <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-black text-white flex items-center justify-center text-lg font-semibold overflow-hidden shrink-0">
          {user.avatarUrl ? (
            <img src={user.avatarUrl} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
          ) : (
            <span aria-hidden="true">{initials}</span>
          )}
        </div>
        <div className="min-w-0">
          <h1 className="truncate font-display text-[36px] leading-none text-ink sm:text-[44px]">Hello, {user.firstName}</h1>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-[var(--brand-body)]">
            <span className="truncate">{user.email}</span>
            {user.emailVerified && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> Verified
              </span>
            )}
          </p>
        </div>
      </header>

      <div className="grid gap-6 md:gap-10 md:grid-cols-[220px_1fr]">
        <aside className="md:sticky md:top-24 md:self-start">
          <AccountNav
            active={tab}
            counts={{
              orders: orders.data?.length,
              wishlist: wishlist.length,
              addresses: addresses.data?.length,
              reviews: pendingReviews.data?.length,
              notifications: unread,
            }}
            highlight={{ notifications: true, reviews: true }}
          />
        </aside>

        <div className="min-w-0">
          {tab === 'overview' && <OverviewTab onOpenOrder={openOrder} onReturn={startReturn} onReview={startReview} />}
          {tab === 'orders' && <OrdersTab onOpen={openOrder} onReturn={startReturn} />}
          {tab === 'wishlist' && <WishlistTab />}
          {tab === 'addresses' && <AddressesTab />}
          {tab === 'profile' && <ProfileTab />}
          {tab === 'security' && <SecurityTab />}
          {tab === 'reviews' && <ReviewsTab onReview={startReview} />}
          {tab === 'notifications' && <NotificationsTab />}
          {tab === 'settings' && <SettingsTab />}
        </div>
      </div>

      {detailOrder && (
        <OrderDetailsModal
          key={String(detailOrder.id)}
          order={detailOrder}
          returnCandidate={candidateFor(detailOrder, returnable.data)}
          pendingReviewIds={pendingReviews.data || []}
          onClose={closeOrder}
          onReturn={startReturn}
          onReview={startReview}
        />
      )}
      <ReturnRequestModal
        order={returnTarget?.order || null}
        needsApproval={returnTarget?.needsApproval}
        onClose={() => setReturnTarget(null)}
      />
      <ReviewModal target={reviewTarget} onClose={() => setReviewTarget(null)} />
    </div>
  );
};

export default AccountPage;
