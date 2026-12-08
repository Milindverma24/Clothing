import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Heart, Star, ChevronDown } from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { useAuth } from '../../context/AuthContext';
import { ProductRail } from '../../components/product/ProductRail';
import { SectionHeading } from '../../components/ui/SectionHeading';
import { swatchFor } from '../../components/product/colorSwatch';
import {
  badgeLabel,
  discountPercent,
  formatPrice,
  LOW_STOCK_THRESHOLD,
  sizeStock,
} from '../../components/product/productFormat';
import { recordProductView } from '../../utils/shopperSignals';
import { CatalogError } from '../../components/product/CatalogStates';
import { cn } from '../../utils/cn';

export const ProductDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { products, catalogStatus, addToCart, isInWishlist, toggleWishlist, showToast } = useShop();
  const { isAuthenticated, openAuthModal } = useAuth();

  // Slugs end in the catalog id; match on it when the slug text differs (e.g. "mens" vs "men-s"),
  // and show "not found" rather than an unrelated product.
  const catalogId = slug?.match(/(?:^|-)(\d+)$/)?.[1];
  const product =
    products.find((p) => p.slug === slug) ||
    (catalogId ? products.find((p) => String(p.externalProductId ?? p.id) === catalogId) : undefined);

  const [selectedSize, setSelectedSize] = useState<string | null>(null);
  const [sizeError, setSizeError] = useState(false);
  const [activeImage, setActiveImage] = useState(0);

  useEffect(() => {
    window.scrollTo({ top: 0 });
    if (product) recordProductView(product.id);
  }, [slug, product]);

  // The size assistant can pick a size for the shopper.
  useEffect(() => {
    const onSelect = (e: Event) => {
      const size = (e as CustomEvent<{ size?: string }>).detail?.size;
      if (size) {
        setSelectedSize(size);
        setSizeError(false);
      }
    };
    window.addEventListener('clothing-select-size', onSelect);
    return () => window.removeEventListener('clothing-select-size', onSelect);
  }, []);

  const related = useMemo(() => {
    if (!product) return [];
    const others = products.filter((p) => p.id !== product.id);
    const sameType = others.filter((p) => p.articleType === product.articleType && p.gender === product.gender);
    const sameCategory = others.filter(
      (p) => p.masterCategory === product.masterCategory && p.gender === product.gender && !sameType.includes(p)
    );
    return [...sameType, ...sameCategory].slice(0, 12);
  }, [products, product]);

  if (!product && catalogStatus === 'loading') {
    return (
      <div className="mx-auto grid max-w-[1440px] gap-10 px-4 pt-14 sm:px-6 lg:grid-cols-12 lg:gap-16 lg:px-8" aria-busy="true">
        <div className="aspect-[4/5] animate-pulse rounded-2xl bg-paper lg:col-span-7" />
        <div className="space-y-4 lg:col-span-5">
          <div className="h-4 w-24 animate-pulse rounded bg-paper" />
          <div className="h-12 w-4/5 animate-pulse rounded bg-paper" />
          <div className="h-6 w-28 animate-pulse rounded bg-paper" />
          <div className="mt-10 h-12 animate-pulse rounded-xl bg-paper" />
          <div className="h-14 animate-pulse rounded-full bg-paper" />
        </div>
      </div>
    );
  }

  if (!product && catalogStatus === 'error') {
    return (
      <div className="mx-auto max-w-xl px-4 py-20">
        <CatalogError />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-md px-4 py-28 text-center">
        <h1 className="font-display text-[40px] leading-none">This piece isn&rsquo;t here.</h1>
        <p className="mt-4 text-[15px] text-body">It may have sold out or the link may be wrong.</p>
        <Link
          to="/shop"
          className="mt-8 inline-flex min-h-12 items-center rounded-full bg-ink px-7 text-sm font-medium text-white"
        >
          Back to the shop
        </Link>
      </div>
    );
  }

  const sizes = sizeStock(product);
  const allSoldOut = sizes.length > 0 && sizes.every((s) => s.stock === 0);
  const selectedStock = sizes.find((s) => s.size === selectedSize)?.stock;
  const isSaved = isInWishlist(product.id);
  const images = product.images.length > 0 ? product.images : ['/images/hero-campaign.jpg'];
  const off = discountPercent(product);
  const badge = badgeLabel(product.badge);
  const department = product.gender === 'Men' || product.gender === 'Women' ? product.gender : null;

  const withSize = (action: (size: string) => void) => () => {
    if (!selectedSize) {
      setSizeError(true);
      document.getElementById('size-picker')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (!isAuthenticated) {
      showToast('Sign in to add this to your bag');
      openAuthModal('login', () => action(selectedSize));
      return;
    }
    action(selectedSize);
  };

  const addToBag = withSize((size) => addToCart(product, size, product.baseColour, 1));
  const buyNow = withSize((size) => {
    addToCart(product, size, product.baseColour, 1);
    navigate('/checkout');
  });

  const openSizeGuide = () =>
    window.dispatchEvent(
      new CustomEvent('open-size-guide', {
        detail: {
          productId: product.id,
          gender: product.gender,
          category: product.articleType || product.subCategory,
          name: product.name,
        },
      })
    );

  const details: [string, string | undefined][] = [
    ['Product type', product.articleType],
    ['Category', [product.masterCategory, product.subCategory].filter(Boolean).join(' / ')],
    ['Colour', product.baseColour],
    ['For', product.gender],
    ['Occasion', product.usage],
    ['Season', product.season],
  ];

  return (
    <div className="mx-auto max-w-[1440px] px-4 pb-28 pt-6 sm:px-6 sm:pt-8 lg:px-8 lg:pb-8">
      <nav aria-label="Breadcrumb" className="text-[13px] text-muted">
        <ol className="flex flex-wrap items-center gap-2">
          <li>
            <Link to="/" className="hover:text-ink">
              Home
            </Link>
          </li>
          {department && (
            <>
              <li aria-hidden="true">/</li>
              <li>
                <Link to={`/shop/${department.toLowerCase()}`} className="hover:text-ink">
                  {department}
                </Link>
              </li>
            </>
          )}
          <li aria-hidden="true">/</li>
          <li>
            <Link to={`/shop?type=${encodeURIComponent(product.articleType)}`} className="hover:text-ink">
              {product.articleType}
            </Link>
          </li>
        </ol>
      </nav>

      <div className="mt-6 grid gap-10 lg:mt-8 lg:grid-cols-12 lg:gap-16">
        {/* Gallery */}
        <div className="lg:col-span-7">
          <div className="lg:sticky lg:top-24">
            <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-paper">
              <img
                src={images[activeImage] ?? images[0]}
                alt={product.name}
                fetchPriority="high"
                className="product-photo h-full w-full object-contain object-center"
              />
              {badge && (
                <span
                  className={cn(
                    'absolute left-4 top-4 rounded-full bg-white px-3 py-1 text-xs font-medium',
                    product.badge === 'SALE' ? 'text-sale' : 'text-ink'
                  )}
                >
                  {badge}
                </span>
              )}
            </div>
            {images.length > 1 && (
              <div className="mt-3 flex gap-3">
                {images.map((img, i) => (
                  <button
                    key={img}
                    onClick={() => setActiveImage(i)}
                    aria-label={`Show image ${i + 1}`}
                    aria-pressed={activeImage === i}
                    className={cn(
                      'h-24 w-20 overflow-hidden rounded-xl bg-paper ring-offset-2 transition',
                      activeImage === i ? 'ring-1 ring-ink' : 'opacity-70 hover:opacity-100'
                    )}
                  >
                    <img src={img} alt="" className="product-photo h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Buy box */}
        <div className="lg:col-span-5 lg:pt-2">
          <p className="text-sm text-body">
            {product.articleType}
            {department ? ` · ${department}` : ''}
          </p>
          <h1 className="mt-2 font-display text-[36px] leading-[1.05] text-ink sm:text-[44px]">{product.name}</h1>

          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="flex items-baseline gap-2.5">
              <span className="text-xl font-medium text-ink">{formatPrice(product.basePrice)}</span>
              {off > 0 && product.compareAtPrice && (
                <>
                  <span className="text-[15px] text-muted line-through">{formatPrice(product.compareAtPrice)}</span>
                  <span className="text-[15px] text-sale">{off}% off</span>
                </>
              )}
            </p>
            {product.rating && product.reviewCount ? (
              <p className="flex items-center gap-1.5 text-sm text-body">
                <Star className="h-4 w-4 fill-ink text-ink" aria-hidden="true" />
                <span className="text-ink">{product.rating.toFixed(1)}</span>
                <span>
                  ({product.reviewCount} {product.reviewCount === 1 ? 'review' : 'reviews'})
                </span>
              </p>
            ) : null}
          </div>
          <p className="mt-1 text-[13px] text-muted">Price includes taxes</p>

          {/* Colour */}
          <div className="mt-8">
            <p className="text-sm text-ink">
              Colour <span className="text-body">{product.baseColour}</span>
            </p>
            <span
              className="mt-3 block h-8 w-8 rounded-full border border-black/10 ring-1 ring-ink ring-offset-2"
              style={{ background: swatchFor(product.baseColour) }}
              aria-hidden="true"
            />
          </div>

          {/* Size */}
          {sizes.length > 0 && (
            <fieldset id="size-picker" className="mt-8" aria-describedby={sizeError ? 'size-error' : undefined}>
              <div className="flex items-center justify-between">
                <legend className="text-sm text-ink">
                  Size {selectedSize && <span className="text-body">{selectedSize}</span>}
                </legend>
                <button
                  type="button"
                  onClick={openSizeGuide}
                  className="min-h-11 text-sm text-body underline underline-offset-4 hover:text-ink"
                >
                  Size guide
                </button>
              </div>
              <div className="mt-2 grid grid-cols-5 gap-2">
                {sizes.map(({ size, stock }) => {
                  const soldOut = stock === 0;
                  const selected = selectedSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      disabled={soldOut}
                      aria-pressed={selected}
                      aria-label={soldOut ? `${size}, sold out` : size}
                      onClick={() => {
                        setSelectedSize(size);
                        setSizeError(false);
                        window.dispatchEvent(new CustomEvent('clothing-size-selected', { detail: { size, product } }));
                      }}
                      className={cn(
                        'min-h-12 rounded-xl border text-sm transition-colors',
                        selected && 'border-ink bg-ink text-white',
                        !selected && !soldOut && 'border-line-strong text-ink hover:border-ink',
                        soldOut && 'cursor-not-allowed border-line text-muted line-through'
                      )}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 min-h-5 text-[13px]" aria-live="polite">
                {sizeError ? (
                  <p id="size-error" className="text-sale">
                    Choose a size first.
                  </p>
                ) : selectedStock !== undefined && selectedStock > 0 && selectedStock <= LOW_STOCK_THRESHOLD ? (
                  <p className="text-[#a15c00]">Only {selectedStock} left in this size.</p>
                ) : null}
              </div>
            </fieldset>
          )}

          {/* Actions */}
          <div className="mt-4 flex gap-2">
            <button
              onClick={addToBag}
              disabled={allSoldOut}
              className="min-h-14 flex-1 rounded-full bg-ink text-[15px] font-medium text-white transition-colors hover:bg-[#2a2a2a] disabled:cursor-not-allowed disabled:bg-muted"
            >
              {allSoldOut ? 'Out of stock' : 'Add to bag'}
            </button>
            <button
              onClick={() => toggleWishlist(product.id)}
              aria-pressed={isSaved}
              aria-label={isSaved ? 'Remove from wishlist' : 'Save to wishlist'}
              className={cn(
                'flex h-14 w-14 shrink-0 items-center justify-center rounded-full border transition-colors',
                isSaved ? 'border-ink bg-ink text-white' : 'border-line-strong text-ink hover:border-ink'
              )}
            >
              <Heart className={cn('h-5 w-5', isSaved && 'fill-current')} strokeWidth={1.5} />
            </button>
          </div>
          {!allSoldOut && (
            <button
              onClick={buyNow}
              className="mt-2 min-h-12 w-full rounded-full border border-line-strong text-sm font-medium text-ink transition-colors hover:border-ink"
            >
              Buy now
            </button>
          )}

          <ul className="mt-8 space-y-2 rounded-2xl bg-paper p-5 text-sm text-body">
            <li>
              <span className="text-ink">Delivery.</span> Free on orders over ₹1,499, otherwise ₹99. Usually arrives within 4
              days.
            </li>
            <li>
              <span className="text-ink">Returns.</span> Return within 14 days of delivery from your orders page.
            </li>
          </ul>

          {/* Details */}
          <div className="mt-8 border-t border-line">
            <Disclosure title="Description" defaultOpen>
              <p className="leading-relaxed">{product.description}</p>
            </Disclosure>
            <Disclosure title="Product details">
              <dl className="grid grid-cols-[120px_1fr] gap-y-2">
                {details
                  .filter(([, v]) => v)
                  .map(([k, v]) => (
                    <React.Fragment key={k}>
                      <dt className="text-muted">{k}</dt>
                      <dd className="text-ink">{v}</dd>
                    </React.Fragment>
                  ))}
              </dl>
            </Disclosure>
            <Disclosure title="Need help?">
              <p>
                Not sure about the fit?{' '}
                <button type="button" onClick={openSizeGuide} className="text-ink underline underline-offset-4">
                  Ask Nova for a size
                </button>
                , or{' '}
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('open-nova-assistant'))}
                  className="text-ink underline underline-offset-4"
                >
                  ask anything else
                </button>
                .
              </p>
            </Disclosure>
          </div>
        </div>
      </div>

      {related.length > 0 && (
        <section className="mt-24 sm:mt-32" aria-label="You may also like">
          <SectionHeading
            title="You may also like"
            link={{ to: `/shop?type=${encodeURIComponent(product.articleType)}`, label: `More ${product.articleType.toLowerCase()}` }}
          />
          <ProductRail products={related} label="You may also like" />
        </section>
      )}

      {/* Mobile buy bar */}
      {!allSoldOut && (
        <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t border-line bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] text-body">{selectedSize ? `Size ${selectedSize}` : 'Choose a size'}</p>
            <p className="text-base font-medium text-ink">{formatPrice(product.basePrice)}</p>
          </div>
          <button onClick={addToBag} className="min-h-12 rounded-full bg-ink px-7 text-sm font-medium text-white">
            Add to bag
          </button>
        </div>
      )}
    </div>
  );
};

const Disclosure: React.FC<{ title: string; defaultOpen?: boolean; children: React.ReactNode }> = ({
  title,
  defaultOpen,
  children,
}) => (
  <details className="group border-b border-line" open={defaultOpen}>
    <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between text-sm text-ink [&::-webkit-details-marker]:hidden">
      {title}
      <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" strokeWidth={1.5} />
    </summary>
    <div className="pb-5 text-sm text-body">{children}</div>
  </details>
);
