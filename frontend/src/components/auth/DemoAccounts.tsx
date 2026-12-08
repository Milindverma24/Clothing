import React from 'react';

/**
 * Development-only shortcuts that sign in with the seeded demo accounts.
 * Render this only behind `import.meta.env.DEV` so the credentials are
 * dropped from production bundles.
 */
export const DemoAccounts: React.FC<{
  onLogin: (email: string, password: string, admin: boolean) => void;
  disabled?: boolean;
}> = ({ onLogin, disabled }) => (
  <div className="mt-6 rounded-xl border border-dashed border-line-strong px-4 py-3">
    <p className="text-xs text-muted">Development only: demo accounts</p>
    <div className="mt-2 flex flex-wrap gap-2">
      <button
        type="button"
        disabled={disabled}
        onClick={() => onLogin('milind@example.com', 'password123', false)}
        className="min-h-9 rounded-full bg-paper px-3 text-xs text-ink hover:bg-paper-deep disabled:opacity-50"
      >
        Customer
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onLogin('admin@clothing.com', 'admin123', true)}
        className="min-h-9 rounded-full bg-paper px-3 text-xs text-ink hover:bg-paper-deep disabled:opacity-50"
      >
        Admin
      </button>
    </div>
  </div>
);
