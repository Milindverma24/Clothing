import React from 'react';
import { useShop } from '../../context/ShopContext';
import { cn } from '../../utils/cn';

/** Placeholder cards shown while the catalog loads. */
export const ProductGridSkeleton: React.FC<{ count?: number; columns?: 3 | 4 }> = ({ count = 8, columns = 4 }) => (
  <div
    className={cn(
      'grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 sm:gap-y-10 md:grid-cols-3',
      columns === 4 && 'xl:grid-cols-4'
    )}
    aria-busy="true"
    aria-label="Loading products"
  >
    {Array.from({ length: count }).map((_, i) => (
      <div key={i}>
        <div className="aspect-[4/5] animate-pulse rounded-2xl bg-paper" />
        <div className="mt-3 h-4 w-3/4 animate-pulse rounded bg-paper" />
        <div className="mt-2 h-3 w-1/3 animate-pulse rounded bg-paper" />
      </div>
    ))}
  </div>
);

/** Shown when the catalog request fails, with a retry. */
export const CatalogError: React.FC<{ className?: string }> = ({ className }) => {
  const { reloadCatalog } = useShop();
  return (
    <div role="alert" className={cn('rounded-2xl bg-paper px-6 py-16 text-center', className)}>
      <p className="font-display text-[28px] leading-none text-ink">We couldn&rsquo;t load the store.</p>
      <p className="mt-3 text-sm text-body">Check your connection and try again.</p>
      <button
        onClick={reloadCatalog}
        className="mt-6 inline-flex min-h-11 items-center rounded-full border border-line-strong bg-white px-6 text-sm font-medium hover:border-ink"
      >
        Try again
      </button>
    </div>
  );
};

/** Renders children once the catalog is ready; a skeleton or error before that. */
export const CatalogGate: React.FC<{ children: React.ReactNode; skeleton?: React.ReactNode }> = ({
  children,
  skeleton = <ProductGridSkeleton />,
}) => {
  const { catalogStatus } = useShop();
  if (catalogStatus === 'loading') return <>{skeleton}</>;
  if (catalogStatus === 'error') return <CatalogError />;
  return <>{children}</>;
};
