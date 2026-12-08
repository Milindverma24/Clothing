import React, { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { useAuth } from '../../context/AuthContext';
import { ProductGrid } from '../../components/product/ProductGrid';
import { ProductRail } from '../../components/product/ProductRail';
import { CatalogGate, ProductGridSkeleton } from '../../components/product/CatalogStates';
import { SectionHeading } from '../../components/ui/SectionHeading';
import { HeroCarousel } from '../../components/home/HeroCarousel';
import { COLLECTIONS } from '../../data/collections';
import { collectionProducts } from '../../data/collectionRules';
import { updatePreferencesApi } from '../../services/authApi';
import { cn } from '../../utils/cn';
import { useScrollReveal } from '../../hooks/useScrollReveal';

/** Stagger position for a [data-reveal] item in a row. */
const revealAt = (i: number) => ({ '--reveal-i': i }) as React.CSSProperties;

const container = 'mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8';

/** Product types shown in the "Shop by category" row, in display order. */
const CATEGORY_TILES = [
  { type: 'Shirts', label: 'Shirts' },
  { type: 'Tshirts', label: 'T-shirts' },
  { type: 'Tops', label: 'Tops' },
  { type: 'Kurtas', label: 'Kurtas' },
  { type: 'Casual Shoes', label: 'Casual shoes' },
  { type: 'Sports Shoes', label: 'Sports shoes' },
  { type: 'Watches', label: 'Watches' },
  { type: 'Handbags', label: 'Handbags' },
];

const NEW_IN_TABS = [
  { id: 'all', label: 'All' },
  { id: 'Apparel', label: 'Clothing' },
  { id: 'Footwear', label: 'Footwear' },
  { id: 'Accessories', label: 'Accessories' },
] as const;
type NewInTab = (typeof NEW_IN_TABS)[number]['id'];

export const HomePage: React.FC = () => {
  const { products } = useShop();
  const [tab, setTab] = useState<NewInTab>('all');
  const pageRef = useRef<HTMLDivElement>(null);
  useScrollReveal(pageRef);

  const categories = useMemo(
    () =>
      CATEGORY_TILES.map((c) => {
        const items = products.filter((p) => p.articleType === c.type);
        return { ...c, count: items.length, image: items[0]?.images[0] };
      }).filter((c) => c.count > 0 && c.image),
    [products]
  );

  const newIn = useMemo(() => {
    const list = collectionProducts('new-arrivals', products);
    return (tab === 'all' ? list : list.filter((p) => p.masterCategory === tab)).slice(0, 8);
  }, [products, tab]);

  const bestSellers = useMemo(() => {
    const flagged = products.filter((p) => p.badge === 'BESTSELLER');
    return flagged.slice(0, 12);
  }, [products]);

  const onSale = useMemo(() => products.filter((p) => p.badge === 'SALE').length, [products]);

  return (
    <div ref={pageRef} className="bg-white text-ink">
      <HeroCarousel />

      {/* Shop by category */}
      <section className={cn(container, 'pt-16 sm:pt-24')} aria-labelledby="home-categories">
        <div data-reveal className="mb-8 flex items-end justify-between gap-4">
          <h2 id="home-categories" className="font-display text-[34px] leading-none sm:text-[44px]">
            Shop by category
          </h2>
          <Link to="/shop" className="group hidden min-h-11 items-center gap-1.5 text-sm sm:inline-flex">
            <span className="link-underline">Everything</span>
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" strokeWidth={1.5} />
          </Link>
        </div>
        <ul className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-4 sm:gap-5 sm:overflow-visible sm:px-0 lg:grid-cols-8">
          {categories.length === 0 &&
            CATEGORY_TILES.map((c) => (
              <li key={c.type} className="w-[38%] shrink-0 sm:w-auto" aria-hidden="true">
                <div className="aspect-square animate-pulse rounded-2xl bg-paper" />
                <div className="mt-3 h-4 w-2/3 animate-pulse rounded bg-paper" />
              </li>
            ))}
          {categories.map((c, i) => (
            <li key={c.type} data-reveal style={revealAt(i)} className="w-[38%] shrink-0 snap-start sm:w-auto">
              <Link to={`/shop?type=${encodeURIComponent(c.type)}`} className="group block">
                <div className="aspect-square overflow-hidden rounded-2xl bg-paper">
                  <img
                    src={c.image}
                    alt=""
                    loading="lazy"
                    className="product-photo h-full w-full object-cover object-top transition-transform duration-700 ease-out-soft group-hover:scale-[1.04]"
                  />
                </div>
                <p className="mt-3 text-sm text-ink">{c.label}</p>
                <p className="text-[13px] text-muted">{c.count} styles</p>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* Men / Women / Accessories */}
      <section className={cn(container, 'pt-20 sm:pt-28')} aria-label="Departments">
        <div className="grid gap-x-5 gap-y-10 md:grid-cols-3">
          {[
            {
              to: '/shop/men',
              image: '/images/category-men.jpg',
              title: 'Men',
              body: 'Shirts, T-shirts, jeans, shoes and watches.',
              cta: 'Shop men',
            },
            {
              to: '/shop/women',
              image: '/images/category-women.jpg',
              title: 'Women',
              body: 'Tops, kurtas, dresses, flats, heels and handbags.',
              cta: 'Shop women',
            },
            {
              to: '/shop?category=Accessories',
              image: '/images/category-accessories.jpg',
              title: 'Accessories',
              body: 'Watches, bags, belts, wallets and sunglasses.',
              cta: 'Shop accessories',
            },
          ].map((d, i) => (
            <Link key={d.to} to={d.to} data-reveal style={revealAt(i * 2)} className={cn('group block', i === 1 && 'md:mt-16')}>
              <div className="aspect-[4/5] overflow-hidden rounded-2xl bg-paper">
                <img
                  src={d.image}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-[900ms] ease-out-soft group-hover:scale-[1.03]"
                />
              </div>
              <div className="mt-5 flex items-start justify-between gap-4">
                <div>
                  <h3 className="font-display text-[32px] leading-none">{d.title}</h3>
                  <p className="mt-2 text-sm text-body">{d.body}</p>
                </div>
                <span className="mt-1 inline-flex shrink-0 items-center gap-1.5 text-sm">
                  <span className="link-underline">{d.cta}</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" strokeWidth={1.5} />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* New in */}
      <section className={cn(container, 'pt-20 sm:pt-28')} aria-labelledby="home-new-in">
        <div data-reveal className="mb-8 flex flex-col gap-5 sm:mb-10 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="home-new-in" className="font-display text-[34px] leading-none sm:text-[44px]">
              New in
            </h2>
            <p className="mt-2 text-[15px] text-body">The latest additions, newest first.</p>
          </div>
          <div role="tablist" aria-label="Filter new arrivals" className="no-scrollbar -mx-4 flex gap-6 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            {NEW_IN_TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  'relative min-h-11 whitespace-nowrap text-sm transition-colors',
                  tab === t.id
                    ? 'text-ink after:absolute after:inset-x-0 after:bottom-1.5 after:h-px after:bg-ink'
                    : 'text-muted hover:text-ink'
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <div data-reveal>
          <CatalogGate skeleton={<ProductGridSkeleton count={8} />}>
            <ProductGrid products={newIn} emptyMessage="Nothing new in this category yet." />
          </CatalogGate>
        </div>
        <div data-reveal className="mt-12 flex justify-center">
          <Link
            to="/collections/new-arrivals"
            className="inline-flex min-h-12 items-center rounded-full border border-line-strong px-7 text-sm font-medium transition-colors hover:border-ink"
          >
            See everything new
          </Link>
        </div>
      </section>

      {/* Editorial band */}
      <section className="mt-20 bg-paper sm:mt-28" aria-labelledby="home-editorial">
        <div className={cn(container, 'grid items-center gap-10 py-16 md:grid-cols-12 md:gap-12 md:py-24')}>
          <div data-reveal className="overflow-hidden rounded-2xl md:col-span-7">
            <img
              src="/images/editorial-architectural.jpg"
              alt="Two people in dark coats walking through a concrete courtyard"
              loading="lazy"
              className="aspect-[16/11] h-full w-full object-cover"
            />
          </div>
          <div data-reveal style={revealAt(3)} className="md:col-span-5 md:pl-6">
            <p className="text-sm text-body">How we put a wardrobe together</p>
            <h2 id="home-editorial" className="mt-3 font-display text-[40px] leading-[1.02] sm:text-[56px]">
              Start with a few good pieces.
            </h2>
            <p className="mt-5 max-w-md text-[15px] leading-relaxed text-body">
              A shirt that fits, jeans you can wear three days in a row, shoes you can walk in all day. Get those
              right and the rest of the wardrobe gets easier.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/collections/essentials"
                className="inline-flex min-h-12 items-center rounded-full bg-ink px-7 text-sm font-medium text-white transition-colors hover:bg-[#2a2a2a]"
              >
                Shop the essentials
              </Link>
              <button
                type="button"
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent('open-nova-assistant', { detail: { message: 'Help me build a capsule wardrobe' } })
                  )
                }
                className="inline-flex min-h-12 items-center rounded-full border border-ink/25 px-7 text-sm font-medium transition-colors hover:border-ink"
              >
                Ask Nova for ideas
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Best sellers */}
      {bestSellers.length > 0 && (
        <section data-reveal className={cn(container, 'pt-20 sm:pt-28')} aria-label="Best sellers">
          <SectionHeading
            title="Best sellers"
            intro="What other shoppers keep coming back for."
            link={{ to: '/shop?sort=best_selling', label: 'Shop best sellers' }}
          />
          <ProductRail products={bestSellers} label="Best sellers" />
        </section>
      )}

      {/* Collections */}
      <section className={cn(container, 'pt-20 sm:pt-28')} aria-label="Collections">
        <div data-reveal>
          <SectionHeading title="Collections" link={{ to: '/collections', label: 'All collections' }} />
        </div>
        <div className="grid gap-x-5 gap-y-10 md:grid-cols-3">
          {COLLECTIONS.map((c, i) => (
            <Link key={c.id} to={`/collections/${c.slug}`} data-reveal style={revealAt(i)} className="group block">
              <div className="aspect-[6/5] overflow-hidden rounded-2xl bg-paper">
                <img
                  src={c.image}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-[900ms] ease-out-soft group-hover:scale-[1.03]"
                />
              </div>
              <h3 className="mt-4 text-base text-ink">{c.name}</h3>
              <p className="mt-1 text-sm text-body">{c.tagline}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Sale strip */}
      {onSale > 0 && (
        <section data-reveal className={cn(container, 'pt-20 sm:pt-28')}>
          <Link
            to="/shop/sale"
            className="group flex flex-col gap-4 rounded-2xl bg-ink px-6 py-10 text-white sm:flex-row sm:items-center sm:justify-between sm:px-12 sm:py-14"
          >
            <div>
              <p className="text-sm text-white/70">Sale</p>
              <p className="mt-2 font-display text-[36px] leading-none sm:text-[52px]">{onSale} pieces, reduced.</p>
            </div>
            <span className="inline-flex min-h-12 w-fit items-center gap-2 rounded-full bg-white px-7 text-sm font-medium text-ink">
              Shop the sale
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" strokeWidth={1.5} />
            </span>
          </Link>
        </section>
      )}

      {/* Service */}
      <section className={cn(container, 'pt-20 sm:pt-28')} aria-label="Shopping with Nova">
        <div className="grid gap-8 border-t border-line pt-10 sm:grid-cols-3">
          {[
            {
              title: 'Delivery',
              body: 'Free on orders over ₹1,499. A flat ₹99 below that.',
            },
            {
              title: 'Returns',
              body: 'Changed your mind? Start a return from your orders within 14 days of delivery.',
              link: { to: '/account/orders', label: 'Your orders' },
            },
            {
              title: 'Help',
              body: 'Nova can check an order, suggest a size or find something specific.',
              ask: true,
            },
          ].map((s, i) => (
            <div key={s.title} data-reveal style={revealAt(i)}>
              <h3 className="text-sm font-medium text-ink">{s.title}</h3>
              <p className="mt-2 max-w-xs text-sm leading-relaxed text-body">{s.body}</p>
              {s.link && (
                <Link to={s.link.to} className="mt-3 inline-flex min-h-11 items-center text-sm text-ink">
                  <span className="link-underline">{s.link.label}</span>
                </Link>
              )}
              {s.ask && (
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('open-nova-assistant'))}
                  className="mt-3 inline-flex min-h-11 items-center text-sm text-ink"
                >
                  <span className="link-underline">Ask Nova</span>
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      <NewsletterSignup />
    </div>
  );
};

/**
 * Newsletter: signed-in shoppers switch the real newsletter preference on their account;
 * guests are asked to create an account, since there is no anonymous mailing list.
 */
const NewsletterSignup: React.FC = () => {
  const { user, isAuthenticated, openAuthModal, refreshUser } = useAuth();
  const { showToast } = useShop();
  const [saving, setSaving] = useState(false);
  const subscribed = Boolean(isAuthenticated && user?.preferences?.newsletter);

  const subscribe = async () => {
    if (!isAuthenticated) {
      openAuthModal('register');
      return;
    }
    setSaving(true);
    try {
      await updatePreferencesApi({ newsletter: true });
      await refreshUser();
      showToast('You are subscribed to the newsletter');
    } catch {
      showToast('We could not update your preferences. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className={cn(container, 'pt-20 sm:pt-28')} aria-labelledby="home-newsletter">
      <div data-reveal className="grid gap-6 rounded-2xl bg-paper px-6 py-10 sm:px-12 sm:py-14 md:grid-cols-2 md:items-center">
        <div>
          <h2 id="home-newsletter" className="font-display text-[34px] leading-[1.05] sm:text-[44px]">
            {subscribed ? 'You are on the list.' : 'Hear about new pieces first.'}
          </h2>
          <p className="mt-3 max-w-md text-[15px] text-body">
            {subscribed
              ? 'We will email you about new arrivals and store news. Change this any time in your account.'
              : 'An occasional email about new arrivals and store news. Unsubscribe from your account settings whenever you like.'}
          </p>
        </div>
        <div className="md:justify-self-end">
          {subscribed ? (
            <Link
              to="/account/settings"
              className="inline-flex min-h-12 items-center rounded-full border border-line-strong bg-white px-7 text-sm font-medium transition-colors hover:border-ink"
            >
              Email preferences
            </Link>
          ) : (
            <button
              type="button"
              onClick={subscribe}
              disabled={saving}
              className="inline-flex min-h-12 items-center rounded-full bg-ink px-7 text-sm font-medium text-white transition-colors hover:bg-[#2a2a2a] disabled:opacity-60"
            >
              {saving ? 'Subscribing…' : isAuthenticated ? 'Subscribe' : 'Create an account to subscribe'}
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
