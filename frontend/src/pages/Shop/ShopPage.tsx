import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ChevronDown, SlidersHorizontal, X } from 'lucide-react';
import type { Product } from '../../types';
import { useShop } from '../../context/ShopContext';
import { ProductGrid } from '../../components/product/ProductGrid';
import { swatchFor } from '../../components/product/colorSwatch';
import { CatalogGate, ProductGridSkeleton } from '../../components/product/CatalogStates';
import { cn } from '../../utils/cn';

const PAGE_SIZE = 24;

const SORTS = [
  { id: 'recommended', label: 'Recommended' },
  { id: 'newest', label: 'Newest' },
  { id: 'best_selling', label: 'Best selling' },
  { id: 'rating', label: 'Top rated' },
  { id: 'price_asc', label: 'Price, low to high' },
  { id: 'price_desc', label: 'Price, high to low' },
] as const;

const GENDERS = [
  { to: '/shop', label: 'All', route: undefined },
  { to: '/shop/men', label: 'Men', route: 'men' },
  { to: '/shop/women', label: 'Women', route: 'women' },
];

const TITLES: Record<string, { title: string; intro: string }> = {
  men: { title: 'Men', intro: 'Shirts, T-shirts, jeans, shoes, watches and more.' },
  women: { title: 'Women', intro: 'Tops, kurtas, dresses, footwear, handbags and more.' },
  sale: { title: 'Sale', intro: 'Reduced prices on pieces from across the store.' },
};

const countBy = (list: Product[], key: (p: Product) => string | undefined) => {
  const counts = new Map<string, number>();
  for (const p of list) {
    const k = key(p)?.trim();
    if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
};

const sorters: Record<string, (a: Product, b: Product) => number> = {
  price_asc: (a, b) => a.basePrice - b.basePrice,
  price_desc: (a, b) => b.basePrice - a.basePrice,
  rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.reviewCount ?? 0) - (a.reviewCount ?? 0),
  newest: (a, b) => (b.releaseYear ?? 0) - (a.releaseYear ?? 0),
  best_selling: (a, b) =>
    Number(b.badge === 'BESTSELLER') - Number(a.badge === 'BESTSELLER') || (b.reviewCount ?? 0) - (a.reviewCount ?? 0),
};

export const ShopPage: React.FC = () => {
  const { gender: route } = useParams<{ gender?: string }>();
  const { products } = useShop();
  const [params, setParams] = useSearchParams();
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const category = params.get('category') ?? '';
  const type = params.get('type') ?? '';
  const color = params.get('color') ?? '';
  const sort = params.get('sort') ?? 'recommended';

  const isSale = route === 'sale';
  const gender = route === 'men' ? 'Men' : route === 'women' ? 'Women' : '';
  const heading = TITLES[route ?? ''] ?? {
    title: 'Shop all',
    intro: 'Clothing, footwear and accessories for men and women.',
  };

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    // A different category can make the chosen product type impossible.
    if (key === 'category') next.delete('type');
    setParams(next, { replace: true });
  };
  const clearAll = () => setParams(sort !== 'recommended' ? { sort } : {}, { replace: true });

  // Products in this department (route), before the shopper's own filters.
  const department = useMemo(
    () =>
      products.filter((p) => {
        if (isSale && p.badge !== 'SALE') return false;
        if (gender && p.gender !== gender && p.gender !== 'Unisex') return false;
        return true;
      }),
    [products, isSale, gender],
  );

  const categories = useMemo(() => countBy(department, (p) => p.masterCategory), [department]);
  const types = useMemo(
    () =>
      countBy(category ? department.filter((p) => p.masterCategory === category) : department, (p) => p.articleType),
    [department, category],
  );
  const colors = useMemo(() => countBy(department, (p) => p.baseColour), [department]);

  const results = useMemo(() => {
    const list = department.filter(
      (p) =>
        (!category || p.masterCategory === category) &&
        (!type || p.articleType === type) &&
        (!color || p.baseColour === color),
    );
    const sorter = sorters[sort];
    return sorter ? [...list].sort(sorter) : list;
  }, [department, category, type, color, sort]);

  // Start from the first page whenever the result set changes.
  const resultKey = `${route}|${category}|${type}|${color}|${sort}`;
  const [lastKey, setLastKey] = useState(resultKey);
  if (lastKey !== resultKey) {
    setLastKey(resultKey);
    setVisible(PAGE_SIZE);
  }

  useEffect(() => {
    document.body.style.overflow = filtersOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [filtersOpen]);

  const active = [
    category && { key: 'category', label: category },
    type && { key: 'type', label: type },
    color && { key: 'color', label: color },
  ].filter(Boolean) as { key: string; label: string }[];

  const filters = (
    <FilterPanel
      route={route}
      categories={categories}
      types={types}
      colors={colors}
      category={category}
      type={type}
      color={color}
      onChange={setParam}
    />
  );

  return (
    <div className="mx-auto max-w-[1440px] px-4 pb-8 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      <nav aria-label="Breadcrumb" className="text-[13px] text-muted">
        <Link to="/" className="hover:text-ink">
          Home
        </Link>
        <span className="mx-2" aria-hidden="true">
          /
        </span>
        <span className="text-ink">{heading.title}</span>
      </nav>

      <header className="mt-6 flex flex-col gap-2 sm:mt-8">
        <h1 className="font-display text-[44px] leading-none sm:text-[64px]">{type || heading.title}</h1>
        <p className="text-[15px] text-body">{type ? `${heading.title} · ${results.length} styles` : heading.intro}</p>
      </header>

      {/* Toolbar */}
      <div className="sticky top-16 z-20 -mx-4 mt-8 flex items-center justify-between gap-3 border-y border-line bg-white/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <button
            onClick={() => setFiltersOpen(true)}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line px-4 text-sm lg:hidden"
          >
            <SlidersHorizontal className="h-4 w-4" strokeWidth={1.5} />
            Filters
            {active.length > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1 text-[11px] text-white">
                {active.length}
              </span>
            )}
          </button>
          <p className="hidden text-sm text-body sm:block" aria-live="polite">
            {results.length} {results.length === 1 ? 'style' : 'styles'}
          </p>
          {active.length > 0 && (
            <ul className="no-scrollbar hidden min-w-0 items-center gap-2 overflow-x-auto lg:flex">
              {active.map((f) => (
                <li key={f.key}>
                  <button
                    onClick={() => setParam(f.key, '')}
                    className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full bg-paper pl-3 pr-2 text-[13px] hover:bg-paper-deep"
                    aria-label={`Remove filter ${f.label}`}
                  >
                    {f.label}
                    <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                </li>
              ))}
              <li>
                <button
                  onClick={clearAll}
                  className="whitespace-nowrap px-2 text-[13px] text-body underline underline-offset-4 hover:text-ink"
                >
                  Clear all
                </button>
              </li>
            </ul>
          )}
        </div>
        <label className="relative inline-flex min-h-11 items-center gap-2 text-sm">
          <span className="hidden text-muted sm:inline">Sort by</span>
          <select
            name="sort"
            value={sort}
            onChange={(e) => setParam('sort', e.target.value === 'recommended' ? '' : e.target.value)}
            className="cursor-pointer appearance-none bg-transparent py-2 pr-6 text-sm text-ink focus:outline-none"
            aria-label="Sort products"
          >
            {SORTS.filter((s) => s.id !== 'rating' || products.some((p) => p.reviewCount)).map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-0 h-4 w-4" strokeWidth={1.5} />
        </label>
      </div>

      <div className="mt-8 grid gap-10 lg:grid-cols-[240px_1fr]">
        <aside className="hidden lg:block" aria-label="Filters">
          <div className="sticky top-36 max-h-[calc(100vh-10rem)] overflow-y-auto pb-8 pr-2">{filters}</div>
        </aside>

        <section aria-label="Products">
          <CatalogGate skeleton={<ProductGridSkeleton count={9} columns={3} />}>
            <ProductGrid
              products={results.slice(0, visible)}
              columns={3}
              priorityCount={6}
              emptyMessage="Nothing matches these filters. Try removing one."
            />
            {results.length > 0 && (
              <div className="mt-14 flex flex-col items-center gap-4">
                <p className="text-[13px] text-muted">
                  Showing {Math.min(visible, results.length)} of {results.length}
                </p>
                <div className="h-px w-48 bg-line" aria-hidden="true">
                  <div
                    className="h-px bg-ink"
                    style={{ width: `${(Math.min(visible, results.length) / results.length) * 100}%` }}
                  />
                </div>
                {visible < results.length && (
                  <button
                    onClick={() => setVisible((v) => v + PAGE_SIZE)}
                    className="mt-2 inline-flex min-h-12 items-center rounded-full border border-line-strong px-8 text-sm font-medium transition-colors hover:border-ink"
                  >
                    Load more
                  </button>
                )}
              </div>
            )}
          </CatalogGate>
        </section>
      </div>

      {/* Mobile filter sheet */}
      {filtersOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Filters">
          <div className="absolute inset-0 bg-black/40" onClick={() => setFiltersOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 flex max-h-[88vh] flex-col rounded-t-3xl bg-white">
            <div className="flex items-center justify-between border-b border-line px-5 py-3">
              <h2 className="text-base font-medium">Filters</h2>
              <button
                onClick={() => setFiltersOpen(false)}
                className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full hover:bg-paper"
                aria-label="Close filters"
              >
                <X className="h-5 w-5" strokeWidth={1.5} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-5">{filters}</div>
            <div className="flex gap-3 border-t border-line px-5 py-4">
              <button
                onClick={clearAll}
                className="min-h-12 flex-1 rounded-full border border-line-strong text-sm font-medium"
              >
                Clear all
              </button>
              <button
                onClick={() => setFiltersOpen(false)}
                className="min-h-12 flex-[2] rounded-full bg-ink text-sm font-medium text-white"
              >
                Show {results.length} {results.length === 1 ? 'style' : 'styles'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface FilterPanelProps {
  route?: string;
  categories: [string, number][];
  types: [string, number][];
  colors: [string, number][];
  category: string;
  type: string;
  color: string;
  onChange: (key: string, value: string) => void;
}

const FilterPanel: React.FC<FilterPanelProps> = ({
  route,
  categories,
  types,
  colors,
  category,
  type,
  color,
  onChange,
}) => {
  const [showAllTypes, setShowAllTypes] = useState(false);
  const shownTypes = showAllTypes ? types : types.slice(0, 10);

  return (
    <div className="space-y-8">
      {route !== 'sale' && (
        <FilterGroup title="Department">
          <div className="flex flex-wrap gap-2">
            {GENDERS.map((g) => (
              <Link
                key={g.to}
                to={g.to}
                aria-current={route === g.route ? 'page' : undefined}
                className={cn(
                  'inline-flex h-9 items-center rounded-full border px-4 text-[13px] transition-colors',
                  route === g.route ? 'border-ink bg-ink text-white' : 'border-line hover:border-ink',
                )}
              >
                {g.label}
              </Link>
            ))}
          </div>
        </FilterGroup>
      )}

      <FilterGroup title="Category">
        <OptionList options={categories} value={category} onSelect={(v) => onChange('category', v)} />
      </FilterGroup>

      <FilterGroup title="Product type">
        <OptionList options={shownTypes} value={type} onSelect={(v) => onChange('type', v)} />
        {types.length > 10 && (
          <button
            onClick={() => setShowAllTypes((s) => !s)}
            className="mt-2 min-h-9 text-[13px] text-body underline underline-offset-4 hover:text-ink"
          >
            {showAllTypes ? 'Show fewer' : `Show all ${types.length}`}
          </button>
        )}
      </FilterGroup>

      <FilterGroup title="Colour">
        <div className="grid grid-cols-2 gap-x-2 gap-y-1">
          {colors.map(([name, count]) => {
            const selected = color === name;
            return (
              <button
                key={name}
                onClick={() => onChange('color', selected ? '' : name)}
                aria-pressed={selected}
                className={cn(
                  'flex min-h-9 items-center gap-2 rounded-lg px-1.5 text-left text-[13px] transition-colors',
                  selected ? 'bg-paper text-ink' : 'text-body hover:text-ink',
                )}
              >
                <span
                  className={cn(
                    'h-4 w-4 shrink-0 rounded-full border',
                    selected ? 'border-ink ring-1 ring-ink ring-offset-1' : 'border-black/10',
                  )}
                  style={{ background: swatchFor(name) }}
                  aria-hidden="true"
                />
                <span className="truncate">{name}</span>
                <span className="ml-auto text-muted">{count}</span>
              </button>
            );
          })}
        </div>
      </FilterGroup>
    </div>
  );
};

const FilterGroup: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <fieldset>
    <legend className="mb-3 text-sm font-medium text-ink">{title}</legend>
    {children}
  </fieldset>
);

const OptionList: React.FC<{ options: [string, number][]; value: string; onSelect: (v: string) => void }> = ({
  options,
  value,
  onSelect,
}) => (
  <ul className="space-y-0.5">
    {options.map(([name, count]) => {
      const selected = value === name;
      return (
        <li key={name}>
          <button
            onClick={() => onSelect(selected ? '' : name)}
            aria-pressed={selected}
            className={cn(
              'flex min-h-9 w-full items-center justify-between rounded-lg px-2 text-left text-[13px] transition-colors',
              selected ? 'bg-ink text-white' : 'text-body hover:bg-paper hover:text-ink',
            )}
          >
            <span>{name}</span>
            <span className={selected ? 'text-white/70' : 'text-muted'}>{count}</span>
          </button>
        </li>
      );
    })}
  </ul>
);
