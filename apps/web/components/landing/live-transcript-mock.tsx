'use client';

import { useEffect, useState } from 'react';
import { RecPill, SpeakerChip } from '@vinxa/ui';

interface MockLine {
  speaker: string;
  colorIndex: number;
  at: string;
  text: string;
}

const LINES: MockLine[] = [
  { speaker: 'You', colorIndex: 0, at: '0:04', text: 'Let us decide the launch date.' },
  { speaker: 'Speaker 2', colorIndex: 4, at: '0:08', text: 'The fifteenth works if security wraps by the tenth.' },
  { speaker: 'You', colorIndex: 0, at: '0:12', text: 'Agreed — we launch on the fifteenth of January.' },
  { speaker: 'Speaker 2', colorIndex: 4, at: '0:17', text: 'I will finalise the landing page by Friday.' },
];

export function LiveTranscriptMock() {
  const total = LINES.reduce((sum, line) => sum + line.text.length, 0);
  const [visible, setVisible] = useState(0);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setVisible(total);
      return;
    }

    const timer = window.setInterval(() => {
      setVisible((current) => (current >= total ? 0 : current + 2));
    }, 45);

    return () => window.clearInterval(timer);
  }, [total]);

  let consumed = 0;

  return (
    <figure className="relative rounded-xl border border-line bg-surface p-4 shadow-soft sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <RecPill elapsedMs={23_000} />
          <span className="hidden font-mono text-xs text-muted sm:inline">meet.google.com</span>
        </div>
        <span className="text-xs text-muted">Live transcript · demo</span>
      </div>

      <div className="space-y-3" aria-hidden="true">
        {LINES.map((line) => {
          const remaining = Math.max(0, visible - consumed);
          consumed += line.text.length;
          const shown = line.text.slice(0, remaining);
          const complete = remaining >= line.text.length;

          return (
            <div key={line.at} className="flex items-start gap-3">
              <span className="mt-0.5 hidden w-20 shrink-0 sm:block">
                <SpeakerChip name={line.speaker} colorIndex={line.colorIndex} />
              </span>
              <span className="mt-1 shrink-0 font-mono text-xs text-muted">{line.at}</span>
              <p className={`text-sm leading-6 ${complete ? 'text-fg' : 'text-muted italic'}`}>
                {shown}
                {!complete && shown.length > 0 ? <span className="animate-pulse">▍</span> : null}
              </p>
            </div>
          );
        })}
      </div>

      <figcaption className="sr-only">
        Illustration of a live transcript with speaker labels and timestamps.
      </figcaption>
    </figure>
  );
}
