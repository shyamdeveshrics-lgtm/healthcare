import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  width?: 'sm' | 'md' | 'lg';
  className?: string;
}

const widthClasses: Record<NonNullable<DrawerProps['width']>, string> = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
};

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  width = 'md',
  className,
}: DrawerProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-title"
    >
      <div
        className="fixed inset-0 bg-inverse-surface/40 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className={cn(
          'relative z-10 w-full bg-surface-container-lowest border-l border-outline-variant shadow-2xl flex flex-col h-full',
          widthClasses[width],
          className
        )}
      >
        <div className="flex items-start justify-between gap-gutter-md px-gutter-lg py-gutter-md border-b border-outline-variant">
          <div className="min-w-0">
            <h2
              id="drawer-title"
              className="font-headline text-headline-md text-on-surface"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="w-8 h-8 inline-flex items-center justify-center rounded border border-outline-variant text-on-surface-variant hover:bg-surface-container-low cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-gutter-lg">{children}</div>

        {footer && (
          <div className="px-gutter-lg py-gutter-md border-t border-outline-variant bg-surface-container-low flex items-center justify-end gap-gutter-sm">
            {footer}
          </div>
        )}
      </aside>
    </div>
  );
}
