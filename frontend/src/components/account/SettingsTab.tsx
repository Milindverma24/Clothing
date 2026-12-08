import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Card, SectionHeader } from './AccountUI';
import { accountKeys } from '../../hooks/useAccountData';
import { updatePreferencesApi } from '../../services/authApi';
import { useAuth } from '../../context/AuthContext';
import { useShop } from '../../context/ShopContext';
import type { User } from '../../types';

type PrefKey = keyof NonNullable<User['preferences']>;

const PREFS: { key: PrefKey; title: string; body: string }[] = [
  { key: 'newDrops', title: 'New drops and early access', body: 'Hear about new collections before they go live.' },
  { key: 'recommendations', title: 'Recommendations', body: 'Occasional picks based on what you browse and buy.' },
  { key: 'newsletter', title: 'Newsletter', body: 'Style notes and store news, at most once a week.' },
];

const Switch: React.FC<{ checked: boolean; disabled?: boolean; labelledBy: string; describedBy?: string; onChange: (v: boolean) => void }> = ({
  checked,
  disabled,
  labelledBy,
  describedBy,
  onChange,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-labelledby={labelledBy}
    aria-describedby={describedBy}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`relative shrink-0 w-12 h-7 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 disabled:opacity-50 ${
      checked ? 'bg-black' : 'bg-[var(--brand-border-strong)]'
    }`}
  >
    <span
      className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : ''}`}
      aria-hidden="true"
    />
  </button>
);

export const SettingsTab: React.FC = () => {
  const { user, refreshUser, deleteAccount } = useAuth();
  const { showToast } = useShop();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState<PrefKey | null>(null);
  const [prefError, setPrefError] = useState<string | null>(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [deactivating, setDeactivating] = useState(false);
  const [deactivateError, setDeactivateError] = useState<string | null>(null);

  if (!user) return null;
  const prefs = user.preferences || { newDrops: false, recommendations: false, newsletter: false };

  const toggle = async (key: PrefKey, value: boolean) => {
    setSaving(key);
    setPrefError(null);
    try {
      await updatePreferencesApi({ [key]: value });
      await refreshUser();
      showToast('Email preferences saved');
    } catch (err) {
      setPrefError((err as Error).message || 'We could not save your preferences. Please try again.');
    } finally {
      setSaving(null);
    }
  };

  const deactivate = async () => {
    setDeactivating(true);
    setDeactivateError(null);
    try {
      await deleteAccount();
      queryClient.removeQueries({ queryKey: accountKeys.all });
      showToast('Your account has been deactivated');
      navigate('/');
    } catch (err) {
      setDeactivateError((err as Error).message || 'We could not deactivate your account. Please try again.');
      setDeactivating(false);
    }
  };

  return (
    <div className="space-y-8">
      <section>
        <SectionHeader title="Email preferences" subtitle="Order, delivery, return and security emails are always sent." />
        <Card className="divide-y divide-[var(--brand-border)]">
          {PREFS.map((p) => (
            <div key={p.key} className="flex items-center gap-4 p-5">
              <div className="flex-1 min-w-0">
                <p id={`pref-${p.key}`} className="text-sm font-semibold text-black">
                  {p.title}
                </p>
                <p id={`pref-${p.key}-desc`} className="text-xs text-[var(--brand-body)] mt-0.5">
                  {saving === p.key ? 'Saving...' : p.body}
                </p>
              </div>
              <Switch
                checked={prefs[p.key]}
                disabled={saving !== null}
                labelledBy={`pref-${p.key}`}
                describedBy={`pref-${p.key}-desc`}
                onChange={(v) => toggle(p.key, v)}
              />
            </div>
          ))}
        </Card>
        {prefError && (
          <p role="alert" className="mt-3 text-sm text-rose-700">
            {prefError}
          </p>
        )}
      </section>

      <section>
        <SectionHeader title="Deactivate account" />
        <Card className="p-5 sm:p-6">
          <p className="text-sm text-[var(--brand-body)] max-w-xl leading-relaxed">
            Deactivating signs you out and blocks sign-in to this account, including with Google. Your order history is
            kept for our records and any open orders or returns continue as normal.
          </p>
          <Button variant="danger" size="sm" className="mt-4" onClick={() => setConfirmDeactivate(true)}>
            Deactivate account
          </Button>
        </Card>
      </section>

      <ConfirmDialog
        open={confirmDeactivate}
        title="Deactivate your account?"
        description={`You will be signed out and will not be able to sign in as ${user.email} again.`}
        confirmLabel="Deactivate account"
        confirmVariant="danger"
        busy={deactivating}
        error={deactivateError}
        onConfirm={deactivate}
        onCancel={() => {
          setConfirmDeactivate(false);
          setDeactivateError(null);
        }}
      />
    </div>
  );
};
