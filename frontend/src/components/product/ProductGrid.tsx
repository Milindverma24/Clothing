import React from 'react';
import type { Product } from '../../types';
import { ProductCard } from './ProductCard';
import { cn } from '../../utils/cn';

export interface ProductGridProps {
  products: Product[];
  emptyMessage?: string;
  /** Columns on large screens. */
  columns?: 3 | 4;
  /** How many leading cards load eagerly (above the fold). */
  priorityCount?: number;
}

export const ProductGrid: React.FC<ProductGridProps> = ({
  products,
  emptyMessage = 'Nothing matches that selection.',
  columns = 4,
  priorityCount = 0,
}) => {
  if (products.length === 0) {
    return (
      <div className="rounded-2xl bg-paper px-6 py-20 text-center">
        <p className="text-sm text-body">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 sm:gap-y-10 md:grid-cols-3',
        columns === 4 && 'xl:grid-cols-4'
      )}
    >
      {products.map((product, i) => (
        <ProductCard key={product.id} product={product} priority={i < priorityCount} />
      ))}
    </div>
  );
};
