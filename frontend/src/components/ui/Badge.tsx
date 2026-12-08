import React from 'react';

export interface BadgeProps {
  children: React.ReactNode;
  variant?: 'black' | 'white' | 'sale' | 'low-stock';
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'black',
  className = '',
}) => {
  const styles = {
    black: 'bg-white text-ink',
    white: 'bg-white text-ink border border-line',
    sale: 'bg-white text-sale',
    'low-stock': 'bg-[#fff4e5] text-[#a15c00]',
  };

  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-medium ${styles[variant]} ${className}`}
    >
      {children}
    </span>
  );
};
