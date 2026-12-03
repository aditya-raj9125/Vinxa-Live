import { Download, Keyboard, Mic, Sparkles } from 'lucide-react';

const STEPS = [
  {
    icon: Download,
    title: 'Install once',
    body: 'Add the Vinxa Live extension to Chrome or Edge. No bot joins the call; no calendar access.',
  },
  {
    icon: Keyboard,
    title: 'Press Alt+Shift+R',
    body: 'A consent countdown appears, then a REC pill stays visible for as long as audio is captured.',
  },
  {
    icon: Mic,
    title: 'Talk normally',
    body: 'Your mic and the meeting tab stream separately, so “You” stays distinct from remote speakers.',
  },
  {
    icon: Sparkles,
    title: 'Leave with notes',
    body: 'Decisions, owners and action items are grounded in the transcript — ready before the next call.',
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="border-b border-line py-16 sm:py-24">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <p className="text-sm font-medium text-accent">How it works</p>
        <h2 className="mt-2 text-balance font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Four steps, zero bots in the room.
        </h2>

        <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, index) => (
            <li key={step.title} className="rounded-lg border border-line bg-surface p-5">
              <div className="flex items-center justify-between">
                <step.icon className="h-5 w-5 text-accent" aria-hidden="true" />
                <span className="font-mono text-xs text-muted">0{index + 1}</span>
              </div>
              <h3 className="mt-4 font-display text-lg font-bold">{step.title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted">{step.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
