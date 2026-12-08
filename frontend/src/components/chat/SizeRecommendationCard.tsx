import React from 'react';
import { Check } from 'lucide-react';
import { SizeGuideVisual } from './SizeGuideVisual';

/** Backend-calculated size recommendation with the measurements it was based on. */
export const SizeRecommendationCard: React.FC<{
  data: any;
  /** True when a full SIZE_CHART card is already in the same message. */
  chartShownSeparately: boolean;
  onSelectSize: (size: string) => void;
  onSendMessage: (text: string) => void;
}> = ({ data, chartShownSeparately, onSelectSize, onSendMessage }) => {
  const size = data?.recommendedSize || 'M';
  const measurements = data?.matchedMeasurements && Object.keys(data.matchedMeasurements).length > 0 ? data.matchedMeasurements : null;

  return (
    <div className="bg-white rounded-xl border border-black text-[12px] p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-full bg-black text-white flex items-center justify-center" aria-hidden="true">
            <Check className="w-4 h-4" strokeWidth={2} />
          </span>
          <div>
            <p className="text-[14px] font-bold text-black">
              Your size: <span className="underline decoration-2 underline-offset-2">{size}</span>
            </p>
            <p className="text-[11px] text-[var(--brand-muted)]">{data?.chartName || 'Size guide'}</p>
          </div>
        </div>
        <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-[var(--brand-canvas-soft)] text-black">
          {data?.fit || 'Regular fit'}
        </span>
      </div>

      {measurements && (
        <div className="rounded-lg bg-[var(--brand-canvas-softer)] border border-[var(--brand-border)] p-2.5 space-y-1.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--brand-muted)]">How you compare</p>
          {Object.entries(measurements).map(([name, info]: [string, any]) => (
            <div key={name} className="flex justify-between items-center text-[11px]">
              <span className="text-[var(--brand-body)] capitalize">{name}</span>
              <span className="tabular-nums">
                <span className="font-semibold text-black">{info.formatted || `${info.min}-${info.max}"`}</span>
                <span className="text-[var(--brand-muted)] ml-1.5">
                  (you: {info.user}
                  {info.unit === 'CM' ? ' cm' : '"'})
                </span>
              </span>
            </div>
          ))}
        </div>
      )}

      <p className="text-[11px] text-[var(--brand-muted)] leading-snug">
        Based on the size chart for this item. Fit can vary by style, so check the product notes too.
      </p>

      {data?.sizeChart && !chartShownSeparately && (
        <div className="pt-2 border-t border-[var(--brand-border)]">
          <SizeGuideVisual
            chart={data.sizeChart}
            highlightSize={size}
            onSelectSize={onSelectSize}
            onFindMySizeClick={() => onSendMessage('Find My Size')}
            onSendMessage={onSendMessage}
          />
        </div>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => onSelectSize(size)}
          className="flex-1 h-9 rounded-full bg-black text-white text-[12px] font-semibold hover:bg-[var(--brand-primary-hover)] transition-colors"
        >
          Select size {size}
        </button>
        <button
          type="button"
          onClick={() => onSendMessage('Show size chart')}
          className="h-9 px-3.5 rounded-full border border-[var(--brand-border-strong)] text-[12px] font-semibold hover:border-black transition-colors"
        >
          Full chart
        </button>
      </div>
    </div>
  );
};
