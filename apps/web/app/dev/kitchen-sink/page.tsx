import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  GlassCard,
  Keycap,
  Logo,
  RecPill,
  Skeleton,
  SpeakerChip,
  StatusChip,
} from '@vinxa/ui';
import { InteractiveDemos } from './interactive-demos';

export default function KitchenSinkPage() {
  if (process.env.NODE_ENV === 'production') notFound();

  return (
    <main id="main" className="mx-auto w-full max-w-5xl space-y-10 px-4 py-12 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Badge variant="warn">Dev only</Badge>
          <h1 className="mt-3 font-display text-3xl font-bold tracking-tight">Kitchen sink</h1>
          <p className="mt-2 text-muted">Every token-based component. Toggle the theme to check both.</p>
        </div>
        <Logo />
      </header>

      <Section title="Buttons & inputs">
        <div className="flex flex-wrap items-center gap-2">
          <ButtonSample />
        </div>
      </Section>

      <Section title="Cards">
        <div className="grid gap-4 sm:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Surface card</CardTitle>
              <CardDescription>Default container for app content.</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-muted">Body copy sits here.</CardContent>
          </Card>
          <GlassCard className="p-6">
            <CardTitle>Glass card</CardTitle>
            <CardDescription className="mt-2">Used on auth and hero surfaces.</CardDescription>
          </GlassCard>
        </div>
      </Section>

      <Section title="Status">
        <div className="flex flex-wrap items-center gap-2">
          <Badge>Neutral</Badge>
          <Badge variant="accent">Accent</Badge>
          <Badge variant="info">Info</Badge>
          <Badge variant="success">Success</Badge>
          <Badge variant="warn">Warning</Badge>
          <Badge variant="rec">Recording</Badge>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <StatusChip status="recording" />
          <StatusChip status="paused" />
          <StatusChip status="processing" />
          <StatusChip status="ready" />
          <StatusChip status="failed" />
          <StatusChip status="deleting" />
        </div>
      </Section>

      <Section title="Recording & speakers">
        <div className="flex flex-wrap items-center gap-3">
          <RecPill elapsedMs={754_000} />
          <RecPill elapsedMs={92_000} paused />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {Array.from({ length: 12 }, (_, index) => (
            <SpeakerChip key={index} name={`Speaker ${index + 1}`} colorIndex={index} />
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Keycap>Alt</Keycap>
          <Keycap>Shift</Keycap>
          <Keycap>R</Keycap>
        </div>
      </Section>

      <Section title="Skeletons, empty & error">
        <div className="space-y-2">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-4 w-72" />
          <Skeleton className="h-24 w-full rounded-lg" />
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <EmptyState title="Nothing here yet" description="Empty state with a short explanation." />
          <ErrorState title="Example error" message="An error state with a retry action." />
        </div>
      </Section>

      <Section title="Interactive">
        <InteractiveDemos />
      </Section>
    </main>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="font-display text-xl font-bold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

function ButtonSample() {
  return (
    <>
      <span className="inline-flex h-10 items-center rounded-pill bg-accent px-4 text-sm font-medium text-accent-ink">
        Primary
      </span>
      <span className="inline-flex h-10 items-center rounded-pill border border-line bg-surface2 px-4 text-sm font-medium text-fg">
        Secondary
      </span>
      <span className="inline-flex h-10 items-center rounded-pill px-4 text-sm font-medium text-fg">
        Ghost
      </span>
      <span className="inline-flex h-10 items-center rounded-pill border border-line px-4 text-sm font-medium text-fg">
        Outline
      </span>
    </>
  );
}
