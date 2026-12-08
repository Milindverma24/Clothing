import { getStoredToken } from './authApi';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api';

export interface AdminOrderItem {
  id: number;
  productId?: number;
  productName: string;
  sku?: string;
  size?: string;
  color?: string;
  quantity: number;
  unitPrice?: number;
  finalPrice?: number;
  imageUrl?: string;
}

export interface AdminReturnRecord {
  id: number;
  reference: string;
  status: string; // PENDING_APPROVAL | APPROVED | REJECTED (legacy: REQUESTED)
  reason?: string;
  comment?: string | null;
  approvalMode?: 'AUTO' | 'ADMIN' | null;
  previousOrderStatus?: string | null;
  resolution?: string | null;
  refundAmount?: number | null;
  refundStatus?: string | null;
  source?: string | null;
  requestedAt?: string | null;
  resolvedAt?: string | null;
  resolvedBy?: number | null;
  adminNote?: string | null;
}

export interface AdminOrder {
  id: number;
  orderNumber: string;
  createdAt: string;
  status: string;
  allowedNextStatuses: string[];
  returnAwaitingApproval: boolean;
  customerName: string;
  customerEmail: string;
  customerPhone?: string | null;
  shippingAddress?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
  paymentMethod?: string | null;
  couponCode?: string | null;
  subtotal?: number | null;
  discount?: number | null;
  shipping?: number | null;
  total: number;
  trackingNumber?: string | null;
  carrier?: string | null;
  estimatedDelivery?: string | null;
  orderSource?: string | null;
  returnSource?: string | null;
  returnStatus?: string | null;
  refundAmount?: number | null;
  refundReference?: string | null;
  returnTrackingNumber?: string | null;
  items: AdminOrderItem[];
  returnRequests: AdminReturnRecord[];
}

export interface AdminOrderPage {
  orders: AdminOrder[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  statusCounts: Record<string, number>;
}

export interface AdminOrderSearchParams {
  q?: string;
  statuses?: string[];
  page?: number;
  size?: number;
}

async function adminRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init.headers || {}),
      },
    });
  } catch {
    throw new Error('Cannot reach the server. Check that the backend is running.');
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401) throw new Error('Your admin session has expired. Please sign in again.');
    if (res.status === 403) throw new Error('You do not have permission to manage orders.');
    throw new Error(json?.message || `Request failed (${res.status}).`);
  }
  return (json?.data ?? json) as T;
}

/** Root TanStack Query key for every admin-orders query; invalidate it after any order mutation. */
export const ADMIN_ORDERS_QUERY_KEY = ['admin-orders'] as const;

export function searchAdminOrders(params: AdminOrderSearchParams): Promise<AdminOrderPage> {
  const qs = new URLSearchParams();
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.statuses?.length) qs.set('status', params.statuses.join(','));
  qs.set('page', String(params.page ?? 0));
  qs.set('size', String(params.size ?? 20));
  return adminRequest<AdminOrderPage>(`/admin/orders/search?${qs.toString()}`);
}

export function updateAdminOrderStatus(orderId: number | string, status: string): Promise<AdminOrder> {
  return adminRequest<AdminOrder>(`/admin/orders/${encodeURIComponent(String(orderId))}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export function approveAdminReturn(orderId: number | string, note?: string): Promise<AdminOrder> {
  return adminRequest<AdminOrder>(`/admin/orders/${encodeURIComponent(String(orderId))}/return/approve`, {
    method: 'POST',
    body: JSON.stringify({ note: note?.trim() || null }),
  });
}

export function rejectAdminReturn(orderId: number | string, note?: string): Promise<AdminOrder> {
  return adminRequest<AdminOrder>(`/admin/orders/${encodeURIComponent(String(orderId))}/return/reject`, {
    method: 'POST',
    body: JSON.stringify({ note: note?.trim() || null }),
  });
}
