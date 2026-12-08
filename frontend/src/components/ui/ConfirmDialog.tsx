import React, { useEffect, useId, useRef, useState } from 'react';
import { Button } from './Button';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  confirmVariant?: 'primary' | 'danger';
  /** Shows an optional free-text field (e.g. a rejection note). */
  noteLabel?: string;
  notePlaceholder?: string;
  busy?: boolean;
  error?: string | null;
  onConfirm: (note: string) => void;
  onCancel: () => void;
}

/**
 * Accessible confirmation dialog for destructive or irreversible actions.
 * Escape and the backdrop cancel (unless busy); focus starts on the safe option.
 */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel,
  confirmVariant = 'primary',
  noteLabel,
  notePlaceholder,
  busy = false,
  error,
  onConfirm,
  onCancel,
}) => {
  const [note, setNote] = useState('');
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descId = useId();
  const noteId = useId();

  useEffect(() => {
    if (!open) return;
    setNote('');
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className="w-full max-w-md bg-white rounded-2xl border border-[#e5e5e5] shadow-2xl p-6 space-y-4"
      >
        <h2 id={titleId} className="text-lg font-bold text-black">
          {title}
        </h2>
        <div id={descId} className="text-sm text-[#5e5e5e] leading-relaxed">
          {description}
        </div>

        {noteLabel && (
          <div className="space-y-1.5">
            <label htmlFor={noteId} className="text-xs font-semibold text-black">
              {noteLabel}
            </label>
            <textarea
              id={noteId}
              value={note}
              maxLength={1000}
              rows={3}
              disabled={busy}
              placeholder={notePlaceholder}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3 py-2 bg-[#fcfcfc] border border-[#e5e5e5] rounded-lg text-sm text-black focus:outline-none focus:border-black resize-none"
            />
          </div>
        )}

        {error && (
          <p role="alert" className="text-xs text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
          <Button ref={cancelRef} variant="subtle" size="sm" onClick={onCancel} disabled={busy}>
            Go back
          </Button>
          <Button
            variant={confirmVariant === 'danger' ? 'danger' : 'primary'}
            size="sm"
            onClick={() => onConfirm(note)}
            disabled={busy}
            aria-busy={busy}
          >
            {busy ? 'Working…' : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
};
