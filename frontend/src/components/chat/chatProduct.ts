import type { SyntheticEvent } from 'react';
import type { SearchProductItem } from '../../services/searchApi';

/** The slice of a catalog product the chat needs to render a card. */
export interface ChatProduct {
  id: string | number;
  externalProductId?: number | null;
  name: string;
  slug?: string;
  basePrice?: number | null;
  compareAtPrice?: number | null;
  imageUrl?: string | null;
  baseColour?: string | null;
  articleType?: string | null;
  gender?: string | null;
  availableSizes?: string[];
  inventory?: number | null;
  badge?: string | null;
}

export const fromSearchItem = (p: SearchProductItem): ChatProduct => ({
  id: p.id,
  externalProductId: p.externalProductId,
  name: p.name,
  slug: p.slug,
  basePrice: p.basePrice,
  compareAtPrice: p.compareAtPrice,
  imageUrl: p.imageUrl,
  baseColour: p.baseColour,
  articleType: p.articleType,
  gender: p.gender,
  availableSizes: p.availableSizes,
  inventory: p.inventory,
  badge: p.badge,
});

/** Agent PRODUCT cards carry the raw catalog product in `data`; fall back to the card's own fields. */
export const fromAgentCard = (card: {
  id?: string | number;
  title: string;
  price?: number;
  image?: string;
  slug?: string;
  data?: any;
}): ChatProduct => {
  const d = card.data || {};
  return {
    id: d.id ?? card.id ?? card.slug ?? card.title,
    externalProductId: d.externalProductId ?? null,
    name: d.name || card.title,
    slug: d.slug || card.slug || (card.id != null ? String(card.id) : undefined),
    basePrice: d.basePrice ?? card.price ?? null,
    compareAtPrice: d.compareAtPrice ?? null,
    imageUrl: card.image || d.imageUrl || null,
    baseColour: d.baseColour ?? null,
    articleType: d.articleType ?? null,
    gender: d.gender ?? null,
    availableSizes: Array.isArray(d.availableSizes) ? d.availableSizes : [],
    inventory: d.inventory ?? null,
    badge: d.badge ?? null,
  };
};

/** Storefront ids (cart, wishlist, product pages) are the catalog's external ids. */
export const storefrontId = (p: ChatProduct): string | number => p.externalProductId ?? p.id;

export const discountPercent = (p: ChatProduct): number | null => {
  if (!p.basePrice || !p.compareAtPrice || p.compareAtPrice <= p.basePrice) return null;
  return Math.round(((p.compareAtPrice - p.basePrice) / p.compareAtPrice) * 100);
};

export const productImage = (p: ChatProduct): string =>
  p.imageUrl || (p.externalProductId ? `/images/${p.externalProductId}.jpg` : '/shirt.png');

/** Swaps a broken product image for the catalog file, then the brand placeholder. */
export const handleImageError = (p: ChatProduct) => (e: SyntheticEvent<HTMLImageElement>) => {
  const img = e.currentTarget;
  const fallback = p.externalProductId ? `/images/${p.externalProductId}.jpg` : null;
  if (fallback && !img.src.endsWith(fallback)) {
    img.src = fallback;
  } else if (!img.src.endsWith('/shirt.png')) {
    img.src = '/shirt.png';
    img.classList.add('p-6', 'object-contain', 'opacity-30');
  }
};

/** Removes emoji and pictographs from assistant-generated text so the UI stays typographic. */
export const stripEmoji = (text: string): string =>
  (text || '')
    .replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}]/gu, '')
    .replace(/\u{FE0F}|\u{200D}/gu, '')
    .replace(/[ \t]{2,}/g, ' ');
