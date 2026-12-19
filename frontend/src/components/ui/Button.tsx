import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-gutter-sm rounded font-label transition-colors duration-state-change cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:opacity-50 disabled:cursor-not-allowed',
  {
    variants: {
      variant: {
        primary:
          'bg-primary text-on-primary border border-primary hover:bg-on-primary-container',
        secondary:
          'bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low',
        ghost:
          'bg-transparent text-on-surface-variant border border-transparent hover:bg-surface-container-low hover:text-on-surface',
        danger:
          'bg-error text-on-error border border-error hover:bg-on-error-container',
        success:
          'bg-success text-on-success border border-success hover:bg-on-success-container',
      },
      size: {
        sm: 'px-3 py-1.5 text-label-md min-h-[32px]',
        md: 'px-gutter-md py-gutter-sm text-label-lg min-h-[38px]',
        lg: 'px-5 py-2.5 text-label-lg min-h-[48px]',
        icon: 'w-9 h-9 p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
  icon?: ReactNode;
}

export function Button({
  className,
  variant,
  size,
  loading = false,
  icon,
  children,
  disabled,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
      ) : icon ? (
        <span className="shrink-0 inline-flex items-center" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      {children}
    </button>
  );
}
