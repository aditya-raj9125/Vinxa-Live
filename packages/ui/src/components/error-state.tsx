import { AlertTriangle } from 'lucide-react';
import type { HTMLAttributes } from 'react';
import { Button } from './button';
import { cn } from '../lib/cn';

export interface ErrorStateProps extends HTMLAttributes<HTMLDivElement> {
  title?: string;
  message?: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export function ErrorState({
  title = 'Something went wrong',
  message = 'The page could not load. Please try again.',
  onRetry,
  retryLabel = 'Retry',
  className,
  ...props
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-lg border border-line bg-surface px-6 py-14 text-center',
        className,
      )}
      {...props}
    >
      <AlertTriangle className="h-6 w-6 text-warn" aria-hidden="true" />
      <h2 className="text-lg font-semibold text-fg">{title}</h2>
      <p className="max-w-md text-sm text-muted">{message}</p>
      {onRetry ? (
        <Button variant="secondary" onClick={onRetry}>
          {retryLabel}
        </Button>
      ) : null}
    </div>
  );
}
