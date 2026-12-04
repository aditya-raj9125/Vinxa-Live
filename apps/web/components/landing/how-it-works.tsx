'use client';

import { useState } from 'react';
import { Laptop, Smartphone } from 'lucide-react';
import { Badge } from '@vinxa/ui';
import { Reveal } from './reveal';

const SCENARIOS = [
  {
    id: 'meet',
    label: 'Google Meet',
    status: 'Extension · Alt+Shift+V',
    lines: [
      { speaker: 'Priya (You)', time: '00:42', text: "Agreed, we'll launch the beta on 15 January." },
      { speaker: 'Arjun', time: '00:48', text: "Sure, I'll finalise the landing page by Friday." },
    ],
    decision: 'Launch beta on 15 January [00:42]',
  },
  {
    id: 'teams',
    label: 'Microsoft Teams',
    status: 'Extension · Tab + Mic',
    lines: [
      { speaker: 'Priya (You)', time: '01:10', text: "Let's push the Azure DevOps integration to next sprint." },
      { speaker: 'Arjun', time: '01:16', text: 'Fine, we will plan it for next sprint.' },
    ],
    decision: 'Azure DevOps integration → next sprint [01:10]',
  },
  {
    id: 'zoom',
    label: 'Zoom Web',
    status: 'Web Recorder · Tab Share',
    lines: [
      { speaker: 'Priya (You)', time: '02:05', text: 'Event budget is ₹50,000, I will confirm with finance tomorrow.' },
      { speaker: 'Meera', time: '02:12', text: 'I will send over the pricing copy today.' },
    ],
    decision: 'Confirm ₹50,000 event budget tomorrow [02:05]',
  },
] as const;

export function HowItWorks() {
  const [selected, setSelected] = useState<'meet' | 'teams' | 'zoom'>('meet');
  const current = SCENARIOS.find((s) => s.id === selected) ?? SCENARIOS[0];

  return (
    <section
      id="how-it-works"
      className="border-y border-line bg-surface2/60 px-4 py-20 sm:px-8 lg:px-10"
    >
      <Reveal className="mx-auto max-w-6xl space-y-8 text-center">
        <div className="space-y-2">
          <h2 className="font-display text-3xl font-bold tracking-tight text-fg sm:text-4xl">
            How Vinxa Actually Works
          </h2>
          <p className="mx-auto max-w-xl text-sm text-muted">
            Capture in your browser tab and follow the transcript, summary, and action items live
            from any signed-in device.
          </p>
        </div>

        <div className="flex flex-wrap justify-center gap-2">
          {SCENARIOS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelected(item.id)}
              className={`rounded-full border px-4 py-2 text-xs font-semibold transition-all duration-150 ${
                selected === item.id
                  ? 'border-accent bg-accent text-accent-ink shadow-sm'
                  : 'border-line bg-surface text-muted hover:border-fg/30 hover:text-fg'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div
          key={current.id}
          className="animate-vinxa-fade-up mx-auto max-w-3xl rounded-2xl border border-line bg-surface p-5 text-left shadow-soft sm:p-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
            <span className="font-mono text-xs font-medium text-fg">{current.status}</span>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface2 px-2.5 py-1 text-[11px] font-medium text-muted">
                <Laptop className="h-3 w-3 text-info" aria-hidden="true" />
                <Smartphone className="h-3 w-3 text-info" aria-hidden="true" />
                Synced live
              </span>
              <Badge variant="rec" className="gap-1.5">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" />
                REC · No Bot
              </Badge>
            </div>
          </div>

          <div className="mt-5 space-y-3">
            {current.lines.map((line, index) => (
              <div
                key={line.time}
                style={{ animationDelay: `${index * 90}ms` }}
                className="animate-vinxa-fade-up rounded-xl border border-line bg-surface2/60 p-3.5 transition-colors hover:bg-surface2"
              >
                <div className="flex items-center justify-between text-xs text-muted">
                  <span className="font-semibold text-fg">{line.speaker}</span>
                  <span className="font-mono">{line.time}</span>
                </div>
                <p className="mt-1 text-sm text-fg">{line.text}</p>
              </div>
            ))}
          </div>

          <div className="mt-5 rounded-xl border border-accent/40 bg-accent/10 p-3.5 text-sm text-fg">
            <strong className="font-semibold">Grounded Note:</strong> {current.decision}
          </div>
        </div>
      </Reveal>
    </section>
  );
}
