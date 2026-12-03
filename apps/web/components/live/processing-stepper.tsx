import Link from 'next/link';
import type { RecorderState } from '@vinxa/shared';
import { Badge, Button } from '@vinxa/ui';

export function ProcessingStepper({
  phase,
  meetingId,
}: {
  phase: RecorderState['phase'];
  meetingId: string;
}) {
  return (
    <div className="rounded-lg border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge variant={phase === 'stopped' ? 'success' : 'info'}>
          {phase === 'stopped' ? 'Audio finalised' : 'Finalising audio…'}
        </Badge>
        <span className="text-muted">→ Refining speakers → Writing notes → Done</span>
      </div>
      <p className="mt-2 text-sm text-muted">
        Notes arrive in the next build step. Your live transcript is already saved.
      </p>
      <Button variant="secondary" size="sm" className="mt-3" asChild>
        <Link href={`/app/meetings/${meetingId}`}>Open transcript</Link>
      </Button>
    </div>
  );
}
