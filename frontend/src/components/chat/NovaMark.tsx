import React from 'react';

type MarkSize = 'xs' | 'sm' | 'md' | 'lg';

const SIZES: Record<MarkSize, { box: string; icon: string }> = {
  xs: { box: 'w-6 h-6', icon: 'w-3 h-3' },
  sm: { box: 'w-7 h-7', icon: 'w-3.5 h-3.5' },
  md: { box: 'w-9 h-9', icon: 'w-[18px] h-[18px]' },
  lg: { box: 'w-11 h-11', icon: 'w-6 h-6' },
};

/**
 * Nova brand mark for the assistant: the store's garment logo in a circular seal.
 * `dark` = black seal with a white mark (for light surfaces), `light` = the inverse.
 */
export const NovaMark: React.FC<{ size?: MarkSize; tone?: 'dark' | 'light'; className?: string }> = ({
  size = 'md',
  tone = 'dark',
  className = '',
}) => {
  const s = SIZES[size];
  const dark = tone === 'dark';
  return (
    <span
      aria-hidden="true"
      className={`${s.box} rounded-full inline-flex items-center justify-center flex-shrink-0 ${
        dark ? 'bg-black ring-1 ring-black' : 'bg-white ring-1 ring-black/10'
      } ${className}`}
    >
      <img src="/shirt.png" alt="" className={`${s.icon} object-contain ${dark ? 'invert' : ''}`} draggable={false} />
    </span>
  );
};

/** The calligraphy wordmark used next to the mark in the assistant header and launcher. */
export const NovaWordmark: React.FC<{ tone?: 'dark' | 'light'; className?: string }> = ({ tone = 'dark', className = 'h-5' }) => {
  const light = tone === 'light';
  return (
    <img
      src={light ? '/nova-calligraphy-white.png' : '/nova-calligraphy.png'}
      srcSet={
        light
          ? '/nova-calligraphy-white.png 1x, /nova-calligraphy-white@2x.png 2x'
          : '/nova-calligraphy.png 1x, /nova-calligraphy@2x.png 2x'
      }
      alt="Nova"
      className={`w-auto object-contain ${className}`}
      draggable={false}
    />
  );
};
