import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell, ChevronRight, Package, ShieldCheck, Tag } from 'lucide-react';
import { Button } from '../ui/Button';
import { Card, EmptyState, ErrorState, SectionHeader, SkeletonRows } from './AccountUI';
import { accountKeys, useAccountNotifications } from '../../hooks/useAccountData';
import { markAllNotificationsReadApi, markNotificationReadApi } from '../../services/authApi';
import { useShop } from '../../context/ShopContext';
import { formatOrderDate } from '../../utils/orderStatus';
import type { UserNotification } from '../../types';

const ICONS: Record<string, React.ElementType> = { ORDER: Package, SECURITY: ShieldCheck, PROMOTION: Tag };

export const NotificationsTab: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useShop();
  const notifications = useAccountNotifications();
  const list = notifications.data || [];
  const unread = list.filter((n) => !n.isRead).length;

  const setRead = (predicate: (n: UserNotification) => boolean) =>
    queryClient.setQueryData<UserNotification[]>(accountKeys.notifications, (prev) =>
      prev?.map((n) => (predicate(n) ? { ...n, isRead: true } : n))
    );

  const markOne = useMutation({
    mutationFn: (id: number) => markNotificationReadApi(id),
    onSuccess: (_, id) => setRead((n) => n.id === id),
  });

  const markAll = useMutation({
    mutationFn: markAllNotificationsReadApi,
    onSuccess: () => {
      setRead(() => true);
      showToast('All notifications marked as read');
    },
    onError: () => showToast('Could not update notifications. Please try again.'),
  });

  const open = (n: UserNotification) => {
    if (!n.isRead) markOne.mutate(n.id);
    if (n.link && n.link.startsWith('/')) navigate(n.link);
  };

  return (
    <div>
      <SectionHeader
        title="Notifications"
        subtitle={unread ? `${unread} unread` : 'You are all caught up.'}
        action={
          unread > 0 && (
            <Button variant="subtle" size="sm" onClick={() => markAll.mutate()} disabled={markAll.isPending}>
              {markAll.isPending ? 'Updating...' : 'Mark all as read'}
            </Button>
          )
        }
      />
      {notifications.isPending ? (
        <SkeletonRows rows={4} height="h-16" />
      ) : notifications.isError ? (
        <ErrorState message="We could not load your notifications." onRetry={() => notifications.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState icon={Bell} title="No notifications" message="Order updates, return decisions and security alerts will appear here." />
      ) : (
        <Card>
          <ul className="divide-y divide-[var(--brand-border)]">
            {list.map((n) => {
              const Icon = ICONS[n.type] || Bell;
              return (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => open(n)}
                    className={`w-full text-left flex items-start gap-3 px-4 sm:px-5 py-4 hover:bg-[var(--brand-canvas-soft)] focus-visible:outline-none focus-visible:bg-[var(--brand-canvas-soft)] ${
                      n.isRead ? '' : 'bg-[#fafafa]'
                    }`}
                  >
                    <span className="relative mt-0.5 shrink-0">
                      <Icon className="w-5 h-5 text-black" strokeWidth={1.75} aria-hidden="true" />
                      {!n.isRead && <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-black" aria-hidden="true" />}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className={`block text-sm ${n.isRead ? 'text-black' : 'font-semibold text-black'}`}>
                        {n.title}
                        {!n.isRead && <span className="sr-only"> (unread)</span>}
                      </span>
                      <span className="block mt-0.5 text-sm text-[var(--brand-body)]">{n.message}</span>
                      <span className="block mt-1 text-xs text-[var(--brand-muted)]">{formatOrderDate(n.createdAt, true)}</span>
                    </span>
                    {n.link && <ChevronRight className="w-4 h-4 mt-1 text-[var(--brand-muted)] shrink-0" aria-hidden="true" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
};
