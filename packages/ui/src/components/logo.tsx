import { cn } from '../lib/cn';

export interface LogoProps {
  className?: string;
  showWordmark?: boolean;
}

export function Logo({ className, showWordmark = true }: LogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-fg', className)}>
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="text-accent"
      >
        <path
          d="M4 12h4l2-5 3 10 2-5h5"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showWordmark ? (
        <span className="font-display text-lg font-bold tracking-tight">
          Vinxa <span className="font-serif italic font-normal text-accent">Live</span>
        </span>
      ) : (
        <span className="sr-only">Vinxa Live</span>
      )}
    </span>
  );
}
