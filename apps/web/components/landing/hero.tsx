import Link from 'next/link';
import { Button, Keycap, SpeakerChip, Badge } from '@vinxa/ui';
import { LiveTranscriptMock } from './live-transcript-mock';

export function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-line">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,var(--navy-a),var(--navy-b)_65%)]"
      />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 surface-grid opacity-20" />

      <div className="relative mx-auto w-full max-w-6xl px-4 pb-16 pt-20 sm:px-6 sm:pb-24 sm:pt-28">
        <div className="mx-auto max-w-3xl text-center">
          <Badge variant="accent" className="mb-6">
            Bot-free meeting notes
          </Badge>

          <h1 className="text-balance font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl lg:text-7xl">
            Meetings,{' '}
            <span className="font-serif font-normal italic text-accent">minus the note-taking.</span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-balance text-base text-muted sm:text-lg">
            Vinxa Live listens in your browser — no bot — and hands you decisions and action items
            before your next call.
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button size="lg" asChild>
              <Link href="/extension">Add to Chrome / Edge</Link>
            </Button>
            <Button size="lg" variant="secondary" asChild>
              <Link href="/login?next=/app">Open dashboard</Link>
            </Button>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-2 text-sm text-muted">
            <span>then press</span>
            <Keycap>Alt</Keycap>
            <Keycap>Shift</Keycap>
            <Keycap>R</Keycap>
            <span>in a Meet, Teams or Zoom web tab</span>
          </div>
        </div>

        <div className="mx-auto mt-14 max-w-4xl">
          <LiveTranscriptMock />
        </div>

        <div className="pointer-events-none absolute left-8 top-24 hidden xl:block" aria-hidden="true">
          <div className="animate-float-chip rounded-pill border border-line bg-surface px-3 py-1.5 text-xs text-fg shadow-soft">
            <SpeakerChip name="Speaker 2" colorIndex={4} className="border-0 bg-transparent px-0" />
            <span className="ml-1 font-mono text-muted">00:41</span>
          </div>
        </div>
        <div
          className="pointer-events-none absolute right-12 top-48 hidden animate-float-chip rounded-pill border border-line bg-surface px-3 py-1.5 text-xs text-accent shadow-soft xl:block"
          aria-hidden="true"
        >
          Decision · launch 15 Jan
        </div>
      </div>
    </section>
  );
}
