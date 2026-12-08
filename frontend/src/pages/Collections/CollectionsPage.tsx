import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { ProductGrid } from '../../components/product/ProductGrid';
import { CatalogGate } from '../../components/product/CatalogStates';
import { COLLECTIONS } from '../../data/collections';
import { collectionProducts } from '../../data/collectionRules';

const PAGE_SIZE = 24;

export const CollectionsPage: React.FC = () => {
  const { slug } = useParams<{ slug?: string }>();
  const { products } = useShop();
  const [visible, setVisible] = useState(PAGE_SIZE);

  const collection = slug ? COLLECTIONS.find((c) => c.slug === slug) : undefined;
  const items = useMemo(() => (slug ? collectionProducts(slug, products) : []), [slug, products]);
  const counts = useMemo(
    () => Object.fromEntries(COLLECTIONS.map((c) => [c.slug, collectionProducts(c.slug, products).length])),
    [products]
  );

  if (slug && !collection) {
    return (
      <div className="mx-auto max-w-md px-4 py-28 text-center">
        <h1 className="font-display text-[40px] leading-none">We can&rsquo;t find that collection.</h1>
        <p className="mt-4 text-[15px] text-body">It may have ended. Here is everything that is live right now.</p>
        <Link
          to="/collections"
          className="mt-8 inline-flex min-h-12 items-center rounded-full bg-ink px-7 text-sm font-medium text-white"
        >
          See all collections
        </Link>
      </div>
    );
  }

  if (collection) {
    return (
      <div>
        <section className="relative overflow-hidden bg-paper">
          <div className="mx-auto grid max-w-[1440px] gap-8 px-4 py-10 sm:px-6 md:grid-cols-2 md:items-end md:py-16 lg:px-8">
            <div className="order-2 md:order-1">
              <nav aria-label="Breadcrumb" className="text-[13px] text-muted">
                <Link to="/" className="hover:text-ink">
                  Home
                </Link>
                <span className="mx-2" aria-hidden="true">
                  /
                </span>
                <Link to="/collections" className="hover:text-ink">
                  Collections
                </Link>
              </nav>
              <h1 className="mt-6 font-display text-[48px] leading-none sm:text-[72px]">{collection.name}</h1>
              <p className="mt-4 max-w-md text-[15px] leading-relaxed text-body">{collection.description}</p>
              {items.length > 0 && <p className="mt-6 text-sm text-ink">{items.length} styles</p>}
            </div>
            <div className="order-1 overflow-hidden rounded-2xl md:order-2">
              <img src={collection.image} alt="" className="aspect-[4/3] w-full object-cover" />
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-[1440px] px-4 pt-12 sm:px-6 lg:px-8">
          <CatalogGate>
            <ProductGrid
              products={items.slice(0, visible)}
              priorityCount={4}
              emptyMessage="This collection is being restocked. Check back soon."
            />
          </CatalogGate>
          {visible < items.length && (
            <div className="mt-12 flex justify-center">
              <button
                onClick={() => setVisible((v) => v + PAGE_SIZE)}
                className="inline-flex min-h-12 items-center rounded-full border border-line-strong px-8 text-sm font-medium transition-colors hover:border-ink"
              >
                Load more ({items.length - visible} more)
              </button>
            </div>
          )}

          <div className="mt-24 border-t border-line pt-10">
            <h2 className="text-sm font-medium text-ink">Other collections</h2>
            <ul className="mt-4 flex flex-wrap gap-3">
              {COLLECTIONS.filter((c) => c.slug !== collection.slug).map((c) => (
                <li key={c.slug}>
                  <Link
                    to={`/collections/${c.slug}`}
                    className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line px-5 text-sm hover:border-ink"
                  >
                    {c.name}
                    <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      <nav aria-label="Breadcrumb" className="text-[13px] text-muted">
        <Link to="/" className="hover:text-ink">
          Home
        </Link>
        <span className="mx-2" aria-hidden="true">
          /
        </span>
        <span className="text-ink">Collections</span>
      </nav>
      <header className="mt-6 max-w-2xl sm:mt-8">
        <h1 className="font-display text-[44px] leading-none sm:text-[64px]">Collections</h1>
        <p className="mt-3 text-[15px] text-body">Smaller edits of the store, grouped by how you will wear them.</p>
      </header>

      <div className="mt-12 space-y-16 sm:space-y-24">
        {COLLECTIONS.map((c, i) => (
          <Link
            key={c.id}
            to={`/collections/${c.slug}`}
            className="group grid items-center gap-6 md:grid-cols-12 md:gap-12"
          >
            <div className={`overflow-hidden rounded-2xl bg-paper md:col-span-7 ${i % 2 ? 'md:order-2' : ''}`}>
              <img
                src={c.image}
                alt=""
                loading={i === 0 ? 'eager' : 'lazy'}
                className="aspect-[4/3] w-full object-cover transition-transform duration-[900ms] ease-out-soft group-hover:scale-[1.03]"
              />
            </div>
            <div className="md:col-span-5">
              <p className="min-h-5 text-sm text-muted">{counts[c.slug] ? `${counts[c.slug]} styles` : ''}</p>
              <h2 className="mt-2 font-display text-[40px] leading-none sm:text-[56px]">{c.name}</h2>
              <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-body">{c.description}</p>
              <span className="mt-6 inline-flex min-h-11 items-center gap-1.5 text-sm text-ink">
                <span className="link-underline">Shop the collection</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" strokeWidth={1.5} />
              </span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
};
