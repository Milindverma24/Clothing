import type { Product } from '../../types';

const SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

export const formatPrice = (value: number) => `₹${Math.round(value).toLocaleString('en-IN')}`;

/** Whole-number discount, only when the compare-at price is genuinely higher. */
export const discountPercent = (product: Pick<Product, 'basePrice' | 'compareAtPrice'>) => {
  const { basePrice, compareAtPrice } = product;
  if (!compareAtPrice || compareAtPrice <= basePrice) return 0;
  return Math.round(((compareAtPrice - basePrice) / compareAtPrice) * 100);
};

const BADGE_LABELS: Record<string, string> = {
  NEW: 'New',
  SALE: 'Sale',
  BESTSELLER: 'Bestseller',
  LIMITED: 'Limited',
  'LOW STOCK': 'Low stock',
};

export const badgeLabel = (badge?: string) => (badge ? BADGE_LABELS[badge] ?? badge : undefined);

/** Sizes with stock, in wearing order. */
export const inStockSizes = (product: Product) => {
  const sizes = new Set(
    (product.variants ?? []).filter((v) => v.status === 'ACTIVE' && v.stock > 0).map((v) => v.size)
  );
  return SIZE_ORDER.filter((s) => sizes.has(s as never));
};

/** Every size the product is made in, with its stock, in wearing order. */
export const sizeStock = (product: Product) => {
  const stock = new Map<string, number>();
  for (const v of product.variants ?? []) {
    const available = v.status === 'ACTIVE' ? v.stock : 0;
    stock.set(v.size, (stock.get(v.size) ?? 0) + Math.max(0, available));
  }
  return SIZE_ORDER.filter((s) => stock.has(s)).map((size) => ({ size, stock: stock.get(size) ?? 0 }));
};

/** At or below this many units we tell the shopper; above it we say nothing. */
export const LOW_STOCK_THRESHOLD = 5;
