import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Button } from '../ui/Button';
import { Card, Field, SectionHeader } from './AccountUI';
import { useAuth } from '../../context/AuthContext';
import { useShop } from '../../context/ShopContext';
import { formatOrderDate } from '../../utils/orderStatus';
import type { User } from '../../types';

type ProfileForm = { firstName: string; lastName: string; phone: string; avatarUrl: string };
type Errors = Partial<Record<keyof ProfileForm, string>>;

const toForm = (user: User): ProfileForm => ({
  firstName: user.firstName || '',
  lastName: user.lastName || '',
  phone: user.phone || '',
  avatarUrl: user.avatarUrl || '',
});

/** Mirrors the server's profile rules so mistakes show next to the field before saving. */
function validate(f: ProfileForm): Errors {
  const errors: Errors = {};
  if (!f.firstName.trim()) errors.firstName = 'Enter your first name.';
  else if (f.firstName.trim().length > 60) errors.firstName = 'Use 60 characters or fewer.';
  if (f.lastName.trim().length > 60) errors.lastName = 'Use 60 characters or fewer.';
  const phone = f.phone.trim();
  const digits = phone.replace(/\D/g, '');
  if (phone && (!/^\+?[0-9 ()-]+$/.test(phone) || digits.length < 7 || digits.length > 15))
    errors.phone = 'Enter a valid phone number, for example +91 98765 43210.';
  const avatar = f.avatarUrl.trim();
  if (avatar && (avatar.length > 500 || !/^https?:\/\/\S+$/.test(avatar)))
    errors.avatarUrl = 'Use a full image link starting with https://';
  return errors;
}

const Row: React.FC<{ label: string; value?: React.ReactNode }> = ({ label, value }) => (
  <div className="py-3 grid grid-cols-3 gap-4 border-b border-[var(--brand-border)] last:border-0">
    <dt className="text-sm text-[var(--brand-body)]">{label}</dt>
    <dd className="col-span-2 text-sm text-black break-words">{value || <span className="text-[var(--brand-muted)]">Not added</span>}</dd>
  </div>
);

export const ProfileTab: React.FC = () => {
  const { user, updateProfile } = useAuth();
  const { showToast } = useShop();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<ProfileForm>(() => (user ? toForm(user) : { firstName: '', lastName: '', phone: '', avatarUrl: '' }));
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  if (!user) return null;

  const startEdit = () => {
    setForm(toForm(user));
    setErrors({});
    setServerError(null);
    setEditing(true);
  };

  const set = (key: keyof ProfileForm, value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    setServerError(null);
    try {
      await updateProfile({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        phone: form.phone.trim(),
        avatarUrl: form.avatarUrl.trim(),
      });
      showToast('Profile updated');
      setEditing(false);
    } catch (err) {
      setServerError((err as Error).message || 'We could not save your profile. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <SectionHeader
        title="Profile"
        subtitle="Your name and contact details for orders and delivery updates."
        action={
          !editing && (
            <Button variant="secondary" size="sm" onClick={startEdit}>
              Edit profile
            </Button>
          )
        }
      />
      <Card className="p-5 sm:p-6">
        {editing ? (
          <form onSubmit={onSubmit} noValidate className="space-y-4 max-w-xl">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="First name" autoComplete="given-name" value={form.firstName} error={errors.firstName} onChange={(e) => set('firstName', e.target.value)} />
              <Field label="Last name" autoComplete="family-name" value={form.lastName} error={errors.lastName} onChange={(e) => set('lastName', e.target.value)} />
            </div>
            <Field
              label="Phone"
              type="tel"
              autoComplete="tel"
              hint="Used by couriers to reach you about deliveries."
              value={form.phone}
              error={errors.phone}
              onChange={(e) => set('phone', e.target.value)}
            />
            <Field
              label="Profile photo link (optional)"
              type="url"
              placeholder="https://"
              value={form.avatarUrl}
              error={errors.avatarUrl}
              onChange={(e) => set('avatarUrl', e.target.value)}
            />
            <Field label="Email" type="email" value={user.email} disabled hint="Your email is your sign-in and cannot be changed here." />
            {serverError && (
              <p role="alert" className="text-sm text-rose-700">
                {serverError}
              </p>
            )}
            <div className="flex gap-2 pt-1">
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? 'Saving...' : 'Save changes'}
              </Button>
              <Button type="button" variant="subtle" size="sm" onClick={() => setEditing(false)} disabled={saving}>
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <dl>
            <Row label="Name" value={[user.firstName, user.lastName].filter(Boolean).join(' ')} />
            <Row
              label="Email"
              value={
                <span className="inline-flex flex-wrap items-center gap-2">
                  {user.email}
                  {user.emailVerified && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> Verified
                    </span>
                  )}
                </span>
              }
            />
            <Row label="Phone" value={user.phone} />
            <Row label="Member since" value={user.createdAt ? formatOrderDate(user.createdAt) : undefined} />
          </dl>
        )}
      </Card>
    </div>
  );
};
