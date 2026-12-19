import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const sizeClasses: Record<NonNullable<ModalProps['size']>, string> = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
};

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  size = 'md',
  className,
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', 'true');
        }
      }
    } else if (dialog.open) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [open]);

  const handleCancel = (e: React.SyntheticEvent<HTMLDialogElement>) => {
    e.preventDefault();
    onClose();
  };

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (e.target === dialogRef.current) {
      onClose();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      onCancel={handleCancel}
      onClick={handleBackdropClick}
      aria-labelledby="modal-title"
      className={cn(
        'w-[calc(100%-2rem)] rounded-lg bg-surface-container-lowest text-on-surface border border-outline-variant p-0 shadow-xl backdrop:bg-inverse-surface/45',
        sizeClasses[size],
        className
      )}
    >
      {open && (
        <div className="flex flex-col max-h-[88vh]">
          <div className="flex items-start justify-between gap-gutter-md px-gutter-lg py-gutter-md border-b border-outline-variant">
            <div className="min-w-0">
              <h2
                id="modal-title"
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
              aria-label="Close modal"
              className="w-8 h-8 inline-flex items-center justify-center rounded border border-outline-variant text-on-surface-variant hover:bg-surface-container-low cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="p-gutter-lg overflow-y-auto flex-1">{children}</div>

          {footer && (
            <div className="px-gutter-lg py-gutter-md border-t border-outline-variant bg-surface-container-low flex items-center justify-end gap-gutter-sm">
              {footer}
            </div>
          )}
        </div>
      )}
    </dialog>
  );
}
