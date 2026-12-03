import { formatTimestamp } from '@vinxa/shared';
import type { HTMLAttributes } from 'react';
import { cn } from '../lib/cn';

export interface RecPillProps extends HTMLAttributes<HTMLSpanElement> {
  elapsedMs: number;
  paused?: boolean;
  label?: string;
}

/** Always-visible recording indicator. Static in Phase 1; wired to capture in Phase 2. */
export function RecPill({
  elapsedMs,
  paused = false,
  label = 'REC',
  className,
  ...props
}: RecPillProps) {
  return (
    <span
      role="status"
      aria-live="polite"
      className={cn(
        'inline-flex h-7 items-center gap-2 rounded-pill border border-line bg-surface2 px-2.5 font-mono text-xs text-fg',
        className,
      )}
      {...props}
    >
      <span
        className={cn(
          'h-2 w-2 rounded-pill motion-reduce:animate-none',
          paused ? 'bg-warn' : 'animate-rec-pulse bg-rec',
        )}
        aria-hidden="true"
      />
      <span className={paused ? 'text-warn' : 'text-rec'}>{paused ? 'PAUSED' : label}</span>
      <span className="text-muted">{formatTimestamp(elapsedMs)}</span>
      <span className="sr-only">
        {paused ? 'Recording paused' : 'Recording in progress'} at {formatTimestamp(elapsedMs)}
      </span>
    </span>
  );
}
