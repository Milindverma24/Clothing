import { useQuery } from '@tanstack/react-query';
import { getSearchSuggestionsApi, searchProductsApi } from '../../services/searchApi';
import { getRecentSearches } from '../../utils/shopperSignals';
import { type ChatProduct, fromSearchItem } from './chatProduct';
import { useDebouncedValue } from './useDebouncedValue';

export type TypeaheadItem =
  | { kind: 'recent' | 'suggestion'; key: string; label: string }
  | { kind: 'product'; key: string; label: string; product: ChatProduct };

/** Questions about orders, policies or the account go to the assistant, not the catalog. */
const SERVICE_INTENT =
  /\b(order|orders|return|refund|track|tracking|cancel|policy|policies|ship|shipping|deliver|delivery|payment|pay|coupon|code|account|login|sign|password|support|help|hi|hello|hey|thanks|thank|where|when|why|how)\b/i;

/**
 * Live search assist for the composer: recent searches when empty, then catalog suggestions and
 * the top matching products as the shopper types. Fallback (fuzzy) matches are not offered here.
 */
export function useTypeahead(input: string, enabled: boolean) {
  const q = useDebouncedValue(input.trim(), 200);
  const productish = q.length >= 2 && !SERVICE_INTENT.test(q);

  const suggestions = useQuery({
    queryKey: ['chat-typeahead', 'suggest', q],
    queryFn: () => getSearchSuggestionsApi(q),
    enabled: enabled && productish,
    staleTime: 5 * 60_000,
  });
  const products = useQuery({
    queryKey: ['chat-typeahead', 'products', q],
    queryFn: () => searchProductsApi({ q, size: 3 }),
    enabled: enabled && productish,
    staleTime: 60_000,
  });

  const items: TypeaheadItem[] = [];
  if (enabled && input.trim() === '') {
    getRecentSearches()
      .slice(0, 5)
      .forEach((s) => items.push({ kind: 'recent', key: `recent-${s}`, label: s }));
  } else if (enabled && productish && input.trim() === q) {
    (suggestions.data || []).slice(0, 4).forEach((s) => items.push({ kind: 'suggestion', key: `s-${s}`, label: s }));
    if (products.data && !products.data.fallback) {
      products.data.content.slice(0, 3).forEach((p) =>
        items.push({ kind: 'product', key: `p-${p.id}`, label: p.name, product: fromSearchItem(p) })
      );
    }
  }

  return {
    query: q,
    items,
    loading: enabled && productish && (suggestions.isFetching || products.isFetching),
  };
}
