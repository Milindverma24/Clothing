import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import type { Product } from '../../types';
import { useShop } from '../../context/ShopContext';
import { useAuth } from '../../context/AuthContext';
import { discountPercent, formatPrice, inStockSizes } from '../../components/product/productFormat';
import { cn } from '../../utils/cn';
import { CatalogGate } from '../../components/product/CatalogStates';

export const WishlistPage: React.FC = () => {
  const { wishlist, products } = useShop();
  const { isAuthenticated, openAuthModal } = useAuth();
  const saved = products.filter((p) => wishlist.includes(p.id));

  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-md px-4 py-28 text-center">
        <h1 className="font-display text-[40px] leading-none">Your wishlist</h1>
        <p className="mt-4 text-[15px] text-body">Sign in to save pieces and find them again on any device.</p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <button
            onClick={() => openAuthModal('login')}
            className="min-h-12 rounded-full bg-ink px-7 text-sm font-medium text-white hover:bg-[#2a2a2a]"
          >
            Sign in
          </button>
          <button
            onClick={() => openAuthModal('register')}
            className="min-h-12 rounded-full border border-line-strong px-7 text-sm font-medium hover:border-ink"
          >
            Create an account
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 pb-8 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      <nav aria-label="Breadcrumb" className="text-[13px] text-muted">
        <Link to="/" className="hover:text-ink">
          Home
        </Link>
        <span className="mx-2" aria-hidden="true">
          /
        </span>
        <span className="text-ink">Wishlist</span>
      </nav>
      <header className="mt-6 flex items-end justify-between gap-4 border-b border-line pb-8 sm:mt-8">
        <div>
          <h1 className="font-display text-[44px] leading-none sm:text-[64px]">Wishlist</h1>
          <p className="mt-3 text-[15px] text-body">
            {wishlist.length === 0
              ? 'Nothing saved yet.'
              : `${wishlist.length} saved ${wishlist.length === 1 ? 'piece' : 'pieces'}`}
          </p>
        </div>
      </header>

      <div className="mt-10">
        <CatalogGate>
          {saved.length === 0 ? (
            <div className="mx-auto max-w-md py-14 text-center">
              <h2 className="font-display text-[32px] leading-none">Your wishlist is empty.</h2>
              <p className="mt-3 text-sm text-body">Tap the heart on any piece to save it here for later.</p>
              <Link
                to="/shop"
                className="mt-8 inline-flex min-h-12 items-center rounded-full bg-ink px-7 text-sm font-medium text-white hover:bg-[#2a2a2a]"
              >
                Explore products
              </Link>
            </div>
          ) : (
            <ul className="grid grid-cols-2 gap-x-3 gap-y-10 sm:gap-x-5 md:grid-cols-3 xl:grid-cols-4">
              {saved.map((p) => (
                <li key={p.id}>
                  <WishlistItem product={p} />
                </li>
              ))}
            </ul>
          )}
        </CatalogGate>
      </div>
    </div>
  );
};

const WishlistItem: React.FC<{ product: Product }> = ({ product }) => {
  const { toggleWishlist, addToCart } = useShop();
  const sizes = inStockSizes(product);
  const [size, setSize] = useState<string>('');
  const off = discountPercent(product);
  const href = `/products/${product.slug}`;

  const moveToBag = () => {
    if (!size) return;
    addToCart(product, size, product.baseColour, 1);
    toggleWishlist(product.id);
  };

  return (
    <article className="flex h-full flex-col">
      <div className="relative">
        <Link
          to={href}
          tabIndex={-1}
          aria-hidden="true"
          // Hidden duplicate of the name link: a click must not move focus onto it.
          onMouseDown={(e) => e.preventDefault()}
          className="block aspect-[4/5] overflow-hidden rounded-2xl bg-paper"
        >
          <img src={product.images[0]} alt="" loading="lazy" className="product-photo h-full w-full object-cover" />
        </Link>
        <button
          onClick={() => toggleWishlist(product.id)}
          className="absolute right-1.5 top-1.5 flex h-11 w-11 items-center justify-center"
          aria-label={`Remove ${product.name} from wishlist`}
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-ink hover:bg-white">
            <X className="h-4 w-4" strokeWidth={1.75} />
          </span>
        </button>
      </div>
      <Link to={href} className="mt-3 line-clamp-1 text-sm text-ink hover:underline hover:underline-offset-4">
        {product.name}
      </Link>
      <p className="text-[13px] text-muted">{product.baseColour}</p>
      <p className="mt-1 flex items-baseline gap-2 text-sm">
        <span className="font-medium">{formatPrice(product.basePrice)}</span>
        {off > 0 && product.compareAtPrice && (
          <span className="text-[13px] text-muted line-through">{formatPrice(product.compareAtPrice)}</span>
        )}
      </p>

      {sizes.length === 0 ? (
        <p className="mt-3 text-[13px] text-muted">Out of stock</p>
      ) : (
        <div className="mt-3 flex gap-2">
          <label className="sr-only" htmlFor={`size-${product.id}`}>
            Size for {product.name}
          </label>
          <select
            id={`size-${product.id}`}
            value={size}
            onChange={(e) => setSize(e.target.value)}
            className="min-h-11 min-w-0 flex-1 rounded-full border border-line-strong bg-white px-3 text-[13px] focus:border-ink focus:outline-none"
          >
            <option value="">Size</option>
            {sizes.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <button
            onClick={moveToBag}
            disabled={!size}
            className={cn(
              'min-h-11 flex-[1.4] rounded-full px-3 text-[13px] font-medium transition-colors',
              size ? 'bg-ink text-white hover:bg-[#2a2a2a]' : 'cursor-not-allowed bg-paper text-muted',
            )}
          >
            Move to bag
          </button>
        </div>
      )}
    </article>
  );
};
