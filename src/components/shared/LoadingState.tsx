import React from 'react';
import { Loader2 } from 'lucide-react';

interface LoadingStateProps {
  message?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const LoadingState: React.FC<LoadingStateProps> = ({
  message = 'Loading tournament data...',
  size = 'md',
}) => {
  const spinnerSize =
    size === 'sm' ? 'h-5 w-5' : size === 'lg' ? 'h-10 w-10' : 'h-7 w-7';

  return (
    <div className="flex flex-col items-center justify-center p-12 text-slate-500">
      <Loader2 className={`${spinnerSize} animate-spin text-blue-600 mb-3`} />
      <p className="text-sm font-medium">{message}</p>
    </div>
  );
};
