import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../utils/cn';

const badgeVariants = cva(
  'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
  {
    variants: {
      variant: {
        default:
          'border-transparent bg-slate-900 text-white hover:bg-slate-800',
        secondary:
          'border-transparent bg-blue-100 text-blue-800 font-medium',
        accent:
          'border-transparent bg-lime-100 text-lime-900 font-bold',
        success:
          'border-transparent bg-emerald-100 text-emerald-800 font-medium',
        warning:
          'border-transparent bg-amber-100 text-amber-800 font-medium',
        destructive:
          'border-transparent bg-red-100 text-red-800 font-medium',
        outline:
          'border-slate-300 text-slate-700 bg-white',
        live:
          'border-red-200 bg-red-50 text-red-600 font-bold uppercase tracking-wide animate-pulse',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
