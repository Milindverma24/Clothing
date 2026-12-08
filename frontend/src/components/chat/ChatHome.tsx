import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ChevronRight, Compass, Headphones, Heart, Ruler, Search, ShoppingBag, Truck, Undo2 } from 'lucide-react';
import { getDiscovery } from '../../services/discoveryApi';
import { getRecentSearches } from '../../utils/shopperSignals';
import { ChatProductCard, ChatProductSkeleton } from './ChatProductCard';
import { type ChatProduct, fromSearchItem } from './chatProduct';
import type { FinderPreset } from './ProductFinder';

export type HelpAction = 'track' | 'return' | 'size' | 'cart' | 'wishlist' | 'support';

const HELP: { id: HelpAction; label: string; hint: string; Icon: typeof Truck }[] = [
  { id: 'track', label: 'Track an order', hint: 'Live status and delivery date', Icon: Truck },
  { id: 'return', label: 'Return an order', hint: 'Start a return in a few taps', Icon: Undo2 },
  { id: 'size', label: 'Find my size', hint: 'Size charts and fit advice', Icon: Ruler },
  { id: 'cart', label: 'My bag', hint: 'Review items and totals', Icon: ShoppingBag },
  { id: 'wishlist', label: 'Saved items', hint: 'Pieces you have saved', Icon: Heart },
  { id: 'support', label: 'Talk to support', hint: 'Reach a person on our team', Icon: Headphones },
];

function greeting(name?: string | null) {
  const h = new Date().getHours();
  const part = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  return name ? `${part}, ${name}` : part;
}

/** First screen of the assistant: search, live catalog highlights and account help. */
export const ChatHome: React.FC<{
  firstName?: string | null;
  cartCount: number;
  savedCount: number;
  disabled?: boolean;
  onSearch: (preset?: FinderPreset) => void;
  onRecommend: () => void;
  onHelp: (action: HelpAction) => void;
  onOpenProduct: (product: ChatProduct) => void;
  onNavigate: (path: string) => void;
}> = ({ firstName, cartCount, savedCount, disabled, onSearch, onRecommend, onHelp, onOpenProduct, onNavigate }) => {
  const discovery = useQuery({
    queryKey: ['chat-discovery', 'ALL'],
    queryFn: () => getDiscovery('ALL'),
    staleTime: 5 * 60_000,
  });
  const recent = getRecentSearches().slice(0, 3);
  const popular = (discovery.data?.popularSearches || []).filter(
    (f) => !recent.some((r) => r.toLowerCase() === f.value.toLowerCase())
  );

  return (
    <div className="space-y-6 pb-2">
      <div className="space-y-1 pt-1">
        <h2 className="text-[20px] leading-tight font-bold tracking-[-0.01em] text-black">{greeting(firstName)}</h2>
        <p className="text-[13px] text-[var(--brand-body)]">I can find pieces for you, check your size, and take care of orders and returns.</p>
      </div>

      {/* Primary entry points */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onSearch()}
          className="group text-left p-3.5 rounded-xl bg-black text-white hover:bg-[var(--brand-primary-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 disabled:opacity-60"
        >
          <Search className="w-5 h-5 mb-3" strokeWidth={1.75} aria-hidden="true" />
          <span className="block text-[13px] font-semibold">Search products</span>
          <span className="block text-[11px] text-white/70 mt-0.5">By type, price, colour or occasion</span>
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={onRecommend}
          className="group text-left p-3.5 rounded-xl border border-[var(--brand-border)] hover:border-black transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 disabled:opacity-60"
        >
          <Compass className="w-5 h-5 mb-3" strokeWidth={1.75} aria-hidden="true" />
          <span className="block text-[13px] font-semibold text-black">Recommended for you</span>
          <span className="block text-[11px] text-[var(--brand-muted)] mt-0.5">Picked from your bag and taste</span>
        </button>
      </div>

      {/* Searches */}
      <div className="space-y-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--brand-muted)]">
          {recent.length ? 'Your recent searches' : 'Popular right now'}
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {recent.map((r) => (
            <button
              key={`r-${r}`}
              type="button"
              disabled={disabled}
              onClick={() => onSearch({ query: r })}
              className="h-8 px-3 rounded-full bg-[var(--brand-canvas-soft)] text-[12px] font-medium hover:bg-[var(--brand-border)] transition-colors disabled:opacity-60"
            >
              {r}
            </button>
          ))}
          {discovery.isLoading
            ? Array.from({ length: 5 }).map((_, i) => (
                <span key={i} className="h-8 w-24 rounded-full bg-[var(--brand-canvas-soft)] motion-safe:animate-pulse" aria-hidden="true" />
              ))
            : popular.slice(0, recent.length ? 5 : 8).map((f) => (
                <button
                  key={f.value}
                  type="button"
                  disabled={disabled}
                  onClick={() => onSearch({ query: f.value })}
                  className="h-8 px-3 rounded-full border border-[var(--brand-border)] text-[12px] font-medium hover:border-black transition-colors disabled:opacity-60"
                >
                  {f.label}
                </button>
              ))}
        </div>
      </div>

      {/* New arrivals rail */}
      {!discovery.isError && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--brand-muted)]">New arrivals</h3>
            <button
              type="button"
              onClick={() => onNavigate('/collections/new-arrivals')}
              className="text-[12px] font-semibold flex items-center gap-0.5 hover:underline underline-offset-2"
            >
              See all <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
          {discovery.isLoading ? (
            <ChatProductSkeleton count={3} compact />
          ) : (
            <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 scroll-px-4 pb-1 snap-x" role="list">
              {(discovery.data?.newArrivals || []).map((p) => (
                <div key={p.id} role="listitem" className="snap-start">
                  <ChatProductCard product={fromSearchItem(p)} compact onOpen={onOpenProduct} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Account help */}
      <div className="space-y-1">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--brand-muted)] pb-1">Orders and help</h3>
        <ul className="rounded-xl border border-[var(--brand-border)] divide-y divide-[var(--brand-border)] overflow-hidden">
          {HELP.map(({ id, label, hint, Icon }) => {
            const count = id === 'cart' ? cartCount : id === 'wishlist' ? savedCount : 0;
            return (
              <li key={id}>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onHelp(id)}
                  className="w-full min-h-12 flex items-center gap-3 px-3 py-2.5 text-left hover:bg-[var(--brand-canvas-softer)] transition-colors focus-visible:outline-none focus-visible:bg-[var(--brand-canvas-soft)] disabled:opacity-60"
                >
                  <span className="w-8 h-8 rounded-full bg-[var(--brand-canvas-soft)] flex items-center justify-center flex-shrink-0">
                    <Icon className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[13px] font-semibold text-black">{label}</span>
                    <span className="block text-[11px] text-[var(--brand-muted)] truncate">{hint}</span>
                  </span>
                  {count > 0 && (
                    <span className="min-w-5 h-5 px-1.5 rounded-full bg-black text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {count}
                    </span>
                  )}
                  <ChevronRight className="w-4 h-4 text-[var(--brand-subtle)]" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
};
