import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { formatDuration } from '@vinxa/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ErrorState,
  StatusChip,
} from '@vinxa/ui';
import { getMeeting } from '@/lib/repos/meetings';
import { listSegments } from '@/lib/repos/segments';
import { listSpeakers } from '@/lib/repos/speakers';
import { TranscriptView } from '@/components/meeting/transcript-view';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Meeting' };

export default async function MeetingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const meeting = await getMeeting(id);

  if (!meeting.ok) {
    return <ErrorState title="Could not load the meeting" message={meeting.error.userMessage} />;
  }
  if (meeting.value === null) notFound();

  const [segments, speakers] = await Promise.all([listSegments(id), listSpeakers(id)]);
  const value = meeting.value;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <StatusChip status={value.status} />
          <Badge>{value.language}</Badge>
          <Badge>{formatDuration(value.duration_ms ?? 0)}</Badge>
        </div>
        <h1 className="font-display text-3xl font-bold tracking-tight">{value.title}</h1>
        <p className="text-sm text-muted">
          {new Intl.DateTimeFormat('en-IN', {
            dateStyle: 'medium',
            timeStyle: 'short',
            timeZone: 'Asia/Kolkata',
          }).format(new Date(value.started_at))}
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button variant="secondary" size="sm" asChild>
            <Link href={`/app/meetings/${value.id}/live`}>Open live view</Link>
          </Button>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/app">Back to dashboard</Link>
          </Button>
        </div>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Notes</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-sm text-muted">
          <p>Summary, decisions and action items arrive in the next build step.</p>
          <p>Speaker labels and timestamps below come from the live transcript.</p>
        </CardContent>
      </Card>

      <section aria-labelledby="transcript-heading" className="space-y-3">
        <h2 id="transcript-heading" className="font-display text-xl font-bold">
          Transcript
        </h2>
        <TranscriptView
          segments={segments.ok ? segments.value : []}
          speakers={speakers.ok ? speakers.value : []}
        />
      </section>
    </div>
  );
}
