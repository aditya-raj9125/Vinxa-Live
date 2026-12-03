import { LIMITS } from '@vinxa/shared';
import type { CSSProperties, HTMLAttributes } from 'react';
import { cn } from '../lib/cn';

export interface SpeakerChipProps extends HTMLAttributes<HTMLSpanElement> {
  name: string;
  colorIndex: number;
}

/** Speaker label with one of 12 token-defined colours. Text stays on --text for AA contrast. */
export function SpeakerChip({ name, colorIndex, className, ...props }: SpeakerChipProps) {
  const index = Math.abs(Math.trunc(colorIndex)) % LIMITS.speakerColors;
  const style: CSSProperties = {
    backgroundColor: `color-mix(in srgb, var(--speaker-${index}) 16%, transparent)`,
    borderColor: `color-mix(in srgb, var(--speaker-${index}) 45%, transparent)`,
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-pill border bg-surface2 px-2 py-0.5 text-xs font-medium text-fg',
        className,
      )}
      style={style}
      {...props}
    >
      <span
        className="h-1.5 w-1.5 rounded-pill"
        style={{ backgroundColor: `var(--speaker-${index})` }}
        aria-hidden="true"
      />
      {name}
    </span>
  );
}
