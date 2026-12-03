import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { cn } from '../lib/cn';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-pill border px-2.5 py-0.5 text-xs font-medium',
  {
    variants: {
      variant: {
        neutral: 'border-line bg-surface2 text-muted',
        accent: 'border-transparent bg-accent text-accent-ink',
        info: 'border-info bg-surface2 text-info',
        success: 'border-success bg-surface2 text-success',
        warn: 'border-warn bg-surface2 text-warn',
        rec: 'border-rec bg-surface2 text-rec',
      },
    },
    defaultVariants: { variant: 'neutral' },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

type KnownStatus =
  | 'recording'
  | 'paused'
  | 'processing'
  | 'ready'
  | 'failed'
  | 'deleting';

const STATUS_STYLES: Record<KnownStatus, { label: string; className: string; dot: string }> = {
  recording: { label: 'Recording', className: 'border-rec text-rec', dot: 'bg-rec' },
  paused: { label: 'Paused', className: 'border-warn text-warn', dot: 'bg-warn' },
  processing: { label: 'Processing…', className: 'border-info text-info', dot: 'bg-info' },
  ready: { label: 'Ready', className: 'border-success text-success', dot: 'bg-success' },
  failed: { label: 'Failed', className: 'border-rec text-rec', dot: 'bg-rec' },
  deleting: { label: 'Deleting…', className: 'border-line text-muted', dot: 'bg-muted' },
};

export interface StatusChipProps extends HTMLAttributes<HTMLSpanElement> {
  status: string;
}

/** Status pill for a meeting row. Unknown statuses degrade to a neutral chip. */
export function StatusChip({ status, className, ...props }: StatusChipProps) {
  const known = (status in STATUS_STYLES ? status : 'ready') as KnownStatus;
  const style = STATUS_STYLES[known];
  const label = status in STATUS_STYLES ? style.label : status;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-pill border bg-surface2 px-2.5 py-0.5 text-xs font-medium',
        style.className,
        className,
      )}
      {...props}
    >
      <span
        className={cn('h-1.5 w-1.5 rounded-pill', style.dot, known === 'processing' && 'animate-pulse')}
        aria-hidden="true"
      />
      {label}
    </span>
  );
}
