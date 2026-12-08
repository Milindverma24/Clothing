import React from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export const Input: React.FC<InputProps> = ({
  label,
  error,
  id,
  className = '',
  ...props
}) => {
  const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-[13px] font-medium text-ink mb-1.5"
        >
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={`w-full bg-white text-ink placeholder:text-muted text-sm px-4 py-3 min-h-[44px] rounded-lg border border-line-strong hover:border-[#a8a6a1] focus:border-ink focus:outline-none focus:ring-1 focus:ring-ink transition-colors duration-150 ${
          error ? 'border-[#b42318] focus:border-[#b42318]' : ''
        } ${className}`}
        {...props}
      />
      {error && <p className="text-xs text-[#b42318] mt-1.5 font-medium">{error}</p>}
    </div>
  );
};
