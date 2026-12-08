import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Search, Heart, ShoppingBag, User, Menu, X, Shield, Package, MapPin, LogOut, LayoutDashboard } from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { useAuth } from '../../context/AuthContext';
import { SiteSearch } from '../search/SiteSearch';

export const Navbar: React.FC = () => {
  const { cart, wishlist, setIsCartOpen, showToast } = useShop();
  const { user, isAuthenticated, logout, openAuthModal } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountDropdownOpen, setAccountDropdownOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const accountDropdownRef = useRef<HTMLDivElement>(null);

  const totalCartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const isAdminUser = Boolean(
    isAuthenticated &&
    user &&
    (user.role === 'ADMIN' ||
     user.role === 'SUPER_ADMIN' ||
     user.role === 'PRODUCT_MANAGER' ||
     user.role === 'ORDER_MANAGER' ||
     user.role === 'MARKETING_MANAGER' ||
     user.role === 'SUPPORT_AGENT')
  );

  const handleSignOut = () => {
    setAccountDropdownOpen(false);
    logout();
    showToast('Signed out of account');
    navigate('/');
  };

  // Close dropdown on click outside
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        accountDropdownRef.current &&
        !accountDropdownRef.current.contains(e.target as Node)
      ) {
        setAccountDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Close search on route changes
  useEffect(() => {
    setSearchOpen(false);
  }, [location.pathname, location.search]);

  // Escape key to close, Cmd+K / Ctrl+K to toggle
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // The search field uses Escape to clear its text first; it marks that keypress as handled.
      if (e.key === 'Escape' && searchOpen && !e.defaultPrevented) {
        setSearchOpen(false);
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [searchOpen]);

  // Click outside search container to close
  useEffect(() => {
    if (!searchOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [searchOpen]);

  const navLinks = [
    { to: '/shop/men', label: 'Men' },
    { to: '/shop/women', label: 'Women' },
    { to: '/collections/new-arrivals', label: 'New in' },
    { to: '/collections', label: 'Collections' },
    { to: '/shop/sale', label: 'Sale' },
  ];
  const isActive = (to: string) => location.pathname === to || location.pathname.startsWith(to + '/');

  const accountLinks = [
    { to: '/account', label: 'Overview', icon: User },
    { to: '/account/orders', label: 'Orders', icon: Package },
    { to: '/account/wishlist', label: 'Wishlist', icon: Heart },
    { to: '/account/addresses', label: 'Addresses', icon: MapPin },
    { to: '/account/security', label: 'Login & security', icon: Shield },
  ];

  return (
    <>
      <div className="bg-ink text-white">
        <p className="mx-auto max-w-[1440px] px-4 py-2 text-center text-xs text-white/85 sm:px-6 lg:px-8">
          Free delivery on orders over ₹1,499 <span className="mx-2 text-white/40" aria-hidden="true">/</span> 14-day returns
        </p>
      </div>

      {searchOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/30 backdrop-blur-[2px]"
          onClick={() => setSearchOpen(false)}
          aria-hidden="true"
        />
      )}

      <header className="sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85">
        <div className="mx-auto flex h-16 w-full max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 lg:gap-10">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full hover:bg-paper lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5 text-ink" strokeWidth={1.75} />
            </button>

            <Link to="/" className="flex items-center gap-2" aria-label="Nova home">
              <img src="/shirt.png" alt="" className="h-6 w-6 object-contain" />
              <img
                src="/nova-calligraphy.png"
                srcSet="/nova-calligraphy.png 1x, /nova-calligraphy@2x.png 2x"
                alt="Nova"
                className="h-7 w-auto object-contain"
              />
            </Link>

            <nav className="hidden items-center gap-7 lg:flex" aria-label="Main">
              {navLinks.map((l) => (
                <Link
                  key={l.to}
                  to={l.to}
                  aria-current={isActive(l.to) ? 'page' : undefined}
                  className={`relative py-5 text-sm transition-colors hover:text-ink ${
                    isActive(l.to)
                      ? 'text-ink after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-ink'
                      : 'text-body'
                  } ${l.label === 'Sale' ? 'text-sale hover:text-sale' : ''}`}
                >
                  {l.label}
                </Link>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-0.5 sm:gap-1">
            <button
              onClick={() => setSearchOpen(!searchOpen)}
              className={`hidden h-10 items-center gap-2 rounded-full border pl-3.5 pr-2 text-sm transition-colors md:inline-flex md:w-56 lg:w-64 ${
                searchOpen ? 'border-ink text-ink' : 'border-line text-muted hover:border-line-strong'
              }`}
              aria-label={searchOpen ? 'Close search' : 'Search products'}
              aria-expanded={searchOpen}
            >
              <Search className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span className="flex-1 text-left">Search</span>
              <kbd className="rounded border border-line px-1.5 py-0.5 font-sans text-[11px] text-muted">⌘K</kbd>
            </button>
            <button
              onClick={() => setSearchOpen(!searchOpen)}
              className="flex h-11 w-11 items-center justify-center rounded-full text-ink hover:bg-paper md:hidden"
              aria-label={searchOpen ? 'Close search' : 'Search products'}
              aria-expanded={searchOpen}
            >
              {searchOpen ? <X className="h-5 w-5" strokeWidth={1.75} /> : <Search className="h-5 w-5" strokeWidth={1.75} />}
            </button>

            <Link
              to="/wishlist"
              className="relative hidden h-11 w-11 items-center justify-center rounded-full text-ink hover:bg-paper sm:flex"
              aria-label={wishlist.length > 0 ? `Wishlist, ${wishlist.length} saved` : 'Wishlist'}
            >
              <Heart className="h-5 w-5" strokeWidth={1.75} />
              {wishlist.length > 0 && (
                <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-ink px-1 text-[10px] font-medium text-white">
                  {wishlist.length}
                </span>
              )}
            </Link>

            <button
              onClick={() => setIsCartOpen(true)}
              className="relative flex h-11 w-11 items-center justify-center rounded-full text-ink hover:bg-paper"
              aria-label={totalCartCount > 0 ? `Bag, ${totalCartCount} items` : 'Bag'}
            >
              <ShoppingBag className="h-5 w-5" strokeWidth={1.75} />
              {totalCartCount > 0 && (
                <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-ink px-1 text-[10px] font-medium text-white">
                  {totalCartCount}
                </span>
              )}
            </button>

            {isAuthenticated && user ? (
              <div className="relative" ref={accountDropdownRef}>
                <button
                  onClick={() => setAccountDropdownOpen(!accountDropdownOpen)}
                  className="flex h-11 items-center gap-2 rounded-full pl-1.5 pr-1.5 hover:bg-paper sm:pr-3"
                  aria-label="Account menu"
                  aria-haspopup="menu"
                  aria-expanded={accountDropdownOpen}
                >
                  <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-paper-deep text-xs font-medium uppercase text-ink">
                    {user.avatarUrl ? (
                      <img src={user.avatarUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      user.firstName.charAt(0)
                    )}
                  </span>
                  <span className="hidden max-w-[96px] truncate text-sm text-ink sm:inline">{user.firstName}</span>
                </button>

                {accountDropdownOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-2xl border border-line bg-white shadow-[0_12px_40px_-12px_rgba(0,0,0,0.18)]"
                  >
                    <div className="border-b border-line px-4 py-3.5">
                      <p className="truncate text-sm font-medium text-ink">
                        {user.firstName} {user.lastName || ''}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-muted">{user.email}</p>
                    </div>
                    <div className="py-1.5">
                      {accountLinks.map(({ to, label, icon: Icon }) => (
                        <Link
                          key={to}
                          to={to}
                          role="menuitem"
                          onClick={() => setAccountDropdownOpen(false)}
                          className="flex items-center gap-3 px-4 py-2.5 text-sm text-ink hover:bg-paper"
                        >
                          <Icon className="h-4 w-4 text-muted" strokeWidth={1.75} />
                          {label}
                        </Link>
                      ))}
                      {isAdminUser && (
                        <Link
                          to="/admin"
                          role="menuitem"
                          onClick={() => setAccountDropdownOpen(false)}
                          className="flex items-center gap-3 px-4 py-2.5 text-sm text-ink hover:bg-paper"
                        >
                          <LayoutDashboard className="h-4 w-4 text-muted" strokeWidth={1.75} />
                          Admin dashboard
                        </Link>
                      )}
                    </div>
                    <div className="border-t border-line py-1.5">
                      <button
                        role="menuitem"
                        onClick={handleSignOut}
                        className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm text-ink hover:bg-paper"
                      >
                        <LogOut className="h-4 w-4 text-muted" strokeWidth={1.75} />
                        Sign out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <button
                onClick={() => openAuthModal('login')}
                className="flex h-11 items-center gap-2 rounded-full px-2.5 text-sm text-ink hover:bg-paper sm:px-3"
                aria-label="Sign in"
              >
                <User className="h-5 w-5" strokeWidth={1.75} />
                <span className="hidden sm:inline">Sign in</span>
              </button>
            )}
          </div>
        </div>

        {searchOpen && (
          <div
            ref={searchContainerRef}
            role="dialog"
            aria-label="Search the store"
            className="absolute inset-x-0 top-full border-b border-line bg-white px-4 py-4 shadow-[0_24px_48px_-24px_rgba(0,0,0,0.25)] sm:px-6 sm:py-5"
          >
            <SiteSearch onClose={() => setSearchOpen(false)} />
          </div>
        )}
      </header>

      {/* Mobile menu */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-white" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-line px-4">
            <Link to="/" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-2" aria-label="Nova home">
              <img src="/shirt.png" alt="" className="h-6 w-6 object-contain" />
              <img
                src="/nova-calligraphy.png"
                srcSet="/nova-calligraphy.png 1x, /nova-calligraphy@2x.png 2x"
                alt="Nova"
                className="h-7 w-auto object-contain"
              />
            </Link>
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full hover:bg-paper"
              aria-label="Close menu"
            >
              <X className="h-5 w-5 text-ink" strokeWidth={1.75} />
            </button>
          </div>

          <div className="flex flex-1 flex-col px-4 pb-8 pt-5">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setSearchOpen(true);
              }}
              className="flex h-12 w-full items-center gap-3 rounded-full border border-line px-4 text-left text-[15px] text-muted"
            >
              <Search className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              Search products
            </button>

            <nav className="mt-6 flex flex-col" aria-label="Mobile">
              {[{ to: '/shop', label: 'Shop all' }, ...navLinks].map((l) => (
                <Link
                  key={l.to}
                  to={l.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center justify-between border-b border-line py-4 font-display text-[28px] leading-none ${
                    l.label === 'Sale' ? 'text-sale' : 'text-ink'
                  }`}
                >
                  {l.label}
                </Link>
              ))}
              <Link
                to="/wishlist"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-between border-b border-line py-4 text-[15px] text-ink"
              >
                Wishlist
                {wishlist.length > 0 && <span className="text-sm text-muted">{wishlist.length}</span>}
              </Link>
            </nav>

            <div className="mt-auto pt-8">
              {isAuthenticated && user ? (
                <div>
                  <p className="text-sm text-ink">
                    Signed in as <span className="font-medium">{user.firstName}</span>
                  </p>
                  <p className="truncate text-xs text-muted">{user.email}</p>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    {accountLinks.slice(0, 4).map(({ to, label }) => (
                      <Link
                        key={to}
                        to={to}
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex min-h-11 items-center justify-center rounded-full border border-line text-sm text-ink"
                      >
                        {label}
                      </Link>
                    ))}
                  </div>
                  {isAdminUser && (
                    <Link
                      to="/admin"
                      onClick={() => setMobileMenuOpen(false)}
                      className="mt-2 flex min-h-11 items-center justify-center rounded-full border border-line text-sm text-ink"
                    >
                      Admin dashboard
                    </Link>
                  )}
                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleSignOut();
                    }}
                    className="mt-4 min-h-11 w-full text-sm text-body underline underline-offset-4"
                  >
                    Sign out
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      openAuthModal('login');
                    }}
                    className="min-h-12 rounded-full bg-ink text-sm font-medium text-white"
                  >
                    Sign in
                  </button>
                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      openAuthModal('register');
                    }}
                    className="min-h-12 rounded-full border border-line-strong text-sm font-medium text-ink"
                  >
                    Create account
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
