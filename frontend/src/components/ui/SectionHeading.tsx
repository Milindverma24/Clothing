import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { cn } from '../../utils/cn';

interface SectionHeadingProps {
  title: string;
  /** One short line under the title. */
  intro?: string;
  link?: { to: string; label: string };
  className?: string;
  /** Extra controls on the right (tabs, arrows). */
  children?: React.ReactNode;
  as?: 'h1' | 'h2';
}

/** Serif section title with an optional "view all" link, used across storefront pages. */
export const SectionHeading: React.FC<SectionHeadingProps> = ({
  title,
  intro,
  link,
  className,
  children,
  as: Tag = 'h2',
}) => (
  <div className={cn('mb-8 flex flex-col gap-4 sm:mb-10 sm:flex-row sm:items-end sm:justify-between', className)}>
    <div className="max-w-2xl">
      <Tag className="font-display text-[34px] leading-[1.05] text-ink sm:text-[44px]">{title}</Tag>
      {intro && <p className="mt-2 text-[15px] text-body">{intro}</p>}
    </div>
    {(children || link) && (
      <div className="flex items-center gap-4">
        {children}
        {link && (
          <Link
            to={link.to}
            className="group inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap text-sm text-ink"
          >
            <span className="link-underline">{link.label}</span>
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" strokeWidth={1.5} />
          </Link>
        )}
      </div>
    )}
  </div>
);
