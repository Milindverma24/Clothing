import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Modal } from '../ui/Modal';
import { Card, EmptyState, ErrorState, Field, SectionHeader, SkeletonRows } from './AccountUI';
import { accountKeys, useAccountAddresses } from '../../hooks/useAccountData';
import {
  createAddressApi,
  deleteAddressApi,
  setDefaultShippingAddressApi,
  updateAddressApi,
} from '../../services/authApi';
import { useAuth } from '../../context/AuthContext';
import { useShop } from '../../context/ShopContext';
import type { Address } from '../../types';

type FormErrors = Partial<Record<keyof Address, string>>;

const blankAddress = (fullName = '', phone = ''): Address => ({
  fullName,
  phone,
  addressLine1: '',
  addressLine2: '',
  city: '',
  state: '',
  postalCode: '',
  country: 'India',
  addressType: 'HOME',
  isDefaultShipping: false,
  isDefaultBilling: false,
});

function validate(a: Address): FormErrors {
  const errors: FormErrors = {};
  if (!a.fullName.trim()) errors.fullName = 'Enter the name of the person receiving the parcel.';
  const digits = a.phone.replace(/\D/g, '');
  if (!a.phone.trim()) errors.phone = 'Enter a phone number for the courier.';
  else if (!/^\+?[0-9 ()-]+$/.test(a.phone.trim()) || digits.length < 7 || digits.length > 15)
    errors.phone = 'Enter a valid phone number.';
  if (!a.addressLine1.trim()) errors.addressLine1 = 'Enter the house number and street.';
  if (!a.city.trim()) errors.city = 'Enter the city.';
  if (!a.state.trim()) errors.state = 'Enter the state.';
  if (!a.postalCode.trim()) errors.postalCode = 'Enter the PIN code.';
  else if ((a.country || 'India') === 'India' && !/^\d{6}$/.test(a.postalCode.trim()))
    errors.postalCode = 'PIN codes have 6 digits.';
  return errors;
}

const TYPES: Address['addressType'][] = ['HOME', 'WORK', 'OTHER'];
const typeLabel = (t: string) => t.charAt(0) + t.slice(1).toLowerCase();

const AddressForm: React.FC<{
  initial: Address;
  isFirst: boolean;
  onClose: () => void;
}> = ({ initial, isFirst, onClose }) => {
  const queryClient = useQueryClient();
  const { showToast } = useShop();
  const [form, setForm] = useState<Address>(initial);
  const [errors, setErrors] = useState<FormErrors>({});
  const editing = Boolean(initial.id);

  const save = useMutation({
    mutationFn: (a: Address) => {
      const payload = {
        ...a,
        fullName: a.fullName.trim(),
        phone: a.phone.trim(),
        addressLine1: a.addressLine1.trim(),
        addressLine2: a.addressLine2?.trim() || '',
        city: a.city.trim(),
        state: a.state.trim(),
        postalCode: a.postalCode.trim(),
      };
      return a.id ? updateAddressApi(a.id, payload) : createAddressApi(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: accountKeys.addresses });
      showToast(editing ? 'Address updated' : 'Address added');
      onClose();
    },
  });

  const set = <K extends keyof Address>(key: K, value: Address[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length === 0) save.mutate(form);
  };

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" autoComplete="name" value={form.fullName} error={errors.fullName} onChange={(e) => set('fullName', e.target.value)} />
        <Field label="Phone" type="tel" autoComplete="tel" value={form.phone} error={errors.phone} onChange={(e) => set('phone', e.target.value)} />
      </div>
      <Field
        label="Address line 1"
        autoComplete="address-line1"
        placeholder="House number, building, street"
        value={form.addressLine1}
        error={errors.addressLine1}
        onChange={(e) => set('addressLine1', e.target.value)}
      />
      <Field
        label="Address line 2 (optional)"
        autoComplete="address-line2"
        placeholder="Area, landmark"
        value={form.addressLine2 || ''}
        onChange={(e) => set('addressLine2', e.target.value)}
      />
      <div className="grid gap-4 grid-cols-2 sm:grid-cols-3">
        <Field label="City" autoComplete="address-level2" value={form.city} error={errors.city} onChange={(e) => set('city', e.target.value)} />
        <Field label="State" autoComplete="address-level1" value={form.state} error={errors.state} onChange={(e) => set('state', e.target.value)} />
        <Field
          label="PIN code"
          inputMode="numeric"
          autoComplete="postal-code"
          className="col-span-2 sm:col-span-1"
          value={form.postalCode}
          error={errors.postalCode}
          onChange={(e) => set('postalCode', e.target.value)}
        />
      </div>
      <fieldset>
        <legend className="text-xs font-semibold text-black mb-2">Address type</legend>
        <div className="flex gap-2">
          {TYPES.map((t) => (
            <label
              key={t}
              className={`inline-flex items-center gap-2 h-10 px-4 rounded-full border text-sm cursor-pointer ${
                form.addressType === t ? 'border-black bg-black text-white' : 'border-[var(--brand-border-strong)] hover:border-black'
              }`}
            >
              <input type="radio" name="address-type" className="sr-only" checked={form.addressType === t} onChange={() => set('addressType', t)} />
              {typeLabel(t)}
            </label>
          ))}
        </div>
      </fieldset>
      {!isFirst && !initial.isDefaultShipping && (
        <label className="flex items-center gap-2.5 min-h-11 text-sm cursor-pointer">
          <input
            type="checkbox"
            className="w-4 h-4 accent-black"
            checked={form.isDefaultShipping}
            onChange={(e) => set('isDefaultShipping', e.target.checked)}
          />
          Use as my default delivery address
        </label>
      )}
      {save.isError && (
        <p role="alert" className="text-sm text-rose-700">
          {(save.error as Error).message || 'We could not save this address.'}
        </p>
      )}
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="subtle" size="sm" onClick={onClose} disabled={save.isPending}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={save.isPending}>
          {save.isPending ? 'Saving...' : editing ? 'Save changes' : 'Add address'}
        </Button>
      </div>
    </form>
  );
};

export const AddressesTab: React.FC = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { showToast } = useShop();
  const addresses = useAccountAddresses();
  const [editing, setEditing] = useState<Address | null>(null);
  const [toDelete, setToDelete] = useState<Address | null>(null);

  const remove = useMutation({
    mutationFn: (id: number) => deleteAddressApi(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: accountKeys.addresses });
      showToast('Address removed');
      setToDelete(null);
    },
  });

  const makeDefault = useMutation({
    mutationFn: (id: number) => setDefaultShippingAddressApi(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: accountKeys.addresses });
      showToast('Default delivery address updated');
    },
    onError: (err: Error) => showToast(err.message || 'Could not update the default address'),
  });

  const list = addresses.data || [];
  const newAddress = () =>
    setEditing(blankAddress([user?.firstName, user?.lastName].filter(Boolean).join(' '), user?.phone || ''));

  return (
    <div>
      <SectionHeader
        title="Addresses"
        subtitle="Saved delivery addresses for faster checkout."
        action={
          list.length > 0 && (
            <Button size="sm" onClick={newAddress}>
              <Plus className="w-4 h-4 mr-1" aria-hidden="true" /> Add address
            </Button>
          )
        }
      />
      {addresses.isPending ? (
        <SkeletonRows rows={2} height="h-36" />
      ) : addresses.isError ? (
        <ErrorState message="We could not load your addresses." onRetry={() => addresses.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title="No saved addresses"
          message="Add one now and it will be filled in for you at checkout."
          action={
            <Button size="sm" onClick={newAddress}>
              <Plus className="w-4 h-4 mr-1" aria-hidden="true" /> Add address
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {list.map((a) => (
            <li key={a.id}>
              <Card className={`p-5 h-full flex flex-col ${a.isDefaultShipping ? 'border-black' : ''}`}>
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-xs text-muted">
                    {typeLabel(a.addressType || 'HOME')}
                  </span>
                  {a.isDefaultShipping && (
                    <span className="h-5 px-2 rounded-full bg-black text-white text-[10px] font-semibold inline-flex items-center">
                      Default
                    </span>
                  )}
                </div>
                <p className="text-sm font-semibold text-black">{a.fullName}</p>
                <p className="mt-1 text-sm text-[var(--brand-body)] leading-relaxed flex-1">
                  {a.addressLine1}
                  {a.addressLine2 ? `, ${a.addressLine2}` : ''}
                  <br />
                  {a.city}, {a.state} {a.postalCode}
                  <br />
                  {a.phone}
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setEditing(a)}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-xs font-semibold hover:bg-[var(--brand-canvas-soft)]"
                    aria-label={`Edit address for ${a.fullName}, ${a.addressLine1}`}
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setToDelete(a)}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    aria-label={`Remove address for ${a.fullName}, ${a.addressLine1}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> Remove
                  </button>
                  {!a.isDefaultShipping && a.id != null && (
                    <button
                      type="button"
                      onClick={() => makeDefault.mutate(a.id as number)}
                      disabled={makeDefault.isPending}
                      className="ml-auto h-9 px-3 rounded-full text-xs font-semibold underline underline-offset-2 disabled:opacity-50"
                    >
                      Set as default
                    </button>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Modal open={Boolean(editing)} title={editing?.id ? 'Edit address' : 'Add an address'} onClose={() => setEditing(null)}>
        {editing && (
          <AddressForm
            key={editing.id ?? 'new'}
            initial={editing}
            isFirst={list.length === 0}
            onClose={() => setEditing(null)}
          />
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Remove this address?"
        description={
          toDelete
            ? `${toDelete.addressLine1}, ${toDelete.city} will be removed from your saved addresses. Past orders keep their delivery details.`
            : ''
        }
        confirmLabel="Remove address"
        confirmVariant="danger"
        busy={remove.isPending}
        error={remove.isError ? (remove.error as Error).message : null}
        onConfirm={() => toDelete?.id != null && remove.mutate(toDelete.id)}
        onCancel={() => {
          setToDelete(null);
          remove.reset();
        }}
      />
    </div>
  );
};
