import Link from 'next/link';
import { Button, Keycap } from '@vinxa/ui';
import { Reveal } from './reveal';

export function GetStarted() {
  return (
    <section className="px-4 py-20 sm:px-8 lg:px-10">
      <Reveal className="mx-auto max-w-6xl space-y-10">
        <div className="text-center">
          <h2 className="font-display text-3xl font-bold tracking-tight text-fg sm:text-4xl">
            Get Started
          </h2>
          <p className="mt-2 text-sm text-muted">
            Capture on desktop, review and check off action items across every device.
          </p>
        </div>

        <div className="grid gap-8 md:grid-cols-2">
          <div className="flex flex-col items-center space-y-5 text-center">
            <div className="w-full rounded-2xl border border-line bg-surface p-5 text-left shadow-sm transition-transform duration-200 hover:-translate-y-1">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-rec" />
                  <span className="h-2.5 w-2.5 rounded-full bg-warn" />
                  <span className="h-2.5 w-2.5 rounded-full bg-success" />
                </div>
                <span className="rounded-md border border-line bg-surface2 px-2 py-0.5 font-mono text-[10px] text-muted">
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
            <div className="flex flex-wrap justify-center gap-3">
              <Button variant="secondary" size="sm" asChild>
                <Link href="/privacy">Read Privacy</Link>
              </Button>
              <Button size="sm" asChild>
                <Link href="/app/record">Recorder →</Link>
              </Button>
            </div>
          </div>

          <div className="flex flex-col items-center space-y-5 text-center">
            <div className="flex w-full items-center justify-center rounded-2xl border border-line bg-surface2/80 p-6 shadow-sm transition-transform duration-200 hover:-translate-y-1">
              <div className="w-full max-w-[17rem] rounded-2xl border border-line bg-surface p-4 text-left shadow-md">
                <div className="flex items-center justify-between border-b border-line pb-2.5">
                  <span className="text-xs font-bold text-fg">Vinxa Live</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-semibold text-success">
                    <span className="h-1.5 w-1.5 rounded-full bg-current" />
                    Ready
                  </span>
                </div>
                <p className="mt-3 text-xs font-medium text-fg">Tab + Mic · Google Meet</p>
                <p className="mt-1.5 flex items-center gap-1 text-[11px] text-muted">
                  Press <Keycap>Alt</Keycap> <Keycap>Shift</Keycap> <Keycap>V</Keycap>
                </p>
                <div className="mt-3 rounded-xl bg-accent py-2 text-center text-xs font-bold text-accent-ink">
                  Start recording
                </div>
              </div>
            </div>
            <div className="space-y-2">
              <h3 className="font-display text-xl font-bold text-fg">
                Setup Extension in Chrome or Edge
              </h3>
              <p className="text-sm text-muted">
                Load unpacked, press Alt+Shift+V in any call, and get real-time synced notes.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-3">
              <Button variant="secondary" size="sm" asChild>
                <Link href="/app/settings">Hotkeys</Link>
              </Button>
              <Button size="sm" asChild>
                <Link href="/extension">Setup Extension</Link>
              </Button>
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
