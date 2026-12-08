import React, { useState } from 'react';
import { Check, Heart, ShoppingBag } from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { formatInr } from '../../utils/orderStatus';
import { type ChatProduct, discountPercent, handleImageError, productImage, storefrontId } from './chatProduct';

interface ChatProductCardProps {
  product: ChatProduct;
  /** Why this product is shown, e.g. "Because you viewed …". */
  reason?: string;
  /** Narrow card for horizontal rails: no quick add. */
  compact?: boolean;
  onOpen: (product: ChatProduct) => void;
}

const BADGE_LABEL: Record<string, string> = {
  NEW: 'New',
  SALE: 'Sale',
  BESTSELLER: 'Bestseller',
  LIMITED: 'Limited',
  'LOW STOCK': 'Low stock',
};

/** Catalog product tile for the assistant: image, price, live sizes, save and quick add. */
export const ChatProductCard: React.FC<ChatProductCardProps> = ({ product, reason, compact = false, onOpen }) => {
  const { products, addToCart, toggleWishlist, isInWishlist } = useShop();
  const [picking, setPicking] = useState(false);
  const [added, setAdded] = useState<string | null>(null);

  const sid = storefrontId(product);
  const saved = isInWishlist(sid);
  const discount = discountPercent(product);
  const sizes = product.availableSizes || [];
  const shopProduct = products.find((p) => p.slug === product.slug || String(p.id) === String(sid));
  const soldOut = product.inventory === 0;
  const badge = product.badge ? BADGE_LABEL[product.badge.toUpperCase()] : null;

  const addSize = (size: string) => {
    if (!shopProduct) return;
    addToCart(shopProduct, size, shopProduct.baseColour || product.baseColour || 'Black', 1);
    setPicking(false);
    setAdded(size);
    window.setTimeout(() => setAdded(null), 2200);
  };

  return (
    <article
      className={`group relative flex flex-col bg-white rounded-xl border border-[var(--brand-border)] overflow-hidden transition-colors hover:border-[var(--brand-border-strong)] ${
        compact ? 'w-36 flex-shrink-0' : ''
      }`}
    >
      <button
        type="button"
        onClick={() => onOpen(product)}
        className="relative block w-full aspect-[4/5] bg-[var(--brand-canvas-soft)] overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-inset"
        aria-label={`View ${product.name}`}
      >
        <img
          src={productImage(product)}
          alt={product.name}
          loading="lazy"
          onError={handleImageError(product)}
          className="w-full h-full object-cover object-center motion-safe:transition-transform motion-safe:duration-300 group-hover:scale-[1.03]"
        />
        <span className="absolute top-2 left-2 flex flex-col items-start gap-1">
          {badge && (
            <span className="bg-white text-black text-[9px] font-bold uppercase tracking-[0.08em] px-1.5 py-0.5 rounded-sm">
              {badge}
            </span>
          )}
          {discount && (
            <span className="bg-black text-white text-[9px] font-bold uppercase tracking-[0.08em] px-1.5 py-0.5 rounded-sm">
              {discount}% off
            </span>
          )}
        </span>
        {soldOut && (
          <span className="absolute inset-x-0 bottom-0 bg-white/90 text-[10px] font-bold uppercase tracking-[0.12em] text-center py-1">
            Out of stock
          </span>
        )}
      </button>

      <button
        type="button"
        onClick={() => toggleWishlist(sid)}
        aria-pressed={saved}
        aria-label={saved ? `Remove ${product.name} from saved items` : `Save ${product.name}`}
        className="absolute top-1.5 right-1.5 w-8 h-8 rounded-full bg-white/90 hover:bg-white flex items-center justify-center text-black transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black"
      >
        <Heart className={`w-4 h-4 ${saved ? 'fill-black' : ''}`} strokeWidth={1.75} />
      </button>

      <div className="flex flex-col flex-1 p-2.5 gap-1">
        <button
          type="button"
          onClick={() => onOpen(product)}
          className="text-left text-[12px] leading-snug font-medium text-black line-clamp-2 hover:underline underline-offset-2 focus-visible:outline-none focus-visible:underline"
        >
          {product.name}
        </button>

        <p className="flex items-baseline gap-1.5 tabular-nums">
          {product.basePrice != null && <span className="text-[13px] font-bold text-black">{formatInr(product.basePrice)}</span>}
          {discount && product.compareAtPrice && (
            <span className="text-[11px] text-[var(--brand-muted)] line-through">{formatInr(product.compareAtPrice)}</span>
          )}
        </p>

        {!compact && (product.baseColour || sizes.length > 0) && (
          <p className="text-[11px] text-[var(--brand-body)] truncate">
            {[
              product.baseColour,
              sizes.length === 0 ? null : sizes.length <= 3 ? sizes.join(' ') : `${sizes[0]}–${sizes[sizes.length - 1]}`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        )}

        {reason && <p className="text-[11px] text-[var(--brand-muted)] line-clamp-1" title={reason}>{reason}</p>}

        {!compact && shopProduct && !soldOut && (
          <div className="mt-auto pt-1.5">
            {added ? (
              <p role="status" className="h-8 flex items-center justify-center gap-1 text-[11px] font-semibold text-black">
                <Check className="w-3.5 h-3.5" strokeWidth={2} /> Added, size {added}
              </p>
            ) : picking ? (
              <div className="space-y-1">
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--brand-muted)]">Select size</p>
                <div className="flex flex-wrap gap-1" role="group" aria-label={`Sizes for ${product.name}`}>
                  {(sizes.length ? sizes : ['S', 'M', 'L', 'XL']).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => addSize(s)}
                      className="min-w-8 h-8 px-1.5 rounded-full border border-[var(--brand-border-strong)] text-[11px] font-semibold hover:bg-black hover:text-white hover:border-black transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setPicking(true)}
                className="w-full h-8 rounded-full bg-black text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 hover:bg-[var(--brand-primary-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2"
              >
                <ShoppingBag className="w-3.5 h-3.5" strokeWidth={1.75} /> Add to bag
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
};

/** Two-column grid of product tiles. */
export const ChatProductGrid: React.FC<{
  products: { product: ChatProduct; reason?: string }[];
  onOpen: (product: ChatProduct) => void;
}> = ({ products, onOpen }) => (
  <div className="grid grid-cols-2 gap-2">
    {products.map(({ product, reason }) => (
      <ChatProductCard key={String(product.id)} product={product} reason={reason} onOpen={onOpen} />
    ))}
  </div>
);

/** Placeholder tiles while products load. */
export const ChatProductSkeleton: React.FC<{ count?: number; compact?: boolean }> = ({ count = 4, compact = false }) => (
  <div className={compact ? 'flex gap-2 overflow-hidden' : 'grid grid-cols-2 gap-2'} aria-hidden="true">
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className={`rounded-xl border border-[var(--brand-border)] overflow-hidden ${compact ? 'w-36 flex-shrink-0' : ''}`}>
        <div className="aspect-[4/5] bg-[var(--brand-canvas-soft)] motion-safe:animate-pulse" />
        <div className="p-2.5 space-y-1.5">
          <div className="h-2.5 w-4/5 bg-[var(--brand-canvas-soft)] rounded motion-safe:animate-pulse" />
          <div className="h-2.5 w-1/3 bg-[var(--brand-canvas-soft)] rounded motion-safe:animate-pulse" />
        </div>
      </div>
    ))}
  </div>
);
