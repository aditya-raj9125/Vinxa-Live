import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Keycap } from '@vinxa/ui';
import { ExtensionStatusChip } from '@/components/app/extension-status-chip';

export const metadata: Metadata = { title: 'Getting started' };

const CARDS = [
  {
    step: '01',
    title: 'Install the extension',
    body: 'Chrome and Edge sideload instructions are on the install page. The extension auto-detects once it is loaded.',
    href: '/extension',
    cta: 'Install guide',
  },
  {
    step: '02',
    title: 'Test your microphone',
    body: 'The Phase 2 recorder adds a live mic meter and device picker here. For now, check that your browser can access the microphone.',
    href: '/app/record',
    cta: 'Open recorder',
  },
  {
    step: '03',
    title: 'Know how consent works',
    body: 'You will always confirm that participants are told. The REC pill and toolbar badge stay visible while recording; deletion is permanent.',
    href: '/privacy',
    cta: 'Read privacy note',
  },
];

export default function WelcomePage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Badge variant="accent">Onboarding</Badge>
          <h1 className="mt-3 font-display text-3xl font-bold tracking-tight">Three things to set up</h1>
          <p className="mt-2 text-muted">Skippable — you can come back from the account menu.</p>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted">
          <span>Hotkey</span>
          <Keycap>Alt</Keycap>
          <Keycap>Shift</Keycap>
          <Keycap>R</Keycap>
        </div>
      </div>

      <ol className="grid gap-4 sm:grid-cols-3">
        {CARDS.map((card) => (
          <li key={card.step}>
            <Card className="h-full">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-muted">{card.step}</span>
                  {card.step === '01' ? <ExtensionStatusChip variant="welcome" /> : null}
                </div>
                <CardTitle className="text-base">{card.title}</CardTitle>
              </CardHeader>
              <CardContent className="flex h-full flex-col justify-between gap-4">
                <p className="text-sm leading-6 text-muted">{card.body}</p>
                <Button variant="secondary" size="sm" asChild>
                  <Link href={card.href}>{card.cta}</Link>
                </Button>
              </CardContent>
            </Card>
          </li>
        ))}
      </ol>

      <Button variant="ghost" asChild>
        <Link href="/app">Skip for now</Link>
      </Button>
    </div>
  );
}
