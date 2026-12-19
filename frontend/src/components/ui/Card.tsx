import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const paddingClasses: Record<NonNullable<CardProps['padding']>, string> = {
  none: '',
  sm: 'p-gutter-sm',
  md: 'p-gutter-md',
  lg: 'p-gutter-lg',
};

export function Card({ className, padding = 'md', children, ...props }: CardProps) {
  return (
    <div
      className={cn(
        'bg-surface-container-lowest border border-outline-variant rounded-md',
        paddingClasses[padding],
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  className,
  title,
  subtitle,
  action,
  children,
}: {
  className?: string;
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex items-start justify-between gap-gutter-md pb-gutter-sm border-b border-outline-variant',
        className
      )}
    >
      {children ?? (
        <div className="min-w-0">
          {title && (
            <h3 className="font-headline text-headline-md text-on-surface truncate">
              {title}
            </h3>
          )}
          {subtitle && (
            <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
              {subtitle}
            </p>
          )}
        </div>
      )}
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
