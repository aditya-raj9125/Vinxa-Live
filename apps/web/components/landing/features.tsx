import {
  FileText,
  Fingerprint,
  Languages,
  Link2,
  RefreshCcw,
  Search,
} from 'lucide-react';

const FEATURES = [
  {
    icon: Fingerprint,
    title: '“You” vs remote speakers',
    body: 'Two separate audio sources mean your microphone is never guessed at; remote speakers are diarised from the tab.',
  },
  {
    icon: RefreshCcw,
    title: 'Two-pass transcript',
    body: 'Live words appear in under two seconds; after stop, a refinement pass improves the record atomically.',
  },
  {
    icon: FileText,
    title: 'Grounded notes',
    body: 'Summary, decisions and action items cite real transcript segments. Unknown owners and dates stay null.',
  },
  {
    icon: Search,
    title: 'Search that jumps',
    body: 'Find a phrase across every meeting and land at the exact moment, with the sentence highlighted.',
  },
  {
    icon: Languages,
    title: 'English (India) + Hinglish',
    body: 'Pick the language per meeting; add a glossary of names and product terms for better recognition.',
  },
  {
    icon: Link2,
    title: 'Share, export, delete',
    body: 'Export Markdown or PDF, share a revocable read-only link, or delete permanently with a receipt.',
  },
];

export function Features() {
  return (
    <section className="border-b border-line py-16 sm:py-24">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <p className="text-sm font-medium text-accent">Features</p>
        <h2 className="mt-2 text-balance font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Built for the two minutes after the call.
        </h2>

        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <li key={feature.title} className="rounded-lg border border-line bg-surface p-5">
              <feature.icon className="h-5 w-5 text-accent" aria-hidden="true" />
              <h3 className="mt-4 font-display text-lg font-bold">{feature.title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted">{feature.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
