import type { Gender, Product, ProductVariant } from '../types';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api';

/** Upper bound for one catalog request; the store currently lists a few hundred products. */
const CATALOG_PAGE_SIZE = 500;

interface ApiProductImage {
  imageUrl?: string;
  url?: string;
  sortOrder?: number;
}

interface ApiProductVariant {
  id: number | string;
  sku: string;
  size: string;
  color: string;
  price: number;
  stock: number;
  status: string;
}

interface ApiProduct {
  id: number;
  externalProductId?: number | null;
  name: string;
  slug: string;
  description?: string | null;
  gender: string;
  masterCategory: string;
  subCategory: string;
  articleType: string;
  baseColour: string;
  season?: string | null;
  releaseYear?: number | null;
  usageCategory?: string | null;
  basePrice: number;
  compareAtPrice?: number | null;
  status: string;
  badge?: string | null;
  images?: (ApiProductImage | string)[];
  variants?: ApiProductVariant[];
  createdAt?: string;
  updatedAt?: string;
}

const imageUrlOf = (img: ApiProductImage | string) => (typeof img === 'string' ? img : img.imageUrl || img.url || '');

/**
 * Maps the server's product to the storefront shape. The storefront keys products by
 * catalog id (externalProductId), which is also what cart, wishlist and orders send back.
 */
export const toStorefrontProduct = (p: ApiProduct): Product => {
  const id = p.externalProductId ?? p.id;
  const images = [...(p.images ?? [])]
    .sort((a, b) => (typeof a === 'string' || typeof b === 'string' ? 0 : (a.sortOrder ?? 0) - (b.sortOrder ?? 0)))
    .map(imageUrlOf)
    .filter(Boolean);

  return {
    id,
    externalProductId: p.externalProductId ?? undefined,
    name: p.name,
    slug: p.slug,
    description: p.description ?? '',
    gender: p.gender as Gender,
    masterCategory: p.masterCategory,
    subCategory: p.subCategory,
    articleType: p.articleType,
    baseColour: p.baseColour,
    season: p.season ?? undefined,
    releaseYear: p.releaseYear ?? undefined,
    usage: p.usageCategory ?? undefined,
    basePrice: Number(p.basePrice),
    compareAtPrice: p.compareAtPrice != null ? Number(p.compareAtPrice) : undefined,
    images,
    variants: (p.variants ?? []).map(
      (v): ProductVariant => ({
        id: v.id,
        productId: id,
        sku: v.sku,
        size: v.size as ProductVariant['size'],
        color: v.color,
        price: Number(v.price),
        stock: Number(v.stock),
        status: v.status as ProductVariant['status'],
      })
    ),
    status: p.status as Product['status'],
    badge: (p.badge ?? undefined) as Product['badge'],
    createdAt: p.createdAt ?? '',
    updatedAt: p.updatedAt ?? '',
  };
};

/** Fetches every active product, with current prices and stock, from the server. */
export async function fetchCatalog(signal?: AbortSignal): Promise<Product[]> {
  const res = await fetch(`${API_BASE}/products?page=0&size=${CATALOG_PAGE_SIZE}`, { signal });
  if (!res.ok) throw new Error(`Catalog request failed (${res.status})`);
  const body = await res.json();
  const page = body?.data ?? body;
  const items: ApiProduct[] = Array.isArray(page) ? page : (page?.content ?? []);
  return items.filter((p) => p.status === 'ACTIVE' || p.status === 'OUT_OF_STOCK').map(toStorefrontProduct);
}

/** Looks up products by storefront id (for items outside the loaded catalog page, e.g. a saved bag). */
export async function fetchProductsByIds(ids: (string | number)[], signal?: AbortSignal): Promise<Product[]> {
  const unique = [...new Set(ids.map(String))].filter(Boolean).slice(0, 50);
  if (!unique.length) return [];
  const res = await fetch(`${API_BASE}/products/lookup?ids=${unique.map(encodeURIComponent).join(',')}`, { signal });
  if (!res.ok) throw new Error(`Product lookup failed (${res.status})`);
  const body = await res.json();
  const items: ApiProduct[] = Array.isArray(body?.data) ? body.data : [];
  return items.map(toStorefrontProduct);
}
