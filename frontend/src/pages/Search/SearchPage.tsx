import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Search, X, ChevronLeft, ChevronRight, ChevronDown } from 'lucide-react';
import { ProductGrid } from '../../components/product/ProductGrid';
import { Button } from '../../components/ui/Button';
import { searchProductsApi, getSearchSuggestionsApi, type SearchProductItem, type SearchResponseData } from '../../services/searchApi';
import type { Product } from '../../types';
import { recordSearch } from '../../utils/shopperSignals';

export const SearchPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const queryParam = searchParams.get('q') || '';
  const exactParam = searchParams.get('exact') === '1';
  const [searchInput, setSearchInput] = useState(queryParam);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  // Filters & Sorting state
  const [selectedGender, setSelectedGender] = useState<string>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedColor, setSelectedColor] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<string>('recommended');
  const [page, setPage] = useState<number>(0);

  // API Data & Loading state
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [searchData, setSearchData] = useState<SearchResponseData | null>(null);

  // Sync searchInput when URL q param changes
  useEffect(() => {
    setSearchInput(queryParam);
    setPage(0);
  }, [queryParam]);

  // Debounced search suggestions
  useEffect(() => {
    if (searchInput.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const list = await getSearchSuggestionsApi(searchInput);
        setSuggestions(list.slice(0, 6));
      } catch (err) {
        console.error('Failed to fetch suggestions', err);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [searchInput]);

  // Close suggestions on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // Fetch search results from Spring Boot database API
  useEffect(() => {
    let isCancelled = false;

    async function executeSearch() {
      setIsLoading(true);
      setLoadError(false);
      try {
        const data = await searchProductsApi({
          q: queryParam,
          gender: selectedGender,
          masterCategory: selectedCategory,
          baseColour: selectedColor,
          page,
          size: 20,
          sort: sortBy,
          exact: exactParam,
        });

        if (!isCancelled) {
          setSearchData(data);
        }
      } catch (err) {
        console.error('Search API request failed', err);
        if (!isCancelled) setLoadError(true);
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    executeSearch();

    return () => {
      isCancelled = true;
    };
  }, [queryParam, exactParam, selectedGender, selectedCategory, selectedColor, sortBy, page, attempt]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowSuggestions(false);
    if (searchInput.trim()) {
      recordSearch(searchInput.trim());
      setSearchParams({ q: searchInput.trim() });
    } else {
      setSearchParams({});
    }
  };

  const handleSelectSuggestion = (suggestion: string) => {
    setSearchInput(suggestion);
    setShowSuggestions(false);
    recordSearch(suggestion);
    setSearchParams({ q: suggestion });
  };

  // Convert API Search items to Product model for ProductGrid
  const products: Product[] = (searchData?.content || []).map((item: SearchProductItem) => ({
    id: item.id,
    externalProductId: item.externalProductId,
    name: item.name,
    slug: item.slug,
    description: item.description || '',
    gender: (item.gender as any) || 'Men',
    masterCategory: item.masterCategory,
    subCategory: item.subCategory || '',
    articleType: item.articleType,
    baseColour: item.baseColour,
    season: item.season,
    releaseYear: item.releaseYear,
    usage: item.usageCategory,
    basePrice: item.basePrice,
    compareAtPrice: item.compareAtPrice,
    images: item.images && item.images.length > 0 ? item.images : [item.imageUrl || '/images/15970.jpg'],
    // Sizes listed by the API are the ones in stock; per-size counts are not part of search results.
    variants: (item.availableSizes || []).map((sz, idx) => ({
      id: `${item.id}-${idx}`,
      productId: item.id,
      sku: `${item.externalProductId || item.id}-${sz}`,
      size: sz as any,
      color: item.baseColour,
      price: item.basePrice,
      stock: item.inventory ?? 0,
      status: 'ACTIVE' as const,
    })),
    status: (item.status as any) || 'ACTIVE',
    badge: (item.badge as any) || undefined,
    createdAt: '',
    updatedAt: '',
  }));

  const totalElements = searchData?.totalElements || 0;
  const totalPages = searchData?.totalPages || 0;
  const isFallback = searchData?.fallback || false;
  const correctedQuery = !isFallback ? searchData?.correctedQuery : null;

  const chip = (active: boolean) =>
    `inline-flex h-9 items-center whitespace-nowrap rounded-full border px-4 text-[13px] transition-colors ${
      active ? 'border-ink bg-ink text-white' : 'border-line text-ink hover:border-ink'
    }`;

  return (
    <div className="mx-auto max-w-[1440px] px-4 pb-8 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      <nav aria-label="Breadcrumb" className="text-[13px] text-muted">
        <Link to="/" className="hover:text-ink">
          Home
        </Link>
        <span className="mx-2" aria-hidden="true">
          /
        </span>
        <span className="text-ink">Search</span>
      </nav>

      <header className="mt-6 max-w-3xl sm:mt-8">
        <h1 className="font-display text-[40px] leading-[1.05] sm:text-[56px]">
          {queryParam ? (
            <>
              <span className="text-muted">Results for </span>
              {correctedQuery || queryParam}
            </>
          ) : (
            'Search the store'
          )}
        </h1>

        <div ref={searchContainerRef} className="relative mt-6">
          <form onSubmit={handleSearchSubmit} role="search" className="relative flex items-center">
            <Search className="pointer-events-none absolute left-4 h-5 w-5 text-muted" strokeWidth={1.5} />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setShowSuggestions(true);
              }}
              onFocus={() => setShowSuggestions(true)}
              placeholder="Shirts, sneakers, kurtas, watches…"
              aria-label="Search products"
              className="h-14 w-full rounded-full border border-line-strong bg-white pl-12 pr-32 text-[15px] text-ink placeholder:text-muted hover:border-[#a8a6a1] focus:border-ink focus:outline-none focus:ring-1 focus:ring-ink [&::-webkit-search-cancel-button]:hidden"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setSearchParams({});
                }}
                className="absolute right-24 flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-paper hover:text-ink"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
            <button
              type="submit"
              className="absolute right-2 h-10 rounded-full bg-ink px-5 text-sm font-medium text-white transition-colors hover:bg-[#2a2a2a]"
            >
              Search
            </button>
          </form>

          {showSuggestions && suggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-full z-30 mt-2 rounded-2xl border border-line bg-white p-2 shadow-[0_12px_40px_-12px_rgba(0,0,0,0.18)]">
              <p className="px-3 py-1.5 text-xs text-muted">Suggestions</p>
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => handleSelectSuggestion(s)}
                  className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-ink hover:bg-paper"
                >
                  <Search className="h-4 w-4 text-muted" strokeWidth={1.5} />
                  <span>{s}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {correctedQuery && queryParam && (
          <p className="mt-4 text-sm text-body">
            We searched for <span className="text-ink">{correctedQuery}</span> instead.{' '}
            <Link
              to={`/search?q=${encodeURIComponent(queryParam)}&exact=1`}
              className="text-ink underline underline-offset-4"
            >
              Search for &ldquo;{queryParam}&rdquo; exactly
            </Link>
          </p>
        )}

        {isFallback && queryParam && (
          <div className="mt-5 rounded-2xl bg-paper px-5 py-4 text-sm text-body">
            <p className="text-ink">Nothing matched &ldquo;{queryParam}&rdquo;.</p>
            <p className="mt-1">
              Check the spelling or try a broader word like &ldquo;shirt&rdquo; or &ldquo;sneakers&rdquo;. Meanwhile, here
              are some popular pieces.
            </p>
          </div>
        )}
      </header>

      {/* Filters and sort */}
      <div className="sticky top-16 z-20 -mx-4 mt-8 flex flex-col gap-3 border-y border-line bg-white/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto">
          {['ALL', 'Men', 'Women'].map((g) => (
            <button
              key={g}
              aria-pressed={selectedGender === g}
              onClick={() => {
                setSelectedGender(g);
                setPage(0);
              }}
              className={chip(selectedGender === g)}
            >
              {g === 'ALL' ? 'Everyone' : g}
            </button>
          ))}
          <span className="mx-1 h-5 w-px shrink-0 bg-line" aria-hidden="true" />
          {[
            ['Apparel', 'Clothing'],
            ['Footwear', 'Footwear'],
            ['Accessories', 'Accessories'],
          ].map(([cat, label]) => (
            <button
              key={cat}
              aria-pressed={selectedCategory === cat}
              onClick={() => {
                setSelectedCategory(selectedCategory === cat ? 'ALL' : cat);
                setPage(0);
              }}
              className={chip(selectedCategory === cat)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-4 text-sm lg:justify-end">
          <span className="text-body" aria-live="polite">
            {totalElements} {totalElements === 1 ? 'result' : 'results'}
          </span>
          <label className="relative inline-flex min-h-11 items-center gap-2">
            <span className="hidden text-muted sm:inline">Sort by</span>
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(0);
              }}
              aria-label="Sort results"
              className="cursor-pointer appearance-none bg-transparent py-2 pr-6 text-sm text-ink focus:outline-none"
            >
              <option value="recommended">Relevance</option>
              <option value="price_asc">Price, low to high</option>
              <option value="price_desc">Price, high to low</option>
              <option value="newest">Newest</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-0 h-4 w-4" strokeWidth={1.5} />
          </label>
        </div>
      </div>

      <div className="mt-8">
        {isLoading ? (
          <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-3 xl:grid-cols-4" aria-busy="true" aria-label="Loading results">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i}>
                <div className="aspect-[4/5] animate-pulse rounded-2xl bg-paper" />
                <div className="mt-3 h-4 w-3/4 animate-pulse rounded bg-paper" />
                <div className="mt-2 h-3 w-1/2 animate-pulse rounded bg-paper" />
              </div>
            ))}
          </div>
        ) : loadError ? (
          <div role="alert" className="mx-auto max-w-md py-20 text-center">
            <h2 className="font-display text-[32px] leading-none">Search isn&rsquo;t responding.</h2>
            <p className="mt-3 text-sm text-body">Check your connection and try again.</p>
            <Button variant="secondary" className="mt-6" onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </Button>
          </div>
        ) : products.length === 0 ? (
          <div className="mx-auto max-w-md py-20 text-center">
            <h2 className="font-display text-[32px] leading-none">Nothing matches these filters.</h2>
            <p className="mt-3 text-sm text-body">Try removing a filter or searching for something broader.</p>
            <Button
              variant="secondary"
              className="mt-6"
              onClick={() => {
                setSearchInput('');
                setSearchParams({});
                setSelectedGender('ALL');
                setSelectedCategory('ALL');
                setSelectedColor('ALL');
              }}
            >
              Clear search and filters
            </Button>
          </div>
        ) : (
          <>
            <ProductGrid products={products} priorityCount={4} />
            {totalPages > 1 && (
              <nav aria-label="Pagination" className="mt-14 flex items-center justify-center gap-2">
                <button
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={page === 0}
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-line text-ink transition-colors hover:border-ink disabled:cursor-not-allowed disabled:opacity-30"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="px-4 text-sm text-body">
                  Page {page + 1} of {totalPages}
                </span>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  disabled={page >= totalPages - 1}
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-line text-ink transition-colors hover:border-ink disabled:cursor-not-allowed disabled:opacity-30"
                  aria-label="Next page"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </nav>
            )}
          </>
        )}
      </div>
    </div>
  );
};
