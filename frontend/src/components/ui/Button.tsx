import React from 'react';
import { cn } from '../../utils/cn';

// ComponentProps includes `ref`, which React 19 passes to function components as a regular prop.
export interface ButtonProps extends React.ComponentProps<'button'> {
  variant?: 'primary' | 'secondary' | 'subtle' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className = '',
  disabled,
  ...props
}) => {
  const baseStyles =
    'inline-flex items-center justify-center font-medium transition-[background-color,border-color,color,transform] duration-200 cursor-pointer select-none active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed disabled:pointer-events-none';

  const variantStyles = {
    primary: 'bg-ink text-white hover:bg-[#2a2a2a] active:bg-[#3a3a3a]',
    secondary: 'bg-white text-ink border border-line-strong hover:border-ink',
    subtle: 'bg-paper text-ink hover:bg-paper-deep',
    danger: 'bg-sale text-white hover:bg-[#911c13]',
  };

  const sizeStyles = {
    sm: 'text-[13px] px-4 py-2 rounded-full min-h-[36px] gap-1.5',
    md: 'text-sm px-6 py-3 rounded-full min-h-[44px] gap-2',
    lg: 'text-[15px] px-8 py-3.5 rounded-full min-h-[52px] gap-2',
  };

  const widthStyle = fullWidth ? 'w-full' : '';

  return (
    <button
      className={cn(baseStyles, variantStyles[variant], sizeStyles[size], widthStyle, className)}
      disabled={disabled}
      {...props}
    >
      {children}
    </button>
  );
};

