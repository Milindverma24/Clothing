import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { submitReviewApi } from '../../services/authApi';
import { accountKeys } from '../../hooks/useAccountData';
import { useShop } from '../../context/ShopContext';

export interface ReviewTarget {
  productId: number;
  name: string;
  image?: string;
}

const RATING_WORDS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

/** Rate and review a piece from a received order. The server marks verified purchases itself. */
export const ReviewModal: React.FC<{ target: ReviewTarget | null; onClose: () => void }> = ({ target, onClose }) => {
  const queryClient = useQueryClient();
  const { showToast } = useShop();
  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = useMutation({
    mutationFn: () => submitReviewApi({ productId: target!.productId, rating, title: title.trim(), comment: comment.trim() }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: accountKeys.reviews });
      showToast('Thanks, your review was posted');
      setRating(0);
      setTitle('');
      setComment('');
      onClose();
    },
    onError: (err: Error) => setError(err.message || 'We could not post your review. Please try again.'),
  });

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (rating < 1) return setError('Choose a star rating.');
    if (!title.trim() || !comment.trim()) return setError('Add a headline and a few words about the piece.');
    submit.mutate();
  };

  return (
    <Modal open={Boolean(target)} title="Write a review" description={target?.name} onClose={onClose} busy={submit.isPending}>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {target?.image && (
          <img src={target.image} alt="" className="w-16 aspect-[4/5] object-cover rounded-lg bg-[var(--brand-canvas-soft)]" />
        )}
        <fieldset>
          <legend className="text-xs font-semibold text-black mb-1.5">Your rating</legend>
          <div className="flex items-center gap-1" role="radiogroup" aria-label="Rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={rating === n}
                aria-label={`${n} star${n > 1 ? 's' : ''}, ${RATING_WORDS[n]}`}
                onClick={() => setRating(n)}
                className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-[var(--brand-canvas-soft)]"
              >
                <Star className={`w-6 h-6 ${n <= rating ? 'fill-black text-black' : 'text-[var(--brand-border-strong)]'}`} aria-hidden="true" />
              </button>
            ))}
            <span className="ml-2 text-sm text-[var(--brand-body)]">{RATING_WORDS[rating]}</span>
          </div>
        </fieldset>
        <div>
          <label htmlFor="review-title" className="block text-xs font-semibold text-black mb-1.5">Headline</label>
          <input
            id="review-title"
            value={title}
            maxLength={120}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Great fit, soft fabric"
            className="w-full h-11 px-3.5 rounded-lg bg-[var(--brand-canvas-soft)] text-base sm:text-sm border border-transparent focus:outline-none focus:bg-white focus:border-black"
          />
        </div>
        <div>
          <label htmlFor="review-comment" className="block text-xs font-semibold text-black mb-1.5">Your review</label>
          <textarea
            id="review-comment"
            rows={4}
            value={comment}
            maxLength={2000}
            onChange={(e) => setComment(e.target.value)}
            placeholder="How did it fit? How does the fabric feel? Would you recommend it?"
            className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--brand-canvas-soft)] text-base sm:text-sm border border-transparent focus:outline-none focus:bg-white focus:border-black"
          />
          <p className="mt-1 text-xs text-[var(--brand-muted)] text-right">{comment.length}/2000</p>
        </div>
        {error && (
          <p role="alert" className="text-sm text-rose-700">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="subtle" size="sm" onClick={onClose} disabled={submit.isPending}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={submit.isPending}>
            {submit.isPending ? 'Posting...' : 'Post review'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
