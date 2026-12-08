import { getStoredToken } from './authApi';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api';

function headers(): HeadersInit {
  const token = getStoredToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, { headers: headers(), signal });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.message || 'Could not load this page. Please try again.');
  return json.data as T;
}

export type AnalyticsRange = 'today' | '7d' | '30d' | '90d' | 'year' | 'all';

export interface AnalyticsKpis {
  revenue: number;
  orders: number;
  averageOrderValue: number;
  unitsSold: number;
  newCustomers: number;
  returningCustomers: number;
  payingCustomers: number;
  cancelledOrders: number;
  discountsGiven: number;
  assistantOrders: number;
}

export interface AdminAnalytics {
  range: AnalyticsRange;
  from: string;
  to: string;
  bucket: 'hour' | 'day' | 'week' | 'month';
  kpis: AnalyticsKpis;
  previous: AnalyticsKpis | null;
  series: { label: string; start: string; revenue: number; orders: number }[];
  ordersByStatus: { key: string; count: number }[];
  topProducts: { productId: number; name: string; imageUrl?: string; units: number; revenue: number }[];
  topCategories: { name: string; units: number; revenue: number }[];
  couponUsage: { code: string; orders: number; discount: number }[];
  returns: { requested: number; awaitingApproval: number; refunded: number; refundedAmount: number };
}

export function getAdminAnalyticsApi(range: AnalyticsRange, signal?: AbortSignal) {
  return getJson<AdminAnalytics>(`/admin/analytics?range=${range}`, signal);
}

export interface AuditLogEntry {
  id: number;
  actorId?: number;
  actorEmail?: string;
  actorName?: string;
  actorRole?: string;
  action: string;
  resource: string;
  resourceId?: string;
  summary?: string;
  httpMethod: string;
  path: string;
  outcome: 'SUCCESS' | 'FAILED';
  statusCode?: number;
  ipAddress?: string;
  createdAt: string;
}

export interface AuditLogPage {
  content: AuditLogEntry[];
  page: number;
  totalElements: number;
  totalPages: number;
  resources: string[];
}

export function getAuditLogsApi(
  params: { search?: string; resource?: string; outcome?: string; days?: number; page?: number; size?: number },
  signal?: AbortSignal
) {
  const q = new URLSearchParams();
  if (params.search) q.append('search', params.search);
  if (params.resource) q.append('resource', params.resource);
  if (params.outcome) q.append('outcome', params.outcome);
  if (params.days) q.append('days', String(params.days));
  q.append('page', String(params.page ?? 0));
  q.append('size', String(params.size ?? 25));
  return getJson<AuditLogPage>(`/admin/audit-logs?${q.toString()}`, signal);
}

export interface SecurityEvent {
  id: number;
  userId?: number;
  userEmail?: string;
  userName?: string;
  userRole?: string;
  action: string;
  details?: string;
  ipAddress?: string;
  createdAt: string;
}

export function getSecurityEventsApi(params: { action?: string; page?: number }, signal?: AbortSignal) {
  const q = new URLSearchParams();
  if (params.action) q.append('action', params.action);
  q.append('page', String(params.page ?? 0));
  q.append('size', '25');
  return getJson<{ content: SecurityEvent[]; page: number; totalElements: number; totalPages: number }>(
    `/admin/audit-logs/security?${q.toString()}`,
    signal
  );
}
