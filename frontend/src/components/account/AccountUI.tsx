import React from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { orderStatusLabel, returnStatusLabel, statusToneClasses } from '../../utils/orderStatus';

/** Title row for an account section, with an optional action on the right. */
export const SectionHeader: React.FC<{ title: string; subtitle?: string; action?: React.ReactNode }> = ({
  title,
  subtitle,
  action,
}) => (
  <div className="flex flex-wrap items-end justify-between gap-3 pb-4 mb-6 border-b border-[var(--brand-border)]">
    <div>
      <h2 className="font-display text-[28px] leading-none text-ink sm:text-[32px]">{title}</h2>
      {subtitle && <p className="mt-1 text-sm text-[var(--brand-body)]">{subtitle}</p>}
    </div>
    {action}
  </div>
);

export const Card: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <div className={`bg-white border border-[var(--brand-border)] rounded-2xl ${className}`}>{children}</div>
);

export const EmptyState: React.FC<{
  icon: React.ElementType;
  title: string;
  message: string;
  action?: React.ReactNode;
}> = ({ icon: Icon, title, message, action }) => (
  <div className="py-14 px-6 text-center border border-dashed border-[var(--brand-border-strong)] rounded-2xl">
    <Icon className="w-10 h-10 mx-auto mb-3 text-[var(--brand-subtle)]" strokeWidth={1.5} aria-hidden="true" />
    <h3 className="text-base font-semibold text-black">{title}</h3>
    <p className="mt-1 text-sm text-[var(--brand-body)] max-w-sm mx-auto">{message}</p>
    {action && <div className="mt-5">{action}</div>}
  </div>
);

export const ErrorState: React.FC<{ message?: string; onRetry: () => void }> = ({ message, onRetry }) => (
  <div role="alert" className="p-5 rounded-2xl border border-rose-200 bg-rose-50 text-sm flex flex-wrap items-center gap-3">
    <AlertCircle className="w-5 h-5 text-rose-700 shrink-0" aria-hidden="true" />
    <span className="flex-1 text-rose-900">{message || 'We could not load this right now.'}</span>
    <button
      type="button"
      onClick={onRetry}
      className="h-9 px-4 rounded-full border border-rose-300 bg-white text-sm font-semibold text-rose-900 hover:bg-rose-100"
    >
      Try again
    </button>
  </div>
);

export const SkeletonRows: React.FC<{ rows?: number; height?: string }> = ({ rows = 3, height = 'h-24' }) => (
  <div className="space-y-3" aria-hidden="true">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className={`${height} rounded-2xl bg-[var(--brand-canvas-soft)] animate-pulse`} />
    ))}
  </div>
);

/** Order or return status as a labelled pill (never colour alone). */
export const StatusPill: React.FC<{ status?: string | null; kind?: 'order' | 'return' }> = ({ status, kind = 'order' }) => (
  <span
    className={`inline-flex items-center h-6 px-2.5 rounded-full border text-[11px] font-semibold ${statusToneClasses(status)}`}
  >
    {kind === 'return' ? returnStatusLabel(status) : orderStatusLabel(status)}
  </span>
);

/** Text field with a visible label, used by every account form. */
export const Field: React.FC<
  React.InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string }
> = ({ label, hint, error, id, className = '', ...props }) => {
  const fieldId = id || `field-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return (
    <div className={className}>
      <label htmlFor={fieldId} className="block text-xs font-semibold text-black mb-1.5">
        {label}
      </label>
      <input
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={hint || error ? `${fieldId}-help` : undefined}
        className={`w-full h-11 px-3.5 rounded-lg bg-[var(--brand-canvas-soft)] text-base sm:text-sm text-black placeholder:text-[var(--brand-subtle)] border focus:outline-none focus:bg-white focus:border-black transition-colors ${
          error ? 'border-rose-500' : 'border-transparent'
        }`}
        {...props}
      />
      {(hint || error) && (
        <p id={`${fieldId}-help`} className={`mt-1 text-xs ${error ? 'text-rose-700' : 'text-[var(--brand-muted)]'}`}>
          {error || hint}
        </p>
      )}
    </div>
  );
};

/** A navigation link styled as a small pill button (a link must not wrap a <button>). */
export const ButtonLink: React.FC<{ to: string; children: React.ReactNode; variant?: 'primary' | 'secondary' }> = ({
  to,
  children,
  variant = 'primary',
}) => (
  <Link
    to={to}
    className={`inline-flex items-center justify-center gap-1.5 min-h-11 px-5 rounded-full text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 ${
      variant === 'primary' ? 'bg-black text-white hover:bg-[#1a1a1a]' : 'bg-white text-black border border-black hover:bg-[#f4f4f4]'
    }`}
  >
    {children}
  </Link>
);
