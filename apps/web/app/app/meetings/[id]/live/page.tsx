import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ErrorState } from '@vinxa/ui';
import { getMeeting } from '@/lib/repos/meetings';
import { listSegments } from '@/lib/repos/segments';
import { listSpeakers } from '@/lib/repos/speakers';
import { LiveWorkspace } from '@/components/live/live-workspace';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Live transcript' };

export default async function LiveMeetingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const meeting = await getMeeting(id);

  if (!meeting.ok) {
    return <ErrorState title="Could not load the meeting" message={meeting.error.userMessage} />;
  }
  if (meeting.value === null) notFound();

  const [segments, speakers] = await Promise.all([listSegments(id), listSpeakers(id)]);

  return (
    <LiveWorkspace
      meeting={meeting.value}
      initialSegments={segments.ok ? segments.value : []}
      initialSpeakers={speakers.ok ? speakers.value : []}
    />
  );
}
