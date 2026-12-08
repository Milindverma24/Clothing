import type { Product } from '../types';

const NEUTRALS = new Set(['Black', 'White', 'Navy Blue', 'Grey', 'Blue', 'Beige', 'Brown', 'Off White', 'Charcoal']);
const ESSENTIAL_TYPES = new Set([
  'Tshirts', 'Shirts', 'Jeans', 'Trousers', 'Shorts', 'Sweatshirts', 'Tops', 'Casual Shoes', 'Belts', 'Flats',
]);
const SPORT_TYPES = new Set([
  'Sports Shoes', 'Track Pants', 'Sweatshirts', 'Shorts', 'Caps', 'Backpacks', 'Tracksuits', 'Jackets',
]);

const byNewest = (a: Product, b: Product) => (b.releaseYear ?? 0) - (a.releaseYear ?? 0);

/**
 * Which catalog products belong to each collection. Rules read real catalog
 * attributes (type, colour, usage, release year) rather than a fixed list.
 */
export const collectionProducts = (slug: string, products: Product[]): Product[] => {
  switch (slug) {
    case 'essentials':
      return products.filter(
        (p) => p.usage === 'Casual' && ESSENTIAL_TYPES.has(p.articleType) && NEUTRALS.has(p.baseColour)
      );
    case 'new-arrivals': {
      // Items flagged NEW lead, then the most recent releases; personal care sits at the end
      // so the edit stays about clothing, shoes and accessories.
      const newest = products.filter((p) => p.badge === 'NEW' || (p.releaseYear ?? 0) >= 2015);
      const rank = (p: Product) => (p.masterCategory === 'Personal Care' ? 2 : p.badge === 'NEW' ? 0 : 1);
      return [...newest].sort((a, b) => rank(a) - rank(b) || byNewest(a, b));
    }
    case 'streetwear':
      return products.filter((p) => p.usage === 'Sports' || SPORT_TYPES.has(p.articleType));
    default:
      return [];
  }
};
