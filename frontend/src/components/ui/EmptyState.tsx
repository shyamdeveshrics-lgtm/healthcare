import type { ReactNode } from 'react';
import { Inbox } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center py-12 px-gutter-lg border border-dashed border-outline-variant rounded-md bg-surface-container-low/50',
        className
      )}
    >
      <div className="w-12 h-12 rounded-full bg-surface-container text-on-surface-variant flex items-center justify-center mb-gutter-sm">
        {icon ?? <Inbox className="w-6 h-6" aria-hidden="true" />}
      </div>
      <h3 className="font-title text-title-md text-on-surface">{title}</h3>
      {description && (
        <p className="font-body text-body-sm text-on-surface-variant max-w-sm mt-1">
          {description}
        </p>
      )}
      {action && <div className="mt-gutter-md">{action}</div>}
    </div>
  );
}
