import { useMemo, type SyntheticEvent } from 'react';
import { useAccountOrders, usePendingReviews } from '../../hooks/useAccountData';
import type { ReturnCandidate } from '../../services/orderApi';
import type { Order, OrderItem } from '../../types';
import type { ReviewTarget } from './ReviewModal';

export const ACCOUNT_TABS = [
  'overview',
  'orders',
  'wishlist',
  'addresses',
  'profile',
  'security',
  'reviews',
  'notifications',
  'settings',
] as const;
export type AccountTab = (typeof ACCOUNT_TABS)[number];

export const tabPath = (tab: AccountTab) => (tab === 'overview' ? '/account' : `/account/${tab}`);

/** Order line image: the snapshot taken at checkout, then the catalog image by id. */
export const orderImage = (item: OrderItem) =>
  item.image || item.imageUrl || (item.productId ? `/images/${item.productId}.jpg` : '/images/hero-campaign.jpg');

/** Swap a broken image for the campaign image once (never loops). */
export const imageFallback = (e: SyntheticEvent<HTMLImageElement>) => {
  const img = e.currentTarget;
  if (!img.dataset.fallback) {
    img.dataset.fallback = '1';
    img.src = '/images/hero-campaign.jpg';
  }
};

/** The server's return eligibility for one order, if it has any. */
export const candidateFor = (order: Order, candidates?: ReturnCandidate[]) =>
  candidates?.find((c) => c.orderNumber === order.orderNumber || String(c.id) === String(order.id));

/** Pieces from received orders that still need a review, with the image and name from the order snapshot. */
export const usePendingReviewTargets = (): ReviewTarget[] => {
  const pending = usePendingReviews();
  const orders = useAccountOrders();
  return useMemo(() => {
    const targets: ReviewTarget[] = [];
    for (const id of pending.data || []) {
      for (const order of orders.data || []) {
        const item = order.items.find((i) => Number(i.productId) === id);
        if (item) {
          targets.push({ productId: id, name: item.productName, image: orderImage(item) });
          break;
        }
      }
    }
    return targets;
  }, [pending.data, orders.data]);
};
