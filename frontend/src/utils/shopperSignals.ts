/**
 * Lightweight, on-device shopper context used to personalise the assistant:
 * recently viewed product ids and recent searches. Nothing here is sent anywhere
 * except as product-id hints to the recommendations endpoint.
 */

const VIEWED_KEY = 'nova_recently_viewed';
const SEARCHES_KEY = 'nova_recent_searches';
const MAX_VIEWED = 12;
const MAX_SEARCHES = 6;

function read<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function write<T>(key: string, values: T[]) {
  try {
    localStorage.setItem(key, JSON.stringify(values));
  } catch {
    // Storage full or disabled: personalisation simply degrades.
  }
}

/** Most recent first. */
export function getRecentlyViewed(): (string | number)[] {
  return read<string | number>(VIEWED_KEY);
}

export function recordProductView(productId: string | number | undefined | null) {
  if (productId === undefined || productId === null || productId === '') return;
  const next = [productId, ...getRecentlyViewed().filter((id) => String(id) !== String(productId))];
  write(VIEWED_KEY, next.slice(0, MAX_VIEWED));
}

/** Most recent first. */
export function getRecentSearches(): string[] {
  return read<string>(SEARCHES_KEY).filter((s) => typeof s === 'string' && s.trim());
}

export function recordSearch(query: string) {
  const q = query.trim();
  if (q.length < 2) return;
  const next = [q, ...getRecentSearches().filter((s) => s.toLowerCase() !== q.toLowerCase())];
  write(SEARCHES_KEY, next.slice(0, MAX_SEARCHES));
}

export function clearRecentSearches() {
  write(SEARCHES_KEY, []);
}
