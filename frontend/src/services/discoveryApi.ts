import { getStoredToken } from './authApi';
import type { SearchProductItem } from './searchApi';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api';

export interface DiscoveryFacet {
  value: string;
  label: string;
  count: number;
}

export interface DiscoveryPriceBand {
  label: string;
  min: number | null;
  max: number | null;
  count: number;
}

export interface DiscoveryData {
  gender: string | null;
  newArrivals: SearchProductItem[];
  trending: SearchProductItem[];
  popularSearches: DiscoveryFacet[];
  categories: DiscoveryFacet[];
  occasions: DiscoveryFacet[];
  colors: DiscoveryFacet[];
  priceBands: DiscoveryPriceBand[];
}

export interface RecommendationItem {
  product: SearchProductItem;
  reason: string;
}

export interface RecommendationSection {
  id: string;
  title: string;
  subtitle: string;
  items: RecommendationItem[];
}

export interface RecommendationData {
  personalized: boolean;
  basedOn: string[];
  sections: RecommendationSection[];
}

export interface ShopperSignals {
  viewed: (string | number)[];
  cart: (string | number)[];
  wishlist: (string | number)[];
}

export type GenderFilter = 'ALL' | 'Men' | 'Women';

async function getJson<T>(path: string, withAuth = false): Promise<T> {
  const headers: Record<string, string> = {};
  const token = withAuth ? getStoredToken() : null;
  if (token) headers.Authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { headers });
  } catch {
    throw new Error('Unable to reach the store right now.');
  }
  if (!res.ok) throw new Error('We could not load products right now.');
  const json = await res.json();
  return json.data as T;
}

/** New arrivals, trending, popular searches and live filter facets for the shopping assistant. */
export function getDiscovery(gender: GenderFilter = 'ALL'): Promise<DiscoveryData> {
  const qs = gender !== 'ALL' ? `?gender=${encodeURIComponent(gender)}` : '';
  return getJson<DiscoveryData>(`/products/discover${qs}`);
}

/**
 * Personalised picks. Product ids from the bag, saved items and recently viewed are hints only;
 * a signed-in customer's own order history is added server-side from their session.
 */
export function getRecommendations(signals: ShopperSignals, gender: GenderFilter = 'ALL', limit = 8): Promise<RecommendationData> {
  const qs = new URLSearchParams();
  const join = (ids: (string | number)[]) => ids.slice(0, 20).join(',');
  if (signals.viewed.length) qs.set('viewed', join(signals.viewed));
  if (signals.cart.length) qs.set('cart', join(signals.cart));
  if (signals.wishlist.length) qs.set('wishlist', join(signals.wishlist));
  if (gender !== 'ALL') qs.set('gender', gender);
  qs.set('limit', String(limit));
  return getJson<RecommendationData>(`/products/recommendations?${qs.toString()}`, true);
}
