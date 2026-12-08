import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { X, Minus, Plus } from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { useAuth } from '../../context/AuthContext';


/** Mirrors the backend rule: orders at or over this subtotal ship free. */
const FREE_DELIVERY_THRESHOLD = 1499;

export const CartDrawer: React.FC = () => {
  const {
    cart,
    isCartOpen,
    setIsCartOpen,
    updateQuantity,
    removeFromCart,
    cartSubtotal,
    cartDiscount,
    cartShipping,
    cartTotal,
    appliedCoupon,
    applyCoupon,
    removeCoupon,
    showToast,
  } = useShop();

  const { isAuthenticated, openAuthModal } = useAuth();
  const [couponInput, setCouponInput] = useState('');
  const [couponError, setCouponError] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!isCartOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setIsCartOpen(false);
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [isCartOpen, setIsCartOpen]);

  if (!isCartOpen) return null;

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponInput.trim()) return;
    setCouponError(null);
    const result = applyCoupon(couponInput);
    if (!result.success) {
      setCouponError(result.message);
    } else {
      setCouponInput('');
    }
  };

  const handleProceedToCheckout = () => {
    setIsCartOpen(false);
    if (!isAuthenticated) {
      showToast('Please sign in to proceed to checkout');
      openAuthModal('login', () => {
        navigate('/checkout');
      });
      return;
    }
    navigate('/checkout');
  };

  const itemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const toFreeDelivery = FREE_DELIVERY_THRESHOLD - cartSubtotal;
  const money = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-labelledby="bag-title">
      <div className="absolute inset-0 bg-black/40" onClick={() => setIsCartOpen(false)} aria-hidden="true" />

      <div className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-white shadow-[-24px_0_48px_-24px_rgba(0,0,0,0.25)] motion-safe:animate-[drawer-in_320ms_cubic-bezier(0.22,1,0.36,1)]">
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-line px-5">
          <h2 id="bag-title" className="text-base font-medium text-ink">
            Bag {itemCount > 0 && <span className="text-muted">({itemCount})</span>}
          </h2>
          <button
            onClick={() => setIsCartOpen(false)}
            className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full hover:bg-paper"
            aria-label="Close bag"
          >
            <X className="h-5 w-5" strokeWidth={1.5} />
          </button>
        </div>

        {cart.length > 0 && (
          <div className="border-b border-line px-5 py-3 text-[13px] text-body">
            {cartShipping === 0 || toFreeDelivery <= 0 ? (
              <p>Your order qualifies for free delivery.</p>
            ) : (
              <p>
                Add <span className="text-ink">{money(toFreeDelivery)}</span> more for free delivery.
              </p>
            )}
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-paper" aria-hidden="true">
              <div
                className="h-full rounded-full bg-ink transition-[width] duration-500"
                style={{ width: `${Math.min(100, (cartSubtotal / FREE_DELIVERY_THRESHOLD) * 100)}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-5">
          {cart.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-16 text-center">
              <h3 className="font-display text-[32px] leading-none">Your bag is empty.</h3>
              <p className="mt-3 max-w-xs text-sm text-body">
                {isAuthenticated
                  ? 'Nothing here yet. Have a look around.'
                  : 'Sign in to see anything you added before, or start shopping.'}
              </p>
              <div className="mt-8 flex w-full max-w-xs flex-col gap-2">
                <button
                  onClick={() => {
                    setIsCartOpen(false);
                    navigate('/shop');
                  }}
                  className="min-h-12 rounded-full bg-ink text-sm font-medium text-white hover:bg-[#2a2a2a]"
                >
                  Start shopping
                </button>
                {!isAuthenticated && (
                  <button
                    onClick={() => {
                      setIsCartOpen(false);
                      openAuthModal('login');
                    }}
                    className="min-h-12 rounded-full border border-line-strong text-sm font-medium hover:border-ink"
                  >
                    Sign in
                  </button>
                )}
              </div>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {cart.map((item) => (
                <li key={item.id} className="flex gap-4 py-5">
                  <Link
                    to={`/products/${item.product.slug}`}
                    onClick={() => setIsCartOpen(false)}
                    className="block w-20 shrink-0 overflow-hidden rounded-xl bg-paper"
                    tabIndex={-1}
                    aria-hidden="true"
                    // Hidden duplicate of the name link: a click must not move focus onto it.
                    onMouseDown={(e) => e.preventDefault()}
                  >
                    <img
                      src={item.product.images[0] || '/images/hero-campaign.jpg'}
                      alt=""
                      className="product-photo aspect-[4/5] w-full object-cover"
                    />
                  </Link>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-3">
                      <Link
                        to={`/products/${item.product.slug}`}
                        onClick={() => setIsCartOpen(false)}
                        className="line-clamp-2 text-sm text-ink hover:underline hover:underline-offset-4"
                      >
                        {item.product.name}
                      </Link>
                      <span className="shrink-0 text-sm font-medium text-ink">{money(item.total)}</span>
                    </div>
                    <p className="mt-1 text-[13px] text-muted">
                      {item.selectedColor} · Size {item.selectedSize}
                    </p>
                    <div className="mt-auto flex items-center justify-between pt-3">
                      <div className="flex items-center rounded-full border border-line">
                        <button
                          onClick={() => updateQuantity(item.id, -1)}
                          className="flex h-10 w-10 items-center justify-center text-body hover:text-ink"
                          aria-label={`Decrease quantity of ${item.product.name}`}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-6 text-center text-sm tabular-nums" aria-live="polite">
                          {item.quantity}
                        </span>
                        <button
                          onClick={() => updateQuantity(item.id, 1)}
                          className="flex h-10 w-10 items-center justify-center text-body hover:text-ink"
                          aria-label={`Increase quantity of ${item.product.name}`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <button
                        onClick={() => removeFromCart(item.id)}
                        className="min-h-10 px-1 text-[13px] text-body underline underline-offset-4 hover:text-ink"
                        aria-label={`Remove ${item.product.name}`}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {cart.length > 0 && (
          <div className="space-y-4 border-t border-line px-5 py-5">
            {appliedCoupon ? (
              <div className="flex items-center justify-between rounded-xl bg-[#e8f5ee] px-4 py-3 text-[13px] text-[#167a45]">
                <span>
                  <span className="font-medium">{appliedCoupon.code}</span> applied, you save {money(cartDiscount)}
                </span>
                <button onClick={removeCoupon} className="min-h-9 text-ink underline underline-offset-4">
                  Remove
                </button>
              </div>
            ) : (
              <form onSubmit={handleApplyCoupon}>
                <label htmlFor="bag-coupon" className="sr-only">
                  Promo code
                </label>
                <div className="flex gap-2">
                  <input
                    id="bag-coupon"
                    type="text"
                    placeholder="Promo code"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    autoComplete="off"
                    className="min-h-11 min-w-0 flex-1 rounded-full border border-line-strong bg-white px-4 text-sm uppercase text-ink placeholder:normal-case placeholder:text-muted focus:border-ink focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="min-h-11 rounded-full border border-line-strong px-5 text-sm font-medium hover:border-ink"
                  >
                    Apply
                  </button>
                </div>
                {couponError && (
                  <p className="mt-1.5 text-[13px] text-sale" role="alert">
                    {couponError}
                  </p>
                )}
              </form>
            )}

            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between text-body">
                <dt>Subtotal</dt>
                <dd className="text-ink">{money(cartSubtotal)}</dd>
              </div>
              {cartDiscount > 0 && (
                <div className="flex justify-between text-[#167a45]">
                  <dt>Discount</dt>
                  <dd>−{money(cartDiscount)}</dd>
                </div>
              )}
              <div className="flex justify-between text-body">
                <dt>Delivery</dt>
                <dd className="text-ink">{cartShipping === 0 ? 'Free' : money(cartShipping)}</dd>
              </div>
              <div className="flex justify-between border-t border-line pt-3 text-base font-medium text-ink">
                <dt>Total</dt>
                <dd>{money(cartTotal)}</dd>
              </div>
            </dl>
            <p className="text-xs text-muted">Final prices are confirmed at checkout.</p>

            <button
              onClick={handleProceedToCheckout}
              className="flex min-h-14 w-full items-center justify-center rounded-full bg-ink text-[15px] font-medium text-white transition-colors hover:bg-[#2a2a2a]"
            >
              Checkout
            </button>
            <button
              onClick={() => setIsCartOpen(false)}
              className="min-h-11 w-full text-sm text-body underline underline-offset-4 hover:text-ink"
            >
              Continue shopping
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
