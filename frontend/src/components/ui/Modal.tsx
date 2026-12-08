import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

export interface ModalProps {
  open: boolean;
  title: string;
  description?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  /** Wider dialogs for detail views. */
  size?: 'md' | 'lg';
  /** While true, Escape and the backdrop do not close the dialog (e.g. during a save). */
  busy?: boolean;
}

/**
 * Accessible dialog shell: labelled, closes on Escape or backdrop click, moves focus inside on open
 * and back to the trigger on close, and locks page scroll underneath. Full-height sheet on phones.
 */
export const Modal: React.FC<ModalProps> = ({ open, title, description, onClose, children, size = 'md', busy = false }) => {
  const titleId = useId();
  const descId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  const busyRef = useRef(busy);
  useEffect(() => {
    closeRef.current = onClose;
    busyRef.current = busy;
  });

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const first = panelRef.current?.querySelector<HTMLElement>(
      'input, select, textarea, button:not([data-modal-close]), [href], [tabindex]:not([tabindex="-1"])'
    );
    (first || panelRef.current)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busyRef.current) closeRef.current();
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      previouslyFocused?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={`relative w-full ${size === 'lg' ? 'sm:max-w-2xl' : 'sm:max-w-lg'} max-h-[92vh] overflow-y-auto bg-white rounded-t-2xl sm:rounded-2xl border border-[var(--brand-border)] shadow-2xl p-5 sm:p-7 focus:outline-none`}
      >
        <div className="flex items-start justify-between gap-4 mb-5">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg sm:text-xl font-semibold tracking-tight text-black">
              {title}
            </h2>
            {description && (
              <div id={descId} className="mt-1 text-sm text-[var(--brand-body)]">
                {description}
              </div>
            )}
          </div>
          <button
            type="button"
            data-modal-close
            onClick={onClose}
            disabled={busy}
            aria-label="Close"
            className="shrink-0 w-10 h-10 -mr-2 -mt-1 rounded-full flex items-center justify-center hover:bg-[var(--brand-canvas-soft)] disabled:opacity-40"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};
