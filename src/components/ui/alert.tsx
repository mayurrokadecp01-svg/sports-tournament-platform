import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { AlertCircle, CheckCircle2, Info, AlertTriangle } from 'lucide-react';
import { cn } from '../../utils/cn';

const alertVariants = cva(
  'relative w-full rounded-xl border p-4 text-sm [&>svg~*]:pl-7 [&>svg+div]:translate-y-[-3px] [&>svg]:absolute [&>svg]:left-4 [&>svg]:top-4',
  {
    variants: {
      variant: {
        default: 'bg-white border-slate-200 text-slate-800 [&>svg]:text-slate-600',
        info: 'bg-blue-50/70 border-blue-200 text-blue-900 [&>svg]:text-blue-600',
        success: 'bg-emerald-50/70 border-emerald-200 text-emerald-900 [&>svg]:text-emerald-600',
        warning: 'bg-amber-50/70 border-amber-200 text-amber-900 [&>svg]:text-amber-600',
        destructive: 'bg-red-50/70 border-red-200 text-red-900 [&>svg]:text-red-600',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

interface AlertProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof alertVariants> {
  icon?: 'info' | 'success' | 'warning' | 'destructive' | boolean;
}

const Alert = React.forwardRef<HTMLDivElement, AlertProps>(
  ({ className, variant = 'default', icon = true, children, ...props }, ref) => {
    const renderIcon = () => {
      if (icon === false) return null;
      if (variant === 'info' || (typeof icon === 'string' && icon === 'info')) {
        return <Info className="h-5 w-5" />;
      }
      if (variant === 'success' || (typeof icon === 'string' && icon === 'success')) {
        return <CheckCircle2 className="h-5 w-5" />;
      }
      if (variant === 'warning' || (typeof icon === 'string' && icon === 'warning')) {
        return <AlertTriangle className="h-5 w-5" />;
      }
      if (variant === 'destructive' || (typeof icon === 'string' && icon === 'destructive')) {
        return <AlertCircle className="h-5 w-5" />;
      }
      return <Info className="h-5 w-5" />;
    };

    return (
      <div
        ref={ref}
        role="alert"
        className={cn(alertVariants({ variant }), className)}
        {...props}
      >
        {renderIcon()}
        {children}
      </div>
    );
  }
);
Alert.displayName = 'Alert';

const AlertTitle = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLHeadingElement>
>(({ className, ...props }, ref) => (
  <h5
    ref={ref}
    className={cn('mb-1 font-bold leading-none tracking-tight', className)}
    {...props}
  />
));
AlertTitle.displayName = 'AlertTitle';

const AlertDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn('text-sm [&_p]:leading-relaxed text-inherit opacity-90', className)}
    {...props}
  />
));
AlertDescription.displayName = 'AlertDescription';

export { Alert, AlertTitle, AlertDescription };
