import React from 'react';
import { Link } from 'react-router-dom';
import { Bell, Heart, LayoutGrid, MapPin, Package, Settings, Shield, Star, User as UserIcon } from 'lucide-react';
import { tabPath, type AccountTab } from './accountHelpers';


const ITEMS: { id: AccountTab; label: string; icon: React.ElementType }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'orders', label: 'Orders', icon: Package },
  { id: 'wishlist', label: 'Wishlist', icon: Heart },
  { id: 'reviews', label: 'Reviews', icon: Star },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'addresses', label: 'Addresses', icon: MapPin },
  { id: 'profile', label: 'Profile', icon: UserIcon },
  { id: 'security', label: 'Sign-in and security', icon: Shield },
  { id: 'settings', label: 'Settings', icon: Settings },
];

/**
 * Account sections: a vertical list on desktop and a scrolling row of pills on phones.
 * `counts` shows a number beside a section; `highlight` marks counts that need attention (e.g. unread).
 */
export const AccountNav: React.FC<{
  active: AccountTab;
  counts: Partial<Record<AccountTab, number>>;
  highlight?: Partial<Record<AccountTab, boolean>>;
}> = ({ active, counts, highlight = {} }) => (
  <nav aria-label="Account sections">
    <ul className="flex md:flex-col gap-2 md:gap-1 overflow-x-auto md:overflow-visible -mx-4 px-4 md:mx-0 md:px-0 pb-1 md:pb-0 [scrollbar-width:none]">
      {ITEMS.map(({ id, label, icon: Icon }) => {
        const isActive = active === id;
        const count = counts[id];
        return (
          <li key={id} className="shrink-0">
            <Link
              to={tabPath(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex items-center gap-2.5 h-11 px-4 rounded-full text-sm whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 ${
                isActive
                  ? 'bg-black text-white font-semibold'
                  : 'bg-[var(--brand-canvas-soft)] md:bg-transparent text-black hover:bg-[var(--brand-canvas-soft)]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span className="md:flex-1">{label}</span>
              {count != null && count > 0 && (
                <span
                  className={`min-w-5 h-5 px-1.5 rounded-full text-[11px] font-semibold inline-flex items-center justify-center tabular-nums ${
                    highlight[id]
                      ? isActive
                        ? 'bg-white text-black'
                        : 'bg-black text-white'
                      : isActive
                        ? 'text-white/70'
                        : 'text-[var(--brand-muted)]'
                  }`}
                >
                  {count}
                  {highlight[id] && <span className="sr-only"> new</span>}
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  </nav>
);
