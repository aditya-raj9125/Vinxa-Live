import type { HTMLAttributes } from 'react';
import { cn } from '../lib/cn';

/** Small keyboard key chip, e.g. Alt · Shift · R. */
export function Keycap({ className, children, ...props }: HTMLAttributes<HTMLElement>) {
  return (
    <kbd
      className={cn(
        'inline-flex h-7 min-w-7 items-center justify-center rounded-sm border border-line bg-surface2 px-1.5 font-mono text-xs text-fg shadow-[0_2px_0_0_var(--border)]',
        className,
      )}
      {...props}
    >
      {children}
    </kbd>
  );
}
