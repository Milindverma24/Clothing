import React from 'react';
import { ArrowUpLeft, Clock, Search } from 'lucide-react';
import { formatInr } from '../../utils/orderStatus';
import { handleImageError, productImage } from './chatProduct';
import type { TypeaheadItem } from './useTypeahead';

/** Listbox shown above the composer. Keyboard handling lives with the input (combobox pattern). */
export const SearchTypeahead: React.FC<{
  id: string;
  items: TypeaheadItem[];
  activeIndex: number;
  onSelect: (item: TypeaheadItem) => void;
  onHover: (index: number) => void;
  onClearRecent?: () => void;
}> = ({ id, items, activeIndex, onSelect, onHover, onClearRecent }) => {
  if (items.length === 0) return null;
  const showingRecent = items[0].kind === 'recent';
  const firstProduct = items.findIndex((i) => i.kind === 'product');

  return (
    <div className="absolute left-0 right-0 bottom-full mb-2 bg-white rounded-xl border border-[var(--brand-border)] shadow-[0_4px_16px_rgba(0,0,0,0.08)] overflow-hidden z-10">
      <div className="flex items-center justify-between px-3 pt-2.5 pb-1">
        <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--brand-muted)]">
          {showingRecent ? 'Recent searches' : 'Suggestions'}
        </span>
        {showingRecent && onClearRecent && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onClearRecent}
            className="text-[11px] font-medium text-[var(--brand-body)] hover:text-black underline underline-offset-2"
          >
            Clear
          </button>
        )}
      </div>
      <ul id={id} role="listbox" aria-label="Search suggestions" className="pb-1.5">
        {items.map((item, index) => (
          <React.Fragment key={item.key}>
            {index === firstProduct && index > 0 && (
              <li role="presentation" className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--brand-muted)]">
                Products
              </li>
            )}
            <li
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === activeIndex}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => onHover(index)}
              onClick={() => onSelect(item)}
              className={`mx-1.5 px-2 rounded-lg flex items-center gap-2.5 cursor-pointer ${
                item.kind === 'product' ? 'py-1.5' : 'h-9'
              } ${index === activeIndex ? 'bg-[var(--brand-canvas-soft)]' : ''}`}
            >
              {item.kind === 'product' ? (
                <>
                  <img
                    src={productImage(item.product)}
                    alt=""
                    onError={handleImageError(item.product)}
                    className="w-9 h-11 rounded-md object-cover bg-[var(--brand-canvas-soft)] flex-shrink-0"
                  />
                  <span className="flex-1 min-w-0">
                    <span className="block text-[12px] font-medium text-black truncate">{item.label}</span>
                    {item.product.basePrice != null && (
                      <span className="block text-[11px] text-[var(--brand-body)] tabular-nums">{formatInr(item.product.basePrice)}</span>
                    )}
                  </span>
                </>
              ) : (
                <>
                  {item.kind === 'recent' ? (
                    <Clock className="w-3.5 h-3.5 text-[var(--brand-muted)]" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <Search className="w-3.5 h-3.5 text-[var(--brand-muted)]" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span className="flex-1 text-[13px] text-black truncate">{item.label}</span>
                  <ArrowUpLeft className="w-3.5 h-3.5 text-[var(--brand-subtle)]" strokeWidth={1.75} aria-hidden="true" />
                </>
              )}
            </li>
          </React.Fragment>
        ))}
      </ul>
      <p className="hidden sm:block border-t border-[var(--brand-border)] px-3 py-1.5 text-[10px] text-[var(--brand-muted)]">
        Up and down to choose, Enter to open. Or just press Enter to ask Nova.
      </p>
    </div>
  );
};
