import React from 'react';
import { Link } from 'react-router-dom';

const askNova = (message?: string) => () =>
  window.dispatchEvent(new CustomEvent('open-nova-assistant', { detail: { message } }));

const linkClass = 'link-underline text-sm text-body hover:text-ink';

const YEAR = new Date().getFullYear();

export const Footer: React.FC = () => {
  return (
    <footer className="mt-24 border-t border-line bg-paper">
      <div className="mx-auto max-w-[1440px] px-4 pb-10 pt-16 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 gap-x-6 gap-y-12 md:grid-cols-12">
          <div className="col-span-2 md:col-span-5">
            <Link to="/" className="inline-flex items-center gap-2" aria-label="Nova home">
              <img src="/shirt.png" alt="" className="h-6 w-6 object-contain" />
              <img
                src="/nova-calligraphy.png"
                srcSet="/nova-calligraphy.png 1x, /nova-calligraphy@2x.png 2x"
                alt="Nova"
                className="h-7 w-auto object-contain"
              />
            </Link>
            <p className="mt-5 max-w-sm font-display text-[28px] leading-[1.1] text-ink">
              Clothes, shoes and the small things that finish an outfit.
            </p>
            <ul className="mt-6 space-y-1.5 text-sm text-body">
              <li>Free delivery on orders over ₹1,499</li>
              <li>Returns within 14 days of delivery</li>
            </ul>
          </div>

          <nav className="md:col-span-2 md:col-start-7" aria-label="Shop">
            <h2 className="text-sm font-medium text-ink">Shop</h2>
            <ul className="mt-4 space-y-3">
              <li><Link to="/shop/men" className={linkClass}>Men</Link></li>
              <li><Link to="/shop/women" className={linkClass}>Women</Link></li>
              <li><Link to="/collections/new-arrivals" className={linkClass}>New in</Link></li>
              <li><Link to="/collections" className={linkClass}>Collections</Link></li>
              <li><Link to="/shop/sale" className={linkClass}>Sale</Link></li>
            </ul>
          </nav>

          <nav className="md:col-span-2" aria-label="Help">
            <h2 className="text-sm font-medium text-ink">Help</h2>
            <ul className="mt-4 space-y-3">
              <li><Link to="/account/orders" className={linkClass}>Track an order</Link></li>
              <li><Link to="/account/orders" className={linkClass}>Start a return</Link></li>
              <li>
                <button type="button" onClick={askNova('Size guide')} className={linkClass}>
                  Size guide
                </button>
              </li>
              <li>
                <button type="button" onClick={askNova('What is your shipping and delivery policy?')} className={linkClass}>
                  Delivery
                </button>
              </li>
              <li>
                <button type="button" onClick={askNova()} className={linkClass}>
                  Ask Nova
                </button>
              </li>
            </ul>
          </nav>

          <nav className="md:col-span-2" aria-label="Your account">
            <h2 className="text-sm font-medium text-ink">Account</h2>
            <ul className="mt-4 space-y-3">
              <li><Link to="/account" className={linkClass}>My account</Link></li>
              <li><Link to="/wishlist" className={linkClass}>Wishlist</Link></li>
              <li><Link to="/account/addresses" className={linkClass}>Addresses</Link></li>
              <li><Link to="/account/settings" className={linkClass}>Email preferences</Link></li>
            </ul>
          </nav>
        </div>

        <div className="mt-16 flex flex-col gap-3 border-t border-line pt-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>© {YEAR} Nova</p>
          <p>Product images from the Fashion Product Images dataset, used for demonstration.</p>
        </div>
      </div>
    </footer>
  );
};

/**
 * The slim footer used away from the home page: the legal line and the help links shoppers
 * still need while browsing, without repeating the full site map on every page.
 */
export const CompactFooter: React.FC = () => {
  return (
    <footer className="mt-20 border-t border-line">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 py-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <p>© {YEAR} Nova</p>
        <nav aria-label="Help">
          <ul className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <li><Link to="/account/orders" className="link-underline hover:text-ink">Track an order</Link></li>
            <li><Link to="/account/orders" className="link-underline hover:text-ink">Returns</Link></li>
            <li>
              <button type="button" onClick={askNova()} className="link-underline hover:text-ink">
                Ask Nova
              </button>
            </li>
          </ul>
        </nav>
      </div>
    </footer>
  );
};
