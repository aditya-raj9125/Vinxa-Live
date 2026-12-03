import Link from 'next/link';
import { Eye, ShieldCheck, Trash2 } from 'lucide-react';
import { Button } from '@vinxa/ui';

const POINTS = [
  {
    icon: Eye,
    title: 'Consent before capture',
    body: 'Nothing starts without an explicit action and a stored consent record. A REC pill and toolbar badge stay visible while recording.',
  },
  {
    icon: ShieldCheck,
    title: 'Only you can read it',
    body: 'Row-level security ties every meeting to your account. Audio goes only to the transcription provider and private Supabase Storage.',
  },
  {
    icon: Trash2,
    title: 'Deletion is real',
    body: 'One click removes audio, transcript and notes — and returns a receipt with exactly what was deleted.',
  },
];

export function PrivacySection() {
  return (
    <section id="privacy" className="border-b border-line bg-surface py-16 sm:py-24">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_1.2fr] lg:items-center">
        <div>
          <p className="text-sm font-medium text-accent">Privacy &amp; trust</p>
          <h2 className="mt-2 text-balance font-display text-3xl font-bold tracking-tight sm:text-4xl">
            Recording should never feel sneaky.
          </h2>
          <p className="mt-4 text-muted">
            Vinxa Live is built around visible consent and permanent deletion. Participants always
            know; you always own the data.
          </p>
          <Button variant="secondary" className="mt-6" asChild>
            <Link href="/privacy">Read the privacy note</Link>
          </Button>
        </div>

        <ul className="space-y-3">
          {POINTS.map((point) => (
            <li key={point.title} className="flex gap-4 rounded-lg border border-line bg-bg p-5">
              <point.icon className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
              <div>
                <h3 className="font-semibold">{point.title}</h3>
                <p className="mt-1 text-sm leading-6 text-muted">{point.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
