import React from 'react';
import { Link } from 'react-router-dom';

interface AuthShellProps {
  title: string;
  intro?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  image?: string;
}

/** Split layout for sign-in pages: photograph on the left (large screens), form on the right. */
export const AuthShell: React.FC<AuthShellProps> = ({
  title,
  intro,
  children,
  footer,
  image = '/images/hero-campaign-essentials.jpg',
}) => (
  <div className="mx-auto grid min-h-[calc(100vh-6rem)] max-w-[1440px] lg:grid-cols-2">
    <div className="relative hidden overflow-hidden lg:block">
      <img src={image} alt="" className="absolute inset-0 h-full w-full object-cover" />
    </div>
    <div className="flex items-center justify-center px-4 py-12 sm:px-10">
      <div className="w-full max-w-[400px]">
        <Link to="/" className="mb-10 inline-flex items-center gap-2 lg:hidden" aria-label="Nova home">
          <img src="/shirt.png" alt="" className="h-6 w-6 object-contain" />
          <img
            src="/nova-calligraphy.png"
            srcSet="/nova-calligraphy.png 1x, /nova-calligraphy@2x.png 2x"
            alt="Nova"
            className="h-7 w-auto"
          />
        </Link>
        <h1 className="font-display text-[44px] leading-none text-ink">{title}</h1>
        {intro && <p className="mt-3 text-[15px] text-body">{intro}</p>}
        <div className="mt-8">{children}</div>
        {footer && <div className="mt-8 border-t border-line pt-6 text-sm text-body">{footer}</div>}
      </div>
    </div>
  </div>
);

/** Text field with a visible label, used on the sign-in pages. */
export const AuthField: React.FC<
  React.InputHTMLAttributes<HTMLInputElement> & { label: string; aside?: React.ReactNode; trailing?: React.ReactNode; error?: string }
> = ({ label, aside, trailing, error, id, className, ...props }) => {
  const inputId = id ?? `f-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label htmlFor={inputId} className="text-[13px] font-medium text-ink">
          {label}
        </label>
        {aside}
      </div>
      <div className="relative">
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${inputId}-error` : undefined}
          className={`min-h-12 w-full rounded-lg border bg-white px-4 text-[15px] text-ink placeholder:text-muted focus:outline-none focus:ring-1 ${
            error ? 'border-sale focus:border-sale focus:ring-sale' : 'border-line-strong hover:border-[#a8a6a1] focus:border-ink focus:ring-ink'
          } ${trailing ? 'pr-12' : ''} ${className ?? ''}`}
          {...props}
        />
        {trailing && <div className="absolute inset-y-0 right-1 flex items-center">{trailing}</div>}
      </div>
      {error && (
        <p id={`${inputId}-error`} className="mt-1.5 text-[13px] text-sale">
          {error}
        </p>
      )}
    </div>
  );
};

export const GoogleButton: React.FC<{ onClick: () => void; label?: string }> = ({
  onClick,
  label = 'Continue with Google',
}) => (
  <button
    type="button"
    onClick={onClick}
    className="flex min-h-12 w-full items-center justify-center gap-3 rounded-full border border-line-strong bg-white text-sm font-medium text-ink transition-colors hover:border-ink"
  >
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
    </svg>
    {label}
  </button>
);

export const OrDivider: React.FC<{ label?: string }> = ({ label = 'or' }) => (
  <div className="my-6 flex items-center gap-3 text-[13px] text-muted">
    <span className="h-px flex-1 bg-line" />
    {label}
    <span className="h-px flex-1 bg-line" />
  </div>
);

export const FormError: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div role="alert" className="mb-5 rounded-lg bg-[#fdecec] px-4 py-3 text-[13px] text-sale">
    {children}
  </div>
);
