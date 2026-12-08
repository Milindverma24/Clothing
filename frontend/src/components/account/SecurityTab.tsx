import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, KeyRound } from 'lucide-react';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Card, ErrorState, Field, SectionHeader, SkeletonRows } from './AccountUI';
import { accountKeys, useSecurityEvents } from '../../hooks/useAccountData';
import { API_ORIGIN } from '../../services/authApi';
import { useAuth } from '../../context/AuthContext';
import { useShop } from '../../context/ShopContext';
import { formatOrderDate } from '../../utils/orderStatus';

const EVENT_LABELS: Record<string, string> = {
  LOGIN_SUCCESS: 'Signed in with password',
  GOOGLE_LOGIN_SUCCESS: 'Signed in with Google',
  LOGIN_FAILURE: 'Failed sign-in attempt',
  PASSWORD_CHANGED: 'Password changed',
  PASSWORD_RESET: 'Password reset',
  GOOGLE_ACCOUNT_LINKED: 'Google connected',
  GOOGLE_ACCOUNT_UNLINKED: 'Google disconnected',
  ACCOUNT_CREATED: 'Account created',
  ACCOUNT_DEACTIVATED: 'Account deactivated',
  LOGOUT: 'Signed out',
};

const eventLabel = (action: string) =>
  EVENT_LABELS[action] || action.charAt(0) + action.slice(1).toLowerCase().replace(/_/g, ' ');

const GoogleMark = () => (
  <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
  </svg>
);

const PasswordForm: React.FC<{ hasPassword: boolean }> = ({ hasPassword }) => {
  const { changePassword } = useAuth();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ current: '', next: '', confirm: '' });
  const [errors, setErrors] = useState<{ current?: string; next?: string; confirm?: string }>({});
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found: typeof errors = {};
    if (hasPassword && !form.current) found.current = 'Enter your current password.';
    if (form.next.length < 6) found.next = 'Use at least 6 characters.';
    else if (hasPassword && form.next === form.current) found.next = 'Choose a password you have not used here.';
    if (form.confirm !== form.next) found.confirm = 'The passwords do not match.';
    setErrors(found);
    setStatus(null);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      await changePassword(form.current, form.next, form.confirm);
      setForm({ current: '', next: '', confirm: '' });
      setStatus({ ok: true, text: hasPassword ? 'Your password was changed.' : 'Your password is set. You can now sign in with email.' });
      queryClient.invalidateQueries({ queryKey: accountKeys.security });
      queryClient.invalidateQueries({ queryKey: accountKeys.notifications });
    } catch (err) {
      const message = (err as Error).message || '';
      if (/current password/i.test(message)) setErrors({ current: 'That is not your current password.' });
      else setStatus({ ok: false, text: message || 'We could not update your password. Please try again.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4 max-w-md">
      {hasPassword && (
        <Field
          label="Current password"
          type="password"
          autoComplete="current-password"
          value={form.current}
          error={errors.current}
          onChange={(e) => setForm({ ...form, current: e.target.value })}
        />
      )}
      <Field
        label="New password"
        type="password"
        autoComplete="new-password"
        hint="At least 6 characters."
        value={form.next}
        error={errors.next}
        onChange={(e) => setForm({ ...form, next: e.target.value })}
      />
      <Field
        label="Confirm new password"
        type="password"
        autoComplete="new-password"
        value={form.confirm}
        error={errors.confirm}
        onChange={(e) => setForm({ ...form, confirm: e.target.value })}
      />
      {status && (
        <p role={status.ok ? 'status' : 'alert'} className={`text-sm ${status.ok ? 'text-emerald-800' : 'text-rose-700'}`}>
          {status.text}
        </p>
      )}
      <Button type="submit" size="sm" disabled={saving}>
        {saving ? 'Saving...' : hasPassword ? 'Change password' : 'Set password'}
      </Button>
    </form>
  );
};

export const SecurityTab: React.FC = () => {
  const { user, authConfig, unlinkGoogle } = useAuth();
  const { showToast } = useShop();
  const queryClient = useQueryClient();
  const events = useSecurityEvents();
  const [confirmUnlink, setConfirmUnlink] = useState(false);
  const [unlinking, setUnlinking] = useState(false);
  const [unlinkError, setUnlinkError] = useState<string | null>(null);

  if (!user) return null;
  const googleLinked = (user.authProviders || []).some((p) => p.toUpperCase() === 'GOOGLE');
  const hasPassword = user.hasPassword !== false;

  const doUnlink = async () => {
    setUnlinking(true);
    setUnlinkError(null);
    try {
      await unlinkGoogle();
      showToast('Google disconnected');
      setConfirmUnlink(false);
      queryClient.invalidateQueries({ queryKey: accountKeys.security });
    } catch (err) {
      setUnlinkError((err as Error).message || 'We could not disconnect Google.');
    } finally {
      setUnlinking(false);
    }
  };

  return (
    <div className="space-y-8">
      <section>
        <SectionHeader title="Sign-in methods" subtitle="The ways you can sign in to your account." />
        <Card className="divide-y divide-[var(--brand-border)]">
          <div className="flex items-center gap-4 p-5">
            <KeyRound className="w-5 h-5 shrink-0" aria-hidden="true" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-black">Email and password</p>
              <p className="text-xs text-[var(--brand-body)] truncate">{user.email}</p>
            </div>
            <span className={`text-xs font-semibold ${hasPassword ? 'text-emerald-800' : 'text-[var(--brand-muted)]'}`}>
              {hasPassword ? 'Set up' : 'No password yet'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 p-5">
            <GoogleMark />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-black">Google</p>
              <p className="text-xs text-[var(--brand-body)]">
                {googleLinked
                  ? 'Connected'
                  : authConfig?.googleOAuthEnabled
                    ? `Sign in with the Google account for ${user.email} to connect it.`
                    : 'Google sign-in is not available right now.'}
              </p>
            </div>
            {googleLinked ? (
              <Button variant="subtle" size="sm" onClick={() => setConfirmUnlink(true)}>
                Disconnect
              </Button>
            ) : (
              authConfig?.googleOAuthEnabled && (
                <a
                  href={`${API_ORIGIN}/oauth2/authorization/google`}
                  className="inline-flex items-center h-9 px-4 rounded-full border border-black text-xs font-semibold hover:bg-[var(--brand-canvas-soft)]"
                >
                  Connect Google
                </a>
              )
            )}
          </div>
        </Card>
      </section>

      <section>
        <SectionHeader
          title={hasPassword ? 'Change password' : 'Set a password'}
          subtitle={
            hasPassword
              ? 'You will stay signed in on this device.'
              : 'You signed up with Google. Add a password to also sign in with your email.'
          }
        />
        <Card className="p-5 sm:p-6">
          <PasswordForm hasPassword={hasPassword} />
        </Card>
      </section>

      <section>
        <SectionHeader title="Recent activity" subtitle="Sign-ins and changes to your account. Contact us if you do not recognise one." />
        {events.isPending ? (
          <SkeletonRows rows={3} height="h-14" />
        ) : events.isError ? (
          <ErrorState message="We could not load your account activity." onRetry={() => events.refetch()} />
        ) : (events.data || []).length === 0 ? (
          <p className="text-sm text-[var(--brand-body)]">No activity recorded yet.</p>
        ) : (
          <Card>
            <ul className="divide-y divide-[var(--brand-border)]">
              {(events.data || []).slice(0, 10).map((log) => (
                <li key={log.id} className="flex items-center gap-3 px-5 py-3.5">
                  {log.action === 'LOGIN_FAILURE' ? (
                    <span className="w-2 h-2 rounded-full bg-rose-600 shrink-0" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-[var(--brand-muted)] shrink-0" aria-hidden="true" />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-black">{eventLabel(log.action)}</p>
                    {log.ipAddress && <p className="text-xs text-[var(--brand-muted)] font-mono">{log.ipAddress}</p>}
                  </div>
                  <time dateTime={log.createdAt} className="text-xs text-[var(--brand-body)] whitespace-nowrap">
                    {formatOrderDate(log.createdAt, true)}
                  </time>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>

      <ConfirmDialog
        open={confirmUnlink}
        title="Disconnect Google?"
        description={
          hasPassword
            ? `You will sign in with ${user.email} and your password from now on.`
            : 'Set a password first, or you will not be able to sign in.'
        }
        confirmLabel="Disconnect"
        confirmVariant="danger"
        busy={unlinking}
        error={unlinkError}
        onConfirm={doUnlink}
        onCancel={() => {
          setConfirmUnlink(false);
          setUnlinkError(null);
        }}
      />
    </div>
  );
};
