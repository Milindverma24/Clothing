import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ArrowUpLeft, Clock, Loader2, Search, TrendingUp, X } from 'lucide-react';
import { getInstantSearchApi, type InstantSearchData } from '../../services/searchApi';
import { getDiscovery } from '../../services/discoveryApi';
import { clearRecentSearches, getRecentSearches, recordSearch } from '../../utils/shopperSignals';
import { formatInr } from '../../utils/orderStatus';
import { useDebouncedValue } from '../chat/useDebouncedValue';
import { fromSearchItem, handleImageError, productImage, type ChatProduct } from '../chat/chatProduct';

/** One keyboard-reachable row in the results, in the order the arrow keys visit them. */
type Option =
  | { kind: 'query'; key: string; label: string }
  | { kind: 'product'; key: string; product: ChatProduct }
  | { kind: 'all'; key: string; label: string };

const QUICK_LINKS = [
  { label: 'Men', to: '/shop/men' },
  { label: 'Women', to: '/shop/women' },
  { label: 'New arrivals', to: '/collections/new-arrivals' },
  { label: 'Sale', to: '/shop/sale' },
];

/** Bolds the part of a suggestion the shopper has already typed. */
const Highlight: React.FC<{ text: string; query: string }> = ({ text, query }) => {
  const q = query.trim().toLowerCase();
  const at = q ? text.toLowerCase().indexOf(q) : -1;
  if (at < 0) return <span className="font-medium">{text}</span>;
  return (
    <span>
      {text.slice(0, at)}
      <span className="font-semibold">{text.slice(at, at + q.length)}</span>
      {text.slice(at + q.length)}
    </span>
  );
};

/**
 * Live catalog search for the site header: suggestions, matching product types and products update
 * as the shopper types, misspellings are corrected server-side, and Enter opens the full results.
 */
export const SiteSearch: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const navigate = useNavigate();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [input, setInput] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const [recent, setRecent] = useState<string[]>(() => getRecentSearches());

  const query = useDebouncedValue(input.trim(), 180);
  const searching = query.length >= 2;

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const instant = useQuery({
    queryKey: ['site-search', query],
    queryFn: ({ signal }) => getInstantSearchApi(query, 6, signal),
    enabled: searching,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
  const discovery = useQuery({
    queryKey: ['chat-discovery', 'ALL'],
    queryFn: () => getDiscovery('ALL'),
    staleTime: 5 * 60_000,
  });

  // Results from an older query are shown (dimmed) until the new ones arrive.
  const data: InstantSearchData | undefined = searching ? instant.data : undefined;
  const stale = searching && instant.isFetching && data?.query?.trim() !== query;
  const products = useMemo(() => (data?.products || []).map(fromSearchItem), [data]);

  const options: Option[] = useMemo(() => {
    if (!searching || !data) {
      return recent.slice(0, 6).map((r) => ({ kind: 'query' as const, key: `recent-${r}`, label: r }));
    }
    const list: Option[] = [];
    data.suggestions.slice(0, 6).forEach((s) => list.push({ kind: 'query', key: `s-${s}`, label: s }));
    products.forEach((p) => list.push({ kind: 'product', key: `p-${p.id}`, product: p }));
    if (!data.fallback && data.total > 0) {
      list.push({ kind: 'all', key: 'all', label: data.correctedQuery || input.trim() });
    }
    return list;
  }, [searching, data, products, recent, input]);

  const optionIndex = (key: string) => options.findIndex((o) => o.key === key);
  const optionId = (key: string) => `${listId}-${optionIndex(key)}`;

  const go = (path: string) => {
    navigate(path);
    onClose();
  };

  const runSearch = (text: string, exact = false) => {
    const q = text.trim();
    if (!q) return;
    recordSearch(q);
    go(`/search?q=${encodeURIComponent(q)}${exact ? '&exact=1' : ''}`);
  };

  const choose = (option: Option) => {
    if (option.kind === 'product') {
      if (input.trim().length >= 2) recordSearch(input.trim());
      go(`/products/${option.product.slug || option.product.externalProductId || option.product.id}`);
    } else {
      runSearch(option.label);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && options.length) {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % options.length);
    } else if (e.key === 'ArrowUp' && options.length) {
      e.preventDefault();
      setActiveIndex((i) => (i <= 0 ? options.length - 1 : i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIndex >= 0 && activeIndex < options.length) choose(options[activeIndex]);
      else runSearch(input);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      if (input) {
        setInput('');
        setActiveIndex(-1);
      } else {
        onClose();
      }
    }
  };

  const activeKey = activeIndex >= 0 ? options[activeIndex]?.key : undefined;
  const rowClass = (key: string) =>
    `w-full flex items-center gap-3 px-3 min-h-11 rounded-lg text-left text-sm transition-colors ${
      activeKey === key ? 'bg-[var(--brand-canvas-soft)]' : 'hover:bg-[var(--brand-canvas-soft)]'
    }`;

  const popular = discovery.data?.popularSearches || [];

  return (
    <div className="max-w-5xl mx-auto">
      {/* Search field */}
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (activeIndex >= 0 && options[activeIndex]) choose(options[activeIndex]);
          else runSearch(input);
        }}
        className="flex items-center gap-2"
      >
        <div className="relative flex-1">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[var(--brand-subtle)] pointer-events-none" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-label="Search products"
            aria-autocomplete="list"
            aria-expanded={options.length > 0}
            aria-controls={listId}
            aria-activedescendant={activeKey ? optionId(activeKey) : undefined}
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="search"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setActiveIndex(-1);
            }}
            onKeyDown={onKeyDown}
            placeholder="Search shirts, sneakers, kurtas, watches..."
            className="w-full h-12 pl-12 pr-11 bg-[var(--brand-canvas-soft)] rounded-full text-base sm:text-sm text-black placeholder:text-[var(--brand-subtle)] focus:outline-none focus:ring-2 focus:ring-black"
          />
          {input && (
            <button
              type="button"
              onClick={() => {
                setInput('');
                setActiveIndex(-1);
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center text-[var(--brand-body)] hover:bg-[var(--brand-border)]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
        <button
          type="submit"
          className="hidden sm:inline-flex h-12 px-5 items-center rounded-full bg-black text-white text-sm font-semibold hover:bg-[#222] transition-colors"
        >
          Search
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close search"
          className="h-12 px-3 inline-flex items-center gap-1.5 rounded-full text-sm text-[var(--brand-body)] hover:bg-[var(--brand-canvas-soft)]"
        >
          <X className="w-5 h-5" aria-hidden="true" />
          <span className="hidden sm:inline text-[10px] font-mono border border-[var(--brand-border-strong)] rounded px-1">ESC</span>
        </button>
      </form>

      <div id={listId} role="listbox" aria-label="Search suggestions" className="mt-4 max-h-[min(70vh,640px)] overflow-y-auto overscroll-contain">
        {!searching ? (
          /* Before typing: recent searches, what is popular, quick links */
          <div className="grid gap-6 sm:grid-cols-2 pb-2">
            <div>
              {recent.length > 0 && (
                <div role="group" aria-label="Recent searches">
                  <div className="flex items-center justify-between px-3 mb-1">
                    <h3 className="text-[13px] text-muted">Recent searches</h3>
                    <button
                      type="button"
                      onClick={() => {
                        clearRecentSearches();
                        setRecent([]);
                        setActiveIndex(-1);
                      }}
                      className="text-xs font-semibold text-[var(--brand-body)] hover:text-black hover:underline"
                    >
                      Clear
                    </button>
                  </div>
                  {options.map((o) =>
                    o.kind === 'query' ? (
                      <button
                        key={o.key}
                        id={optionId(o.key)}
                        role="option"
                        aria-selected={activeKey === o.key}
                        type="button"
                        onClick={() => choose(o)}
                        className={rowClass(o.key)}
                      >
                        <Clock className="w-4 h-4 text-[var(--brand-subtle)] shrink-0" aria-hidden="true" />
                        <span className="flex-1 truncate">{o.label}</span>
                        <ArrowUpLeft className="w-4 h-4 text-[var(--brand-subtle)] shrink-0" aria-hidden="true" />
                      </button>
                    ) : null
                  )}
                </div>
              )}
              <div className={recent.length > 0 ? 'mt-5' : ''}>
                <h3 className="px-3 mb-2 text-[13px] text-muted">Shop</h3>
                <div className="flex flex-wrap gap-2 px-3">
                  {QUICK_LINKS.map((l) => (
                    <button
                      key={l.to}
                      type="button"
                      onClick={() => go(l.to)}
                      className="h-9 px-4 rounded-full border border-[var(--brand-border)] text-sm font-medium hover:border-black transition-colors"
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div role="group" aria-label="Popular searches">
              <h3 className="px-3 mb-2 text-[13px] text-muted">Popular right now</h3>
              {discovery.isLoading ? (
                <div className="flex flex-wrap gap-2 px-3" aria-hidden="true">
                  {[72, 96, 64, 88, 80].map((w, i) => (
                    <span key={i} className="h-9 rounded-full bg-[var(--brand-canvas-soft)] animate-pulse" style={{ width: w }} />
                  ))}
                </div>
              ) : popular.length > 0 ? (
                <div className="flex flex-wrap gap-2 px-3">
                  {popular.map((f) => (
                    <button
                      key={f.value}
                      type="button"
                      onClick={() => runSearch(f.value)}
                      className="h-9 px-4 rounded-full bg-[var(--brand-canvas-soft)] text-sm font-medium hover:bg-black hover:text-white transition-colors inline-flex items-center gap-1.5"
                    >
                      <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                      {f.label}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="px-3 text-sm text-[var(--brand-body)]">Type a product, colour or occasion to start.</p>
              )}
            </div>
          </div>
        ) : instant.isError && !data ? (
          <div role="alert" className="px-3 py-8 text-center">
            <p className="text-sm font-semibold">Search is unavailable right now.</p>
            <p className="text-sm text-[var(--brand-body)] mt-1">Check your connection and try again.</p>
            <button
              type="button"
              onClick={() => instant.refetch()}
              className="mt-4 h-10 px-5 rounded-full border border-black text-sm font-semibold hover:bg-black hover:text-white transition-colors"
            >
              Try again
            </button>
          </div>
        ) : !data ? (
          /* First results on their way */
          <div className="grid gap-6 md:grid-cols-[220px_1fr]" aria-hidden="true">
            <div className="space-y-2 px-3">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-5 rounded bg-[var(--brand-canvas-soft)] animate-pulse" />
              ))}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="aspect-[4/5] rounded-xl bg-[var(--brand-canvas-soft)] animate-pulse" />
              ))}
            </div>
          </div>
        ) : (
          <div className={`transition-opacity ${stale ? 'opacity-60' : ''}`} aria-busy={instant.isFetching}>
            {/* Spelling correction */}
            {data.correctedQuery && !data.fallback && (
              <p className="px-3 mb-3 text-sm text-[var(--brand-body)]">
                Showing results for <span className="font-semibold text-black">{data.correctedQuery}</span>.{' '}
                <button
                  type="button"
                  onClick={() => runSearch(data.query, true)}
                  className="underline underline-offset-2 hover:text-black"
                >
                  Search instead for "{data.query}"
                </button>
              </p>
            )}
            {data.fallback && (
              <p className="px-3 mb-3 text-sm text-[var(--brand-body)]">
                No matches for <span className="font-semibold text-black">"{data.query}"</span>. Check the spelling or try a
                more general word. Here are some pieces people like:
              </p>
            )}

            <div className="grid gap-6 md:grid-cols-[240px_1fr]">
              {/* Suggestions and product types */}
              <div className="space-y-5 min-w-0">
                {data.suggestions.length > 0 && (
                  <div role="group" aria-label="Suggestions">
                    <h3 className="px-3 mb-1 text-[13px] text-muted">Suggestions</h3>
                    {options.map((o) =>
                      o.kind === 'query' ? (
                        <button
                          key={o.key}
                          id={optionId(o.key)}
                          role="option"
                          aria-selected={activeKey === o.key}
                          type="button"
                          onClick={() => choose(o)}
                          className={rowClass(o.key)}
                        >
                          <Search className="w-4 h-4 text-[var(--brand-subtle)] shrink-0" aria-hidden="true" />
                          <span className="flex-1 truncate">
                            <Highlight text={o.label} query={input} />
                          </span>
                        </button>
                      ) : null
                    )}
                  </div>
                )}
                {data.productTypes.length > 0 && (
                  <div>
                    <h3 className="px-3 mb-2 text-[13px] text-muted">Product types</h3>
                    <div className="flex flex-wrap gap-2 px-3">
                      {data.productTypes.map((t) => (
                        <button
                          key={t.value}
                          type="button"
                          onClick={() => runSearch(t.label)}
                          className="h-9 px-3.5 rounded-full border border-[var(--brand-border)] text-sm font-medium hover:border-black transition-colors"
                        >
                          {t.label} <span className="text-[var(--brand-muted)] font-normal">{t.count}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Products */}
              <div role="group" aria-label={data.fallback ? 'Popular pieces' : 'Products'} className="min-w-0">
                <div className="flex items-baseline justify-between px-3 mb-2">
                  <h3 className="text-[13px] text-muted">
                    {data.fallback ? 'You might like' : 'Products'}
                  </h3>
                  {instant.isFetching && <Loader2 className="w-4 h-4 animate-spin text-[var(--brand-muted)]" aria-label="Updating results" />}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 px-3">
                  {options.map((o) =>
                    o.kind === 'product' ? (
                      <button
                        key={o.key}
                        id={optionId(o.key)}
                        role="option"
                        aria-selected={activeKey === o.key}
                        type="button"
                        onClick={() => choose(o)}
                        className={`group text-left rounded-xl p-1.5 -m-1.5 transition-colors ${
                          activeKey === o.key ? 'bg-[var(--brand-canvas-soft)]' : 'hover:bg-[var(--brand-canvas-soft)]'
                        }`}
                      >
                        <div className="aspect-[4/5] rounded-lg overflow-hidden bg-[var(--brand-canvas-soft)]">
                          <img
                            src={productImage(o.product)}
                            onError={handleImageError(o.product)}
                            alt=""
                            loading="lazy"
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        </div>
                        <p className="mt-2 text-[13px] font-medium leading-snug line-clamp-2">{o.product.name}</p>
                        <p className="mt-0.5 text-[13px]">
                          <span className="font-semibold">{formatInr(o.product.basePrice)}</span>
                          {!!o.product.compareAtPrice && o.product.compareAtPrice > (o.product.basePrice ?? 0) && (
                            <span className="ml-1.5 text-[var(--brand-muted)] line-through">{formatInr(o.product.compareAtPrice)}</span>
                          )}
                        </p>
                      </button>
                    ) : null
                  )}
                </div>
                {options.map((o) =>
                  o.kind === 'all' ? (
                    <button
                      key={o.key}
                      id={optionId(o.key)}
                      role="option"
                      aria-selected={activeKey === o.key}
                      type="button"
                      onClick={() => choose(o)}
                      className={`mt-4 mx-3 h-11 px-5 inline-flex items-center gap-2 rounded-full text-sm font-semibold transition-colors ${
                        activeKey === o.key ? 'bg-[#222] text-white' : 'bg-black text-white hover:bg-[#222]'
                      }`}
                    >
                      See all {data.total} results for "{o.label}"
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  ) : null
                )}
              </div>
            </div>
          </div>
        )}
      </div>
      <p className="sr-only" aria-live="polite">
        {searching && data && !stale
          ? data.fallback
            ? `No matches for ${data.query}`
            : `${data.total} results${data.correctedQuery ? ` for ${data.correctedQuery}` : ''}`
          : ''}
      </p>
    </div>
  );
};
