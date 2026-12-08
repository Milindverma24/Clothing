import React from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, PenLine, Star } from 'lucide-react';
import { Button } from '../ui/Button';
import { Card, EmptyState, ErrorState, SectionHeader, SkeletonRows } from './AccountUI';
import { imageFallback, usePendingReviewTargets } from './accountHelpers';
import type { ReviewTarget } from './ReviewModal';
import { useAccountReviews } from '../../hooks/useAccountData';
import { formatOrderDate } from '../../utils/orderStatus';

const REVIEW_STATUS: Record<string, { label: string; tone: string }> = {
  APPROVED: { label: 'Published', tone: 'text-emerald-800' },
  PENDING: { label: 'Awaiting moderation', tone: 'text-amber-900' },
  FLAGGED: { label: 'Under review', tone: 'text-amber-900' },
  HIDDEN: { label: 'Not published', tone: 'text-[var(--brand-muted)]' },
};

export const Stars: React.FC<{ rating: number }> = ({ rating }) => (
  <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${rating} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((n) => (
      <Star key={n} className={`w-3.5 h-3.5 ${n <= rating ? 'fill-black text-black' : 'text-[var(--brand-border-strong)]'}`} aria-hidden="true" />
    ))}
  </span>
);

export const ReviewsTab: React.FC<{ onReview: (target: ReviewTarget) => void }> = ({ onReview }) => {
  const reviews = useAccountReviews();
  const pending = usePendingReviewTargets();

  return (
    <div className="space-y-8">
      {pending.length > 0 && (
        <section>
          <SectionHeader title="Waiting for your review" subtitle="Pieces you have received. Your review helps others choose the right fit." />
          <ul className="grid gap-3 sm:grid-cols-2">
            {pending.map((t) => (
              <li key={t.productId}>
                <Card className="p-3 flex items-center gap-3">
                  <img src={t.image} alt="" className="w-14 h-[72px] rounded-lg object-cover bg-[var(--brand-canvas-soft)]" />
                  <p className="flex-1 min-w-0 text-sm font-medium text-black line-clamp-2">{t.name}</p>
                  <Button size="sm" variant="secondary" onClick={() => onReview(t)} aria-label={`Write a review for ${t.name}`}>
                    <PenLine className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" /> Review
                  </Button>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <SectionHeader title="Your reviews" />
        {reviews.isPending ? (
          <SkeletonRows rows={2} height="h-32" />
        ) : reviews.isError ? (
          <ErrorState message="We could not load your reviews." onRetry={() => reviews.refetch()} />
        ) : (reviews.data || []).length === 0 ? (
          <EmptyState
            icon={Star}
            title="No reviews yet"
            message={
              pending.length
                ? 'Pick a piece above to write your first review.'
                : 'Once an order is delivered you can review the pieces in it.'
            }
          />
        ) : (
          <ul className="space-y-3">
            {(reviews.data || []).map((r) => {
              const status = REVIEW_STATUS[r.status] || { label: r.status, tone: 'text-[var(--brand-muted)]' };
              const href = `/products/${r.productSlug || r.productId}`;
              return (
                <li key={r.id}>
                  <Card className="p-4 sm:p-5 flex gap-4">
                    <Link to={href} className="shrink-0">
                      <img
                        src={r.productImage || `/images/${r.productId}.jpg`}
                        alt={r.productName}
                        onError={imageFallback}
                        className="w-16 h-20 rounded-lg object-cover bg-[var(--brand-canvas-soft)]"
                      />
                    </Link>
                    <div className="flex-1 min-w-0">
                      <Link to={href} className="text-xs text-[var(--brand-body)] hover:underline underline-offset-2 line-clamp-1">
                        {r.productName}
                      </Link>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <Stars rating={r.rating} />
                        {r.verifiedPurchase && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-black">
                            <BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" /> Verified purchase
                          </span>
                        )}
                        <span className={`text-xs font-semibold ${status.tone}`}>{status.label}</span>
                      </div>
                      {r.title && <p className="mt-2 text-sm font-semibold text-black">{r.title}</p>}
                      {r.comment && <p className="mt-1 text-sm text-[var(--brand-body)] whitespace-pre-line">{r.comment}</p>}
                      <p className="mt-2 text-xs text-[var(--brand-muted)]">{formatOrderDate(r.createdAt)}</p>
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};
