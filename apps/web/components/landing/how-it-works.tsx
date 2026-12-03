'use client';

import { useState } from 'react';
import { Badge } from '@vinxa/ui';

const SCENARIOS = [
  {
    id: 'meet',
    label: 'Google Meet',
    status: 'Extension · Alt+Shift+R',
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
    <section id="how-it-works" className="bg-neutral-950 px-4 py-20 text-white sm:px-6">
      <div className="mx-auto max-w-5xl space-y-8 text-center">
        <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          How Vinxa Actually Works
        </h2>

        <div className="flex flex-wrap justify-center gap-2">
          {SCENARIOS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelected(item.id)}
              className={`rounded-full border px-4 py-2 text-xs font-medium transition-colors ${
                selected === item.id
                  ? 'border-teal-500/60 bg-teal-500/15 text-teal-300'
                  : 'border-neutral-800 bg-neutral-900 text-neutral-400 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="mx-auto max-w-3xl rounded-2xl border border-teal-500/20 bg-gradient-to-b from-teal-950/40 to-neutral-950 p-6 text-left shadow-2xl sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800 pb-4">
            <span className="font-mono text-xs text-teal-400">{current.status}</span>
            <Badge className="border-red-500/40 bg-red-500/15 text-red-400">● REC · No Bot</Badge>
          </div>

          <div className="mt-5 space-y-3">
            {current.lines.map((line) => (
              <div key={line.time} className="rounded-xl border border-neutral-800 bg-neutral-900/80 p-3.5">
                <div className="flex items-center justify-between text-xs text-neutral-400">
                  <span className="font-semibold text-teal-300">{line.speaker}</span>
                  <span className="font-mono">{line.time}</span>
                </div>
                <p className="mt-1 text-sm text-neutral-100">{line.text}</p>
              </div>
            ))}
          </div>

          <div className="mt-5 rounded-xl border border-teal-500/30 bg-teal-500/10 p-3.5 text-sm text-teal-200">
            <strong>Grounded Note:</strong> {current.decision}
          </div>
        </div>
      </div>
    </section>
  );
}
