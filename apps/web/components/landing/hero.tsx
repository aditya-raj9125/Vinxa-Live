import Link from 'next/link';
import { CheckCircle2, Laptop, Mic, ShieldCheck, Smartphone, Sparkles } from 'lucide-react';
import { Badge, Button, Keycap } from '@vinxa/ui';

export function Hero() {
  return (
    <section className="relative overflow-hidden px-4 pb-20 pt-12 sm:px-8 sm:pt-16 lg:px-10 lg:pt-20">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,color-mix(in_srgb,var(--accent)_16%,transparent),transparent_58%)]"
      />

      <div className="relative mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-[1.08fr_0.92fr] lg:gap-14">
        <div className="space-y-6">
          <div className="animate-vinxa-fade-up">
            <Badge variant="accent" className="gap-1.5 px-3 py-1 text-xs">
              <span className="h-2 w-2 animate-pulse rounded-full bg-current" />
              Bot-free · Chrome &amp; Edge MV3 · Nova-3
            </Badge>
          </div>

          <h1
            style={{ animationDelay: '70ms' }}
            className="animate-vinxa-fade-up font-display text-4xl font-bold tracking-tight text-fg sm:text-5xl lg:text-6xl"
          >
            Meetings,{' '}
            <span className="font-serif font-normal italic text-warn dark:text-accent">
              minus the note-taking.
            </span>
          </h1>

          <p
            style={{ animationDelay: '140ms' }}
            className="animate-vinxa-fade-up max-w-xl text-base leading-7 text-muted sm:text-lg"
          >
            Live speaker-labeled transcription and grounded AI notes for Google Meet, Microsoft Teams,
            and Zoom Web — synced in real time across your laptop, tablet, and phone without a bot
            joining the call.
          </p>

          <div
            style={{ animationDelay: '210ms' }}
            className="animate-vinxa-fade-up flex flex-wrap items-center gap-3 pt-1"
          >
            <Button size="lg" className="rounded-full transition-transform duration-150 hover:-translate-y-0.5" asChild>
              <Link href="/extension">Add to Chrome / Edge</Link>
            </Button>
            <Button
              size="lg"
              variant="secondary"
              className="rounded-full transition-transform duration-150 hover:-translate-y-0.5"
              asChild
            >
              <Link href="/app">Open Dashboard</Link>
            </Button>
          </div>

          <div
            style={{ animationDelay: '280ms' }}
            className="animate-vinxa-fade-up flex flex-wrap items-center gap-2.5 pt-2 text-xs text-muted"
          >
            <span>Press</span>
            <Keycap>Alt</Keycap>
            <Keycap>Shift</Keycap>
            <Keycap>V</Keycap>
            <span>inside Google Meet · Teams · Zoom Web</span>
          </div>
        </div>

        <div
          style={{ animationDelay: '180ms' }}
          className="animate-vinxa-fade-up"
        >
          <div className="animate-vinxa-float rounded-2xl border border-line bg-surface/95 p-5 shadow-soft backdrop-blur-md sm:p-6">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface2 px-4 py-3">
                <div className="flex items-center gap-2.5 text-sm font-medium text-fg">
                  <Mic className="h-4 w-4 text-accent" aria-hidden="true" />
                  <span>Mic (&ldquo;You&rdquo;) + Tab Audio</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <div className="flex h-4 items-end gap-0.5" aria-hidden="true">
                    <span style={{ animationDelay: '0ms' }} className="animate-vinxa-eq h-3 w-0.5 rounded-full bg-rec" />
                    <span style={{ animationDelay: '180ms' }} className="animate-vinxa-eq h-4 w-0.5 rounded-full bg-rec" />
                    <span style={{ animationDelay: '340ms' }} className="animate-vinxa-eq h-2.5 w-0.5 rounded-full bg-rec" />
                    <span style={{ animationDelay: '120ms' }} className="animate-vinxa-eq h-3.5 w-0.5 rounded-full bg-rec" />
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-rec/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-rec">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-rec" />
                    REC 04:12
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-muted">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1">
                  <ShieldCheck className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                  Consent Logged
                </span>
                <span aria-hidden="true">→</span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1">
                  <Laptop className="h-3.5 w-3.5 text-info" aria-hidden="true" />
                  <Smartphone className="h-3.5 w-3.5 text-info" aria-hidden="true" />
                  Realtime Cross-Device Sync
                </span>
              </div>

              <div className="space-y-2.5 rounded-xl border border-line bg-surface2/60 p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-fg">
                    <Sparkles className="h-3.5 w-3.5 text-warn dark:text-accent" aria-hidden="true" />
                    Grounded Notes Ready
                  </span>
                  <span className="rounded-full bg-surface px-2 py-0.5 font-mono text-[11px] text-muted">
                    Cited [01:14]
                  </span>
                </div>
                <p className="text-sm font-medium text-fg">
                  Decision: Launch Vinxa beta on 15 January.
                </p>
                <div className="flex items-center gap-2 text-xs text-muted">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
                  <span>Action: Arjun — Finalise landing page by Friday</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
