import Link from 'next/link';
import { Button } from '@vinxa/ui';

export function GetStarted() {
  return (
    <section className="px-4 py-20 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-10">
        <div className="text-center">
          <h2 className="font-display text-3xl font-bold tracking-tight text-fg sm:text-4xl">
            Get Started
          </h2>
          <p className="mt-2 text-sm text-muted">Bot-free Meeting Notes, Simplified</p>
        </div>

        <div className="grid gap-8 md:grid-cols-2">
          <div className="flex flex-col items-center space-y-5 text-center">
            <div className="w-full rounded-2xl border border-line bg-surface p-5 text-left shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                </div>
                <span className="rounded border border-line px-2 py-0.5 font-mono text-[10px] text-muted">
                  capture-core.ts
                </span>
              </div>
              <pre className="overflow-x-auto font-mono text-xs leading-6 text-fg">
{`// Dual-source PCM16 16kHz pipeline
await recorder.start({
  sources: ['mic', 'tab'],
  language: 'en-IN',
  consentVersion: '2026-12-v1',
});`}
              </pre>
            </div>
            <div className="space-y-2">
              <h3 className="font-display text-xl font-bold text-fg">Browser Recorder</h3>
              <p className="text-sm text-muted">
                Capture microphone and shared-tab audio directly in your browser. Zero installs.
              </p>
            </div>
            <div className="flex gap-3">
              <Button variant="secondary" size="sm" asChild>
                <Link href="/privacy">Read Privacy</Link>
              </Button>
              <Button
                size="sm"
                className="bg-neutral-950 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950"
                asChild
              >
                <Link href="/app/record">Recorder →</Link>
              </Button>
            </div>
          </div>

          <div className="flex flex-col items-center space-y-5 text-center">
            <div className="flex w-full items-center justify-center rounded-2xl border border-line bg-gradient-to-br from-teal-500/15 to-surface2 p-6 shadow-sm">
              <div className="w-64 rounded-xl border border-line bg-surface p-4 text-left shadow-md">
                <div className="flex items-center justify-between border-b border-line pb-2">
                  <span className="text-xs font-bold text-fg">Vinxa Live</span>
                  <span className="rounded-full bg-teal-500/15 px-2 py-0.5 text-[10px] font-medium text-teal-700 dark:text-teal-300">
                    Connected
                  </span>
                </div>
                <p className="mt-3 text-xs font-medium text-fg">Tab + Mic · Google Meet</p>
                <p className="mt-1 text-[11px] text-muted">
                  Press <kbd className="rounded border border-line px-1 font-mono">Alt+Shift+R</kbd> anywhere
                </p>
                <div className="mt-3 rounded-lg bg-teal-600 py-1.5 text-center text-xs font-semibold text-white">
                  Start Capture
                </div>
              </div>
            </div>
            <div className="space-y-2">
              <h3 className="font-display text-xl font-bold text-fg">
                Setup Extension in 60 Seconds
              </h3>
              <p className="text-sm text-muted">
                Load in Chrome or Edge, press Alt+Shift+R in any call, and get grounded notes.
              </p>
            </div>
            <div className="flex gap-3">
              <Button variant="secondary" size="sm" asChild>
                <Link href="/app/settings">Hotkeys</Link>
              </Button>
              <Button size="sm" className="bg-teal-600 text-white hover:bg-teal-700" asChild>
                <Link href="/extension">Setup Extension</Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
