import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { requestOrderReturnApi } from '../../services/authApi';
import { accountKeys } from '../../hooks/useAccountData';
import { useShop } from '../../context/ShopContext';
import { RETURN_REASONS, formatInr } from '../../utils/orderStatus';
import type { Order } from '../../types';

/**
 * Return request for a whole order. Eligibility, the return window and the ₹5,000 review rule are
 * enforced by the server; `needsApproval` only sets expectations before submitting.
 */
export const ReturnRequestModal: React.FC<{
  order: Order | null;
  needsApproval?: boolean;
  onClose: () => void;
}> = ({ order, needsApproval, onClose }) => {
  const queryClient = useQueryClient();
  const { showToast } = useShop();
  const [reason, setReason] = useState('');
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = useMutation({
    mutationFn: () => requestOrderReturnApi(order!.id, { reason, comment: comment.trim() || undefined }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: accountKeys.all });
      showToast(
        updated.returnStatus === 'AWAITING_APPROVAL'
          ? 'Return request sent for review'
          : 'Return request submitted'
      );
      setReason('');
      setComment('');
      onClose();
    },
    onError: (err: Error) => setError(err.message || 'We could not submit your return. Please try again.'),
  });

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!reason) return setError('Choose a reason for the return.');
    submit.mutate();
  };

  const ref = order?.orderNumber || (order ? `#${order.id}` : '');

  return (
    <Modal
      open={Boolean(order)}
      title="Return order"
      description={order ? `${ref} · ${order.items.length} item${order.items.length === 1 ? '' : 's'} · ${formatInr(order.total)}` : undefined}
      onClose={onClose}
      busy={submit.isPending}
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {needsApproval && (
          <p className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-900">
            Returns on orders over ₹5,000 are reviewed by our team before they are approved. We will
            let you know the decision by email and in your notifications.
          </p>
        )}
        <fieldset>
          <legend className="text-xs font-semibold text-black mb-2">Why are you returning it?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {RETURN_REASONS.map((r) => (
              <label
                key={r}
                className={`flex items-center gap-2.5 min-h-11 px-3 rounded-lg border cursor-pointer text-sm transition-colors ${
                  reason === r ? 'border-black bg-[var(--brand-canvas-soft)]' : 'border-[var(--brand-border)] hover:border-black'
                }`}
              >
                <input
                  type="radio"
                  name="return-reason"
                  value={r}
                  checked={reason === r}
                  onChange={() => setReason(r)}
                  className="accent-black"
                />
                {r}
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <label htmlFor="return-comment" className="block text-xs font-semibold text-black mb-1.5">
            Anything else we should know? <span className="font-normal text-[var(--brand-muted)]">(optional)</span>
          </label>
          <textarea
            id="return-comment"
            rows={3}
            maxLength={500}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="For example, the size you would prefer next time"
            className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--brand-canvas-soft)] text-base sm:text-sm border border-transparent focus:outline-none focus:bg-white focus:border-black"
          />
        </div>
        {error && (
          <p role="alert" className="text-sm text-rose-700">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="subtle" size="sm" onClick={onClose} disabled={submit.isPending}>
            Keep order
          </Button>
          <Button type="submit" size="sm" disabled={submit.isPending}>
            {submit.isPending ? 'Submitting...' : 'Submit return'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
