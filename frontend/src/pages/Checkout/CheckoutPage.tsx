import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { useAuth } from '../../context/AuthContext';
import { getAddressesApi } from '../../services/authApi';
import type { Address } from '../../types';
import { Input } from '../../components/ui/Input';

export const CheckoutPage: React.FC = () => {
  const navigate = useNavigate();
  const { cart, cartSubtotal, cartDiscount, cartShipping, cartTotal, appliedCoupon, createOrder, setIsCartOpen } = useShop();
  const { user, isAuthenticated, openAuthModal } = useAuth();

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'India',
  });

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'card' | 'cod'>('upi');
  const [placedOrder, setPlacedOrder] = useState<any | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Populate authenticated customer information and addresses
  useEffect(() => {
    if (user) {
      setFormData((prev) => ({
        ...prev,
        name: `${user.firstName || ''} ${user.lastName || ''}`.trim() || prev.name,
        email: user.email || prev.email,
        phone: user.phone || prev.phone,
      }));

      getAddressesApi()
        .then((addrList) => {
          if (addrList && addrList.length > 0) {
            setAddresses(addrList);
            const def = addrList.find((a) => a.isDefaultShipping) || addrList[0];
            setSelectedAddressId(def.id ?? null);
            setFormData((prev) => ({
              ...prev,
              name: def.fullName || prev.name,
              phone: def.phone || prev.phone,
              address: def.addressLine1 + (def.addressLine2 ? `, ${def.addressLine2}` : ''),
              city: def.city,
              state: def.state,
              postalCode: def.postalCode,
              country: def.country || 'India',
            }));
          }
        })
        .catch(() => {});
    }
  }, [user]);

  const handleSelectAddress = (addr: Address) => {
    setSelectedAddressId(addr.id ?? null);
    setFormData((prev) => ({
      ...prev,
      name: addr.fullName || prev.name,
      phone: addr.phone || prev.phone,
      address: addr.addressLine1 + (addr.addressLine2 ? `, ${addr.addressLine2}` : ''),
      city: addr.city,
      state: addr.state,
      postalCode: addr.postalCode,
      country: addr.country || 'India',
    }));
  };

  const money = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
  const itemCount = cart.reduce((sum, i) => sum + i.quantity, 0);

  // 1. Guard: Authentication Required
  if (!isAuthenticated && !placedOrder) {
    return (
      <div className="mx-auto max-w-md px-4 py-28 text-center">
        <h1 className="font-display text-[40px] leading-none">Sign in to check out</h1>
        <p className="mt-4 text-[15px] text-body">
          Orders are linked to your account so you can track them and start returns later.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <button
            onClick={() => openAuthModal('login')}
            className="min-h-12 rounded-full bg-ink px-7 text-sm font-medium text-white hover:bg-[#2a2a2a]"
          >
            Sign in
          </button>
          <Link
            to="/shop"
            className="inline-flex min-h-12 items-center justify-center rounded-full border border-line-strong px-7 text-sm font-medium hover:border-ink"
          >
            Keep browsing
          </Link>
        </div>
      </div>
    );
  }

  // 2. Guard: Empty Bag
  if (cart.length === 0 && !placedOrder) {
    return (
      <div className="mx-auto max-w-md px-4 py-28 text-center">
        <h1 className="font-display text-[40px] leading-none">Your bag is empty.</h1>
        <p className="mt-4 text-[15px] text-body">Add something to your bag before checking out.</p>
        <Link
          to="/shop"
          className="mt-8 inline-flex min-h-12 items-center rounded-full bg-ink px-7 text-sm font-medium text-white hover:bg-[#2a2a2a]"
        >
          Start shopping
        </Link>
      </div>
    );
  }

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      openAuthModal('login');
      return;
    }
    setSubmitError(null);
    setIsSubmitting(true);
    try {
      const order = await createOrder(formData, paymentMethod.toUpperCase());
      setPlacedOrder(order);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      console.error('Failed to create order:', err);
      const message = err instanceof Error && err.message ? err.message : '';
      setSubmitError(
        message && message.length < 160
          ? `${message} Your bag has been kept.`
          : 'We could not place your order. Nothing was charged and your bag has been kept. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Order Confirmed View
  if (placedOrder) {
    const formattedAddress =
      typeof placedOrder.shippingAddress === 'string'
        ? placedOrder.shippingAddress
        : [placedOrder.shippingAddress?.address, placedOrder.shippingAddress?.city, placedOrder.shippingAddress?.postalCode]
            .filter(Boolean)
            .join(', ');
    const reference = placedOrder.orderNumber || placedOrder.id;

    return (
      <div className="mx-auto max-w-xl px-4 py-20">
        <p className="text-sm text-[#167a45]">Order placed</p>
        <h1 className="mt-2 font-display text-[44px] leading-none sm:text-[56px]">
          Thank you{placedOrder.customerName ? `, ${String(placedOrder.customerName).split(' ')[0]}` : ''}.
        </h1>
        <p className="mt-4 text-[15px] text-body">
          Your order <span className="text-ink">{reference}</span> is confirmed. You can follow it from your orders page.
        </p>

        <dl className="mt-10 divide-y divide-line rounded-2xl border border-line text-sm">
          {placedOrder.trackingNumber && (
            <div className="flex justify-between gap-6 px-5 py-4">
              <dt className="text-body">Tracking number</dt>
              <dd className="text-ink">{placedOrder.trackingNumber}</dd>
            </div>
          )}
          {formattedAddress && (
            <div className="flex justify-between gap-6 px-5 py-4">
              <dt className="shrink-0 text-body">Delivering to</dt>
              <dd className="text-right text-ink">{formattedAddress}</dd>
            </div>
          )}
          <div className="flex justify-between gap-6 px-5 py-4 text-base font-medium">
            <dt>Order total</dt>
            <dd>{money(placedOrder.total)}</dd>
          </div>
        </dl>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link
            to={`/account/orders/${encodeURIComponent(String(reference))}`}
            className="inline-flex min-h-12 items-center justify-center rounded-full bg-ink px-7 text-sm font-medium text-white hover:bg-[#2a2a2a]"
          >
            View order
          </Link>
          <Link
            to="/shop"
            className="inline-flex min-h-12 items-center justify-center rounded-full border border-line-strong px-7 text-sm font-medium hover:border-ink"
          >
            Continue shopping
          </Link>
        </div>
      </div>
    );
  }

  const PAYMENT_OPTIONS = [
    { id: 'upi', title: 'UPI', body: 'Pay with any UPI app.' },
    { id: 'card', title: 'Credit or debit card', body: 'Visa, Mastercard, RuPay and Amex.' },
    { id: 'cod', title: 'Cash on delivery', body: 'Pay when your order arrives.' },
  ] as const;

  const stepTitle = (n: number, title: string) => (
    <h2 className="flex items-center gap-3 text-lg font-medium text-ink">
      <span className="flex h-7 w-7 items-center justify-center rounded-full border border-ink text-[13px]">{n}</span>
      {title}
    </h2>
  );

  return (
    <div className="mx-auto max-w-[1200px] px-4 pb-16 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      <button
        onClick={() => {
          setIsCartOpen(true);
          navigate(-1);
        }}
        className="inline-flex min-h-11 items-center gap-1.5 text-[13px] text-body hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
        Back to bag
      </button>
      <h1 className="mt-4 font-display text-[44px] leading-none sm:text-[56px]">Checkout</h1>

      <form onSubmit={handleSubmitOrder} className="mt-10 grid gap-12 lg:grid-cols-12">
        <div className="space-y-12 lg:col-span-7">
          <section aria-labelledby="checkout-delivery">
            <div id="checkout-delivery">{stepTitle(1, 'Delivery')}</div>

            {addresses.length > 0 && (
              <fieldset className="mt-6">
                <legend className="mb-3 text-[13px] font-medium text-ink">Saved addresses</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  {addresses.map((addr) => {
                    const selected = selectedAddressId === addr.id;
                    return (
                      <button
                        type="button"
                        key={addr.id}
                        aria-pressed={selected}
                        onClick={() => handleSelectAddress(addr)}
                        className={`rounded-xl border p-4 text-left text-sm transition-colors ${
                          selected ? 'border-ink ring-1 ring-ink' : 'border-line hover:border-line-strong'
                        }`}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="font-medium capitalize text-ink">{String(addr.addressType || 'Address').toLowerCase()}</span>
                          {addr.isDefaultShipping && <span className="text-xs text-muted">Default</span>}
                        </span>
                        <span className="mt-1 block truncate text-body">{addr.fullName}</span>
                        <span className="block truncate text-body">
                          {addr.addressLine1}, {addr.city}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-3 text-[13px] text-muted">Or edit the details below.</p>
              </fieldset>
            )}

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Input
                  label="Full name"
                  autoComplete="name"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                />
              </div>
              <Input
                label="Email"
                type="email"
                autoComplete="email"
                required
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              />
              <Input
                label="Phone"
                type="tel"
                autoComplete="tel"
                required
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              />
              <div className="sm:col-span-2">
                <Input
                  label="Address"
                  autoComplete="street-address"
                  placeholder="House number, street, area"
                  required
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                />
              </div>
              <Input
                label="City"
                autoComplete="address-level2"
                required
                value={formData.city}
                onChange={(e) => setFormData({ ...formData, city: e.target.value })}
              />
              <Input
                label="State"
                autoComplete="address-level1"
                required
                value={formData.state}
                onChange={(e) => setFormData({ ...formData, state: e.target.value })}
              />
              <Input
                label="PIN code"
                autoComplete="postal-code"
                inputMode="numeric"
                pattern="[0-9]{6}"
                title="6-digit PIN code"
                required
                value={formData.postalCode}
                onChange={(e) => setFormData({ ...formData, postalCode: e.target.value })}
              />
              <Input label="Country" required disabled value={formData.country} />
            </div>
          </section>

          <section aria-labelledby="checkout-payment" className="border-t border-line pt-10">
            <div id="checkout-payment">{stepTitle(2, 'Payment')}</div>
            <fieldset className="mt-6 space-y-3">
              <legend className="sr-only">Payment method</legend>
              {PAYMENT_OPTIONS.map((opt) => {
                const selected = paymentMethod === opt.id;
                return (
                  <label
                    key={opt.id}
                    className={`flex cursor-pointer items-center gap-4 rounded-xl border p-4 transition-colors ${
                      selected ? 'border-ink ring-1 ring-ink' : 'border-line hover:border-line-strong'
                    }`}
                  >
                    <input
                      type="radio"
                      name="payment"
                      checked={selected}
                      onChange={() => setPaymentMethod(opt.id)}
                      className="h-4 w-4 accent-ink"
                    />
                    <span>
                      <span className="block text-sm font-medium text-ink">{opt.title}</span>
                      <span className="block text-[13px] text-body">{opt.body}</span>
                    </span>
                  </label>
                );
              })}
            </fieldset>
          </section>
        </div>

        <aside className="lg:col-span-5" aria-label="Order summary">
          <div className="space-y-6 rounded-2xl bg-paper p-6 sm:p-8 lg:sticky lg:top-24">
            <h2 className="text-lg font-medium text-ink">
              Summary <span className="text-muted">({itemCount})</span>
            </h2>

            <ul className="max-h-72 space-y-4 overflow-y-auto pr-1">
              {cart.map((item) => (
                <li key={item.id} className="flex items-center gap-4">
                  <div className="w-14 shrink-0 overflow-hidden rounded-lg bg-white">
                    <img
                      src={item.product.images[0] || '/images/hero-campaign.jpg'}
                      alt=""
                      className="product-photo aspect-[4/5] w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-ink">{item.product.name}</p>
                    <p className="text-[13px] text-muted">
                      Size {item.selectedSize} · Qty {item.quantity}
                    </p>
                  </div>
                  <span className="text-sm text-ink">{money(item.total)}</span>
                </li>
              ))}
            </ul>

            <dl className="space-y-2 border-t border-line-strong/60 pt-5 text-sm">
              <div className="flex justify-between text-body">
                <dt>Subtotal</dt>
                <dd className="text-ink">{money(cartSubtotal)}</dd>
              </div>
              {cartDiscount > 0 && (
                <div className="flex justify-between text-[#167a45]">
                  <dt>Discount{appliedCoupon?.code ? ` (${appliedCoupon.code})` : ''}</dt>
                  <dd>−{money(cartDiscount)}</dd>
                </div>
              )}
              <div className="flex justify-between text-body">
                <dt>Delivery</dt>
                <dd className="text-ink">{cartShipping === 0 ? 'Free' : money(cartShipping)}</dd>
              </div>
              <div className="flex justify-between border-t border-line-strong/60 pt-4 text-base font-medium text-ink">
                <dt>Total</dt>
                <dd>{money(cartTotal)}</dd>
              </div>
            </dl>

            {submitError && (
              <p role="alert" className="rounded-lg bg-[#fdecec] px-4 py-3 text-[13px] text-sale">
                {submitError}
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-14 w-full rounded-full bg-ink text-[15px] font-medium text-white transition-colors hover:bg-[#2a2a2a] disabled:opacity-60"
            >
              {isSubmitting ? 'Placing your order…' : `Place order · ${money(cartTotal)}`}
            </button>
            <p className="text-center text-xs text-muted">
              Totals are recalculated by our server when you place the order.
            </p>
          </div>
        </aside>
      </form>
    </div>
  );
};
