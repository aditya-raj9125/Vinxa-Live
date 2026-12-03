import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge, Button } from '@vinxa/ui';

export const metadata: Metadata = { title: 'Start recording' };

export default function RecordPage() {
  return (
    <div className="mx-auto max-w-xl space-y-4 py-16 text-center">
      <Badge variant="warn">Next build step</Badge>
      <h1 className="font-display text-3xl font-bold tracking-tight">
        Recording is coming together
      </h1>
      <p className="text-muted">
        The consent flow, live transcript and stop-to-notes pipeline land in Phase 2. This build
        captures no audio, so there is nothing to consent to yet.
      </p>
      <div className="pt-2">
        <Button variant="secondary" asChild>
          <Link href="/app">Back to dashboard</Link>
        </Button>
      </div>
    </div>
  );
}
