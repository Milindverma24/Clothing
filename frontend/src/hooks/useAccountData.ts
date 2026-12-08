import { useQuery } from '@tanstack/react-query';
import {
  getAddressesApi,
  getPendingReviewsApi,
  getSecurityEventsApi,
  getUserNotificationsApi,
  getUserOrdersApi,
  getUserReviewsApi,
  getWishlistApi,
} from '../services/authApi';
import { getOrderDetail, getReturnableOrders } from '../services/orderApi';

/** Query keys for the signed-in customer's account data (cleared on sign-out). */
export const accountKeys = {
  all: ['account'] as const,
  orders: ['account', 'orders'] as const,
  orderDetail: (ref: string) => ['account', 'order-detail', ref] as const,
  returnable: ['account', 'returnable'] as const,
  wishlist: ['account', 'wishlist'] as const,
  addresses: ['account', 'addresses'] as const,
  reviews: ['account', 'reviews'] as const,
  pendingReviews: ['account', 'reviews', 'pending'] as const,
  notifications: ['account', 'notifications'] as const,
  security: ['account', 'security'] as const,
};

export const useAccountOrders = (enabled = true) =>
  useQuery({ queryKey: accountKeys.orders, queryFn: getUserOrdersApi, enabled, staleTime: 30_000 });

/** Server-computed return eligibility (the ₹5,000 approval rule, return window, duplicates). */
export const useReturnableOrders = (enabled = true) =>
  useQuery({ queryKey: accountKeys.returnable, queryFn: getReturnableOrders, enabled, staleTime: 30_000 });

/** Live tracking and the actions the server allows for one order. */
export const useOrderDetail = (ref: string | null) =>
  useQuery({
    queryKey: accountKeys.orderDetail(ref || ''),
    queryFn: () => getOrderDetail(ref as string),
    enabled: Boolean(ref),
    staleTime: 15_000,
  });

export const useAccountWishlist = (enabled = true) =>
  useQuery({ queryKey: accountKeys.wishlist, queryFn: getWishlistApi, enabled, staleTime: 30_000 });

export const useAccountAddresses = (enabled = true) =>
  useQuery({ queryKey: accountKeys.addresses, queryFn: getAddressesApi, enabled, staleTime: 60_000 });

export const useAccountReviews = (enabled = true) =>
  useQuery({ queryKey: accountKeys.reviews, queryFn: getUserReviewsApi, enabled, staleTime: 60_000 });

export const usePendingReviews = (enabled = true) =>
  useQuery({ queryKey: accountKeys.pendingReviews, queryFn: getPendingReviewsApi, enabled, staleTime: 60_000 });

export const useAccountNotifications = (enabled = true) =>
  useQuery({
    queryKey: accountKeys.notifications,
    queryFn: getUserNotificationsApi,
    enabled,
    staleTime: 30_000,
    refetchInterval: enabled ? 60_000 : false,
  });

export const useSecurityEvents = (enabled = true) =>
  useQuery({ queryKey: accountKeys.security, queryFn: getSecurityEventsApi, enabled, staleTime: 30_000 });
