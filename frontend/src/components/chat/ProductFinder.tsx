import React, { useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowRight, ChevronDown, Search, X } from 'lucide-react';
import { searchProductsApi } from '../../services/searchApi';
import { getDiscovery, type DiscoveryFacet, type GenderFilter } from '../../services/discoveryApi';
import { recordSearch } from '../../utils/shopperSignals';
import { ChatProductGrid, ChatProductSkeleton } from './ChatProductCard';
import { type ChatProduct, fromSearchItem } from './chatProduct';
import { useDebouncedValue } from './useDebouncedValue';

export interface FinderPreset {
  query?: string;
  gender?: GenderFilter;
  articleType?: string;
  usage?: string;
  colour?: string;
  sort?: SortKey;
}

type SortKey = 'recommended' | 'newest' | 'price_asc' | 'price_desc';
type Panel = 'category' | 'occasion' | 'price' | 'colour' | null;

const PAGE = 6;

const SORT_LABEL: Record<SortKey, string> = {
  recommended: 'Best match',
  newest: 'Newest',
  price_asc: 'Price: low to high',
  price_desc: 'Price: high to low',
};

const SWATCH: Record<string, string> = {
  black: '#000', white: '#fff', grey: '#9ca3af', 'navy blue': '#1e2a4a', blue: '#2563eb', red: '#dc2626',
  brown: '#7c4a2d', green: '#15803d', pink: '#f472b6', purple: '#7e22ce', beige: '#e8d9b5', silver: '#c0c0c0',
  yellow: '#facc15', orange: '#f97316', gold: '#d4a017', maroon: '#7f1d1d', olive: '#6b7c2e', 'off white': '#f5f1e8',
};

/**
 * Interactive catalog search inside the assistant. Results update as the shopper types or
 * taps a filter; every option shown comes from live catalog facets.
 */
export const ProductFinder: React.FC<{
  preset?: FinderPreset;
  onOpenProduct: (product: ChatProduct) => void;
  onSeeAll: (query: string) => void;
}> = ({ preset, onOpenProduct, onSeeAll }) => {
  const [query, setQuery] = useState(preset?.query || '');
  const [gender, setGender] = useState<GenderFilter>(preset?.gender || 'ALL');
  const [articleType, setArticleType] = useState<string | null>(preset?.articleType || null);
  const [usage, setUsage] = useState<string | null>(preset?.usage || null);
  const [colour, setColour] = useState<string | null>(preset?.colour || null);
  const [band, setBand] = useState<number | null>(null);
  const [sortChoice, setSortChoice] = useState<SortKey | null>(preset?.sort || null);
  const [panel, setPanel] = useState<Panel>(null);
  const [pageState, setPageState] = useState({ key: '', count: PAGE });

  const q = useDebouncedValue(query.trim(), 300);
  // With no search text, 'recommended' is the catalog's featured order (clothing first).
  const sort: SortKey = sortChoice || 'recommended';

  const discovery = useQuery({
    queryKey: ['chat-discovery', gender],
    queryFn: () => getDiscovery(gender),
    staleTime: 5 * 60_000,
  });
  const priceBands = discovery.data?.priceBands || [];
  const activeBand = band != null ? priceBands[band] : null;

  const filterKey = JSON.stringify([q, gender, articleType, usage, colour, band, sort]);
  const count = pageState.key === filterKey ? pageState.count : PAGE;

  const results = useQuery({
    queryKey: ['chat-finder', filterKey, count],
    queryFn: () =>
      searchProductsApi({
        q: q || undefined,
        gender,
        articleType: articleType || undefined,
        usage: usage || undefined,
        baseColour: colour || undefined,
        minPrice: activeBand?.min ?? undefined,
        maxPrice: activeBand?.max ?? undefined,
        sort,
        page: 0,
        size: count,
      }),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });

  const total = results.data?.totalElements ?? 0;
  useEffect(() => {
    if (q.length >= 2 && total > 0) recordSearch(q);
  }, [q, total]);

  const items = useMemo(
    () => (results.data?.content || []).map((p) => ({ product: fromSearchItem(p) })),
    [results.data]
  );

  const activeChips = [
    articleType && { key: 'type', label: labelFor(discovery.data?.categories, articleType), clear: () => setArticleType(null) },
    usage && { key: 'usage', label: usage, clear: () => setUsage(null) },
    activeBand && { key: 'price', label: activeBand.label, clear: () => setBand(null) },
    colour && { key: 'colour', label: colour, clear: () => setColour(null) },
  ].filter(Boolean) as { key: string; label: string; clear: () => void }[];

  const clearAll = () => {
    setArticleType(null);
    setUsage(null);
    setColour(null);
    setBand(null);
    setQuery('');
    setPanel(null);
  };

  const togglePanel = (p: Panel) => setPanel((cur) => (cur === p ? null : p));
  const loadingFirst = results.isLoading && !results.data;

  return (
    <section aria-label="Product finder" className="w-full space-y-3">
      {/* Search input */}
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--brand-muted)]" strokeWidth={1.75} aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Shirts, sneakers, a watch for him..."
          aria-label="Search the catalog"
          className="w-full h-11 pl-9 pr-9 rounded-lg border border-[var(--brand-border)] bg-white text-base sm:text-sm placeholder:text-[var(--brand-subtle)] focus:outline-none focus:border-black focus:ring-1 focus:ring-black [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center text-[var(--brand-muted)] hover:text-black hover:bg-[var(--brand-canvas-soft)]"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        )}
      </div>

      {/* Gender */}
      <div className="flex items-center justify-between gap-2">
        <div role="radiogroup" aria-label="Shop for" className="inline-flex p-0.5 rounded-full bg-[var(--brand-canvas-soft)]">
          {(['ALL', 'Men', 'Women'] as GenderFilter[]).map((g) => (
            <button
              key={g}
              type="button"
              role="radio"
              aria-checked={gender === g}
              onClick={() => {
                setGender(g);
                setArticleType(null);
                setBand(null);
              }}
              className={`h-8 px-3.5 rounded-full text-[12px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black ${
                gender === g ? 'bg-black text-white' : 'text-[var(--brand-body)] hover:text-black'
              }`}
            >
              {g === 'ALL' ? 'All' : g}
            </button>
          ))}
        </div>
        <label className="relative">
          <span className="sr-only">Sort by</span>
          <select
            value={sort}
            onChange={(e) => setSortChoice(e.target.value as SortKey)}
            className="h-8 pl-3 pr-7 rounded-full border border-[var(--brand-border)] bg-white text-[12px] font-medium appearance-none cursor-pointer focus:outline-none focus:border-black"
          >
            {(Object.keys(SORT_LABEL) as SortKey[]).map((k) => (
              <option key={k} value={k}>
                {k === 'recommended' && !q ? 'Featured' : SORT_LABEL[k]}
              </option>
            ))}
          </select>
          <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.75} aria-hidden="true" />
        </label>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar" role="toolbar" aria-label="Filters">
        {([
          ['category', 'Category', articleType ? labelFor(discovery.data?.categories, articleType) : null],
          ['occasion', 'Occasion', usage],
          ['price', 'Price', activeBand?.label || null],
          ['colour', 'Colour', colour],
        ] as [Panel, string, string | null][]).map(([id, label, value]) => (
          <button
            key={id}
            type="button"
            aria-expanded={panel === id}
            onClick={() => togglePanel(id)}
            className={`h-8 px-3 rounded-full border text-[12px] font-medium whitespace-nowrap flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black ${
              value
                ? 'bg-black text-white border-black'
                : panel === id
                ? 'border-black text-black'
                : 'border-[var(--brand-border)] text-[var(--brand-body)] hover:border-black hover:text-black'
            }`}
          >
            {value || label}
            <ChevronDown className={`w-3 h-3 transition-transform ${panel === id ? 'rotate-180' : ''}`} strokeWidth={2} aria-hidden="true" />
          </button>
        ))}
      </div>

      {panel && (
        <div className="rounded-lg bg-[var(--brand-canvas-softer)] border border-[var(--brand-border)] p-2.5">
          {discovery.isLoading ? (
            <p className="text-[12px] text-[var(--brand-muted)]">Loading options...</p>
          ) : discovery.isError ? (
            <p className="text-[12px] text-[var(--semantic-error)]">Filters are unavailable right now.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {panel === 'category' &&
                (discovery.data?.categories || []).map((f) => (
                  <FacetChip key={f.value} facet={f} active={articleType === f.value} onClick={() => setArticleType(articleType === f.value ? null : f.value)} />
                ))}
              {panel === 'occasion' &&
                (discovery.data?.occasions || []).map((f) => (
                  <FacetChip key={f.value} facet={f} active={usage === f.value} onClick={() => setUsage(usage === f.value ? null : f.value)} />
                ))}
              {panel === 'price' &&
                priceBands.map((b, i) => (
                  <FacetChip
                    key={b.label}
                    facet={{ value: b.label, label: b.label, count: b.count }}
                    active={band === i}
                    onClick={() => setBand(band === i ? null : i)}
                  />
                ))}
              {panel === 'colour' &&
                (discovery.data?.colors || []).map((f) => (
                  <FacetChip
                    key={f.value}
                    facet={f}
                    active={colour === f.value}
                    swatch={SWATCH[f.value.toLowerCase()]}
                    onClick={() => setColour(colour === f.value ? null : f.value)}
                  />
                ))}
            </div>
          )}
        </div>
      )}

      {/* Active filters + count */}
      <div className="flex items-center justify-between gap-2 min-h-5" aria-live="polite">
        <p className="text-[12px] text-[var(--brand-body)] tabular-nums">
          {loadingFirst
            ? 'Searching...'
            : results.isError
            ? ''
            : `${total} ${total === 1 ? 'result' : 'results'}${q ? ` for "${q}"` : ''}`}
        </p>
        {(activeChips.length > 0 || query) && (
          <button type="button" onClick={clearAll} className="text-[12px] font-medium underline underline-offset-2 hover:no-underline">
            Clear all
          </button>
        )}
      </div>
      {activeChips.length > 0 && (
        <div className="flex flex-wrap gap-1.5 -mt-1.5">
          {activeChips.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={c.clear}
              aria-label={`Remove filter ${c.label}`}
              className="h-7 pl-2.5 pr-1.5 rounded-full bg-[var(--brand-canvas-soft)] text-[11px] font-medium flex items-center gap-1 hover:bg-[var(--brand-border)]"
            >
              {c.label}
              <X className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
            </button>
          ))}
        </div>
      )}

      {results.data?.correctedQuery && (
        <p className="text-[12px] text-[var(--brand-body)]">
          Showing results for <strong className="text-black">{results.data.correctedQuery}</strong>
        </p>
      )}
      {results.data?.fallback && total > 0 && (
        <p className="text-[12px] text-[var(--brand-body)]">No exact matches, so here are the closest pieces.</p>
      )}

      {/* Results */}
      {loadingFirst ? (
        <ChatProductSkeleton count={4} />
      ) : results.isError ? (
        <div role="alert" className="rounded-lg border border-[var(--brand-border)] p-3 text-[12px] space-y-2">
          <p className="text-[var(--semantic-error)]">We could not load products right now.</p>
          <button type="button" onClick={() => results.refetch()} className="h-8 px-3 rounded-full bg-black text-white text-[12px] font-semibold">
            Try again
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--brand-border-strong)] p-4 text-center space-y-2">
          <p className="text-[13px] font-semibold text-black">No matches yet</p>
          <p className="text-[12px] text-[var(--brand-body)]">Try a broader word or remove a filter. People are also looking for:</p>
          <div className="flex flex-wrap justify-center gap-1.5">
            {(discovery.data?.popularSearches || []).slice(0, 4).map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => {
                  clearAll();
                  setQuery(f.value);
                }}
                className="h-7 px-2.5 rounded-full border border-[var(--brand-border)] text-[11px] font-medium hover:border-black"
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className={`space-y-2 transition-opacity ${results.isFetching ? 'opacity-70' : ''}`}>
          <ChatProductGrid products={items} onOpen={onOpenProduct} />
          <div className="flex items-center gap-2 pt-1">
            {items.length < total && (
              <button
                type="button"
                onClick={() => setPageState({ key: filterKey, count: count + PAGE })}
                disabled={results.isFetching}
                className="flex-1 h-10 rounded-full border border-black text-[12px] font-semibold hover:bg-black hover:text-white transition-colors disabled:opacity-50"
              >
                {results.isFetching ? 'Loading...' : `Show more (${total - items.length})`}
              </button>
            )}
            <button
              type="button"
              onClick={() => onSeeAll(q)}
              className="flex-1 h-10 rounded-full text-[12px] font-semibold flex items-center justify-center gap-1 hover:bg-[var(--brand-canvas-soft)] transition-colors"
            >
              Open in shop <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

const FacetChip: React.FC<{ facet: DiscoveryFacet; active: boolean; swatch?: string; onClick: () => void }> = ({
  facet,
  active,
  swatch,
  onClick,
}) => (
  <button
    type="button"
    aria-pressed={active}
    onClick={onClick}
    className={`h-8 px-2.5 rounded-full border text-[12px] font-medium flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black ${
      active ? 'bg-black text-white border-black' : 'bg-white border-[var(--brand-border)] hover:border-black'
    }`}
  >
    {swatch && <span className="w-3 h-3 rounded-full ring-1 ring-black/15" style={{ background: swatch }} aria-hidden="true" />}
    {facet.label}
    <span className={`tabular-nums text-[10px] ${active ? 'text-white/70' : 'text-[var(--brand-muted)]'}`}>{facet.count}</span>
  </button>
);

function labelFor(facets: DiscoveryFacet[] | undefined, value: string) {
  return facets?.find((f) => f.value === value)?.label || value;
}
