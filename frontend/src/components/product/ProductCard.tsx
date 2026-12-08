import React from 'react';
import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import type { Product } from '../../types';
import { useShop } from '../../context/ShopContext';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../utils/cn';
import { badgeLabel, discountPercent, formatPrice, inStockSizes } from './productFormat';

export interface ProductCardProps {
  product: Product;
  /** Eager-load images that are visible on first paint. */
  priority?: boolean;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product, priority = false }) => {
  const { isInWishlist, toggleWishlist, addToCart, showToast } = useShop();
  const { isAuthenticated, openAuthModal } = useAuth();
  const isSaved = isInWishlist(product.id);
  const href = `/products/${product.slug}`;
  const image = product.images[0] || '/images/hero-campaign.jpg';
  const sizes = inStockSizes(product);
  const off = discountPercent(product);
  const badge = badgeLabel(product.badge);

  const quickAdd = (size: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const add = () => addToCart(product, size, product.baseColour, 1);
    if (!isAuthenticated) {
      showToast('Sign in to add this to your bag');
      openAuthModal('login', add);
      return;
    }
    add();
  };

  const onWishlist = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleWishlist(product.id);
  };

  return (
    <article className="group flex flex-col">
      <div className="relative">
        {/* Duplicate of the name link for mouse users: hidden from assistive tech, so a click must not focus it. */}
        <Link
          to={href}
          className="relative block aspect-4/5 overflow-hidden rounded-2xl bg-paper"
          tabIndex={-1}
          aria-hidden="true"
          onMouseDown={(e) => e.preventDefault()}
        >
          <img
            src={image}
            alt=""
            loading={priority ? 'eager' : 'lazy'}
            decoding="async"
            onError={(e) => {
              const img = e.currentTarget;
              if (img.dataset.fallback) return;
              img.dataset.fallback = '1';
              img.src = '/images/hero-campaign.jpg';
            }}
            className="product-photo h-full w-full object-cover object-center transition-transform duration-700 ease-out-soft group-hover:scale-[1.03]"
          />

          {badge && (
            <span
              className={cn(
                'absolute left-3 top-3 rounded-full bg-white px-2.5 py-1 text-[11px] font-medium',
                product.badge === 'SALE' ? 'text-sale' : 'text-ink',
              )}
            >
              {badge}
            </span>
          )}
        </Link>

        {/* Quick add: pick a size straight from the grid (pointer devices only). */}
        {sizes.length > 0 && (
          <div className="pointer-events-none absolute inset-x-3 bottom-3 hidden translate-y-2 opacity-0 transition-all duration-300 ease-out-soft group-hover:pointer-events-auto group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:translate-y-0 group-focus-within:opacity-100 md:block">
            <div className="rounded-xl bg-white/95 p-2 backdrop-blur">
              <p className="px-1 pb-1.5 text-[11px] text-muted">Quick add</p>
              <div className="flex flex-wrap gap-1">
                {sizes.map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={quickAdd(size)}
                    className="min-w-9 flex-1 rounded-lg px-2 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-ink hover:text-white"
                    aria-label={`Add ${product.name}, size ${size}, to bag`}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onWishlist}
          className="absolute right-1.5 top-1.5 flex h-11 w-11 items-center justify-center rounded-full text-ink"
          aria-label={isSaved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          aria-pressed={isSaved}
        >
          <span
            className={cn(
              'flex h-8 w-8 items-center justify-center rounded-full transition-colors',
              isSaved ? 'bg-ink text-white' : 'bg-white/80 hover:bg-white',
            )}
          >
            <Heart className={cn('h-4 w-4', isSaved && 'fill-current')} strokeWidth={1.75} />
          </span>
        </button>
      </div>

      <div className="flex flex-col gap-0.5 pt-3">
        <Link to={href} className="line-clamp-1 text-sm text-ink hover:underline hover:underline-offset-4">
          {product.name}
        </Link>
        <p className="line-clamp-1 text-[13px] text-muted">
          {[product.baseColour, product.articleType].filter(Boolean).join(' · ')}
        </p>
        <p className="mt-1 flex items-baseline gap-2 text-sm">
          <span className="font-medium text-ink">{formatPrice(product.basePrice)}</span>
          {off > 0 && product.compareAtPrice && (
            <>
              <span className="text-[13px] text-muted line-through">
                {formatPrice(product.compareAtPrice)}
              </span>
              <span className="text-[13px] text-sale">−{off}%</span>
            </>
          )}
        </p>
      </div>
    </article>
  );
};
