import Link from 'next/link';
import { CheckCircle2, Mic, ShieldCheck, Sparkles } from 'lucide-react';
import { Badge, Button } from '@vinxa/ui';

export function Hero() {
  return (
    <section className="relative overflow-hidden px-4 pb-20 pt-14 sm:px-6 sm:pt-20">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(20,184,166,0.14),transparent_60%)]"
      />

      <div className="relative mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-6">
          <Badge className="border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300">
            Bot-free · Chrome &amp; Edge MV3 · Nova-3
          </Badge>

          <h1 className="font-display text-4xl font-bold tracking-tight text-fg sm:text-6xl">
            Meeting Stack for{' '}
            <span className="text-teal-600 dark:text-teal-400">Real Calls</span>
          </h1>

          <p className="max-w-xl text-base leading-7 text-muted sm:text-lg">
            End-to-end live transcription and grounded AI notes for Google Meet, Teams, and
            Zoom-web. Separate mic &amp; tab audio, instant speaker labels, and zero bots in the
            room.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button size="lg" className="rounded-full bg-neutral-950 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200" asChild>
              <Link href="/app">Open Dashboard</Link>
            </Button>
            <Button
              size="lg"
              className="rounded-full bg-teal-600 text-white hover:bg-teal-700"
              asChild
            >
              <Link href="/extension">Get Extension</Link>
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-muted">
            <span>Google Meet</span>
            <span>Microsoft Teams</span>
            <span>Zoom Web</span>
            <span>Hinglish &amp; en-IN</span>
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-surface/90 p-5 shadow-soft backdrop-blur">
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-line bg-surface2 px-4 py-3">
              <div className="flex items-center gap-2.5 text-sm font-medium text-fg">
                <Mic className="h-4 w-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                <span>Mic (&ldquo;You&rdquo;) + Tab Audio</span>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-red-500">
                ● REC 04:12
              </span>
            </div>

            <div className="flex items-center justify-center gap-3 text-xs text-muted">
              <span className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-3 py-1">
                <ShieldCheck className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                Consent Logged
              </span>
              <span>→</span>
              <span className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-3 py-1 font-mono">
                Nova-3 · ≤ 2s
              </span>
            </div>

            <div className="space-y-2.5 rounded-xl border border-teal-500/30 bg-teal-500/5 p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-teal-700 dark:text-teal-300">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Grounded Notes Ready
                </span>
                <span className="font-mono text-muted">Cited [01:14]</span>
              </div>
              <p className="text-sm font-medium text-fg">
                Decision: Launch Vinxa beta on 15 January.
              </p>
              <div className="flex items-center gap-2 text-xs text-muted">
                <CheckCircle2 className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                <span>Action: Arjun — Finalise landing page by Friday</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
