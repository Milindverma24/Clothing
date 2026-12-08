import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { useAuth } from '../../context/AuthContext';
import { getRecommendations, type GenderFilter } from '../../services/discoveryApi';
import { getRecentlyViewed } from '../../utils/shopperSignals';
import { ChatProductGrid, ChatProductSkeleton } from './ChatProductCard';
import { type ChatProduct, fromSearchItem } from './chatProduct';

/**
 * Personalised picks with the reason for each. Signals: the bag, saved items and recently
 * viewed pieces on this device, plus the customer's own past orders when signed in.
 */
export const RecommendationsPanel: React.FC<{
  onOpenProduct: (product: ChatProduct) => void;
  onBrowse: () => void;
}> = ({ onOpenProduct, onBrowse }) => {
  const { cart, wishlist } = useShop();
  const { isAuthenticated } = useAuth();
  const [gender, setGender] = useState<GenderFilter>('ALL');
  const [viewed] = useState(() => getRecentlyViewed());

  const signals = useMemo(
    () => ({
      viewed,
      cart: [...new Set(cart.map((c) => c.productId))],
      wishlist: [...wishlist],
    }),
    [viewed, cart, wishlist]
  );

  const recs = useQuery({
    queryKey: ['chat-recommendations', gender, signals, isAuthenticated],
    queryFn: () => getRecommendations(signals, gender, 6),
    staleTime: 60_000,
  });

  const data = recs.data;

  return (
    <section aria-label="Recommendations" className="w-full space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div role="radiogroup" aria-label="Recommend for" className="inline-flex p-0.5 rounded-full bg-[var(--brand-canvas-soft)]">
          {(['ALL', 'Men', 'Women'] as GenderFilter[]).map((g) => (
            <button
              key={g}
              type="button"
              role="radio"
              aria-checked={gender === g}
              onClick={() => setGender(g)}
              className={`h-8 px-3.5 rounded-full text-[12px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black ${
                gender === g ? 'bg-black text-white' : 'text-[var(--brand-body)] hover:text-black'
              }`}
            >
              {g === 'ALL' ? 'All' : g}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => recs.refetch()}
          disabled={recs.isFetching}
          aria-label="Refresh recommendations"
          className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--brand-body)] hover:text-black hover:bg-[var(--brand-canvas-soft)] disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${recs.isFetching ? 'motion-safe:animate-spin' : ''}`} strokeWidth={1.75} />
        </button>
      </div>

      {data && (
        <p className="text-[12px] text-[var(--brand-body)]">
          {data.personalized
            ? `Based on ${humanJoin(data.basedOn)}.`
            : 'Save a few pieces or add them to your bag and these will start to reflect your taste.'}
        </p>
      )}

      {recs.isLoading ? (
        <ChatProductSkeleton count={4} />
      ) : recs.isError ? (
        <div role="alert" className="rounded-lg border border-[var(--brand-border)] p-3 text-[12px] space-y-2">
          <p className="text-[var(--semantic-error)]">We could not load recommendations right now.</p>
          <button type="button" onClick={() => recs.refetch()} className="h-8 px-3 rounded-full bg-black text-white text-[12px] font-semibold">
            Try again
          </button>
        </div>
      ) : !data || data.sections.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--brand-border-strong)] p-4 text-center space-y-2">
          <p className="text-[13px] font-semibold text-black">Nothing to suggest yet</p>
          <button type="button" onClick={onBrowse} className="h-9 px-4 rounded-full bg-black text-white text-[12px] font-semibold">
            Browse the catalog
          </button>
        </div>
      ) : (
        <div className={`space-y-5 transition-opacity ${recs.isFetching ? 'opacity-70' : ''}`}>
          {data.sections.map((section) => (
            <div key={section.id} className="space-y-2">
              <div>
                <h4 className="text-[13px] font-bold text-black">{section.title}</h4>
                <p className="text-[11px] text-[var(--brand-muted)]">{section.subtitle}</p>
              </div>
              <ChatProductGrid
                products={section.items.map((item) => ({ product: fromSearchItem(item.product), reason: item.reason }))}
                onOpen={onOpenProduct}
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

function humanJoin(parts: string[]) {
  if (parts.length <= 1) return parts[0] || 'your activity';
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}
