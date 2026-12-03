import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ErrorState } from '@vinxa/ui';
import { getMeeting } from '@/lib/repos/meetings';
import { getMeetingNotesBundle } from '@/lib/repos/notes';
import { listSegments } from '@/lib/repos/segments';
import { listSpeakers } from '@/lib/repos/speakers';
import { MeetingWorkspace } from '@/components/meeting/meeting-workspace';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Meeting' };

export default async function MeetingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const meeting = await getMeeting(id);

  if (!meeting.ok) {
    return <ErrorState title="Could not load the meeting" message={meeting.error.userMessage} />;
  }
  if (meeting.value === null) notFound();

  const [segments, speakers, bundle] = await Promise.all([
    listSegments(id),
    listSpeakers(id),
    getMeetingNotesBundle(id),
  ]);

  const notes = bundle.ok
    ? bundle.value
    : { summary: null, decisions: [], actionItems: [], notesDoc: null, jobs: [], bookmarks: [] };

  return (
    <MeetingWorkspace
      meeting={meeting.value}
      segments={segments.ok ? segments.value : []}
      speakers={speakers.ok ? speakers.value : []}
      summary={notes.summary}
      decisions={notes.decisions}
      actionItems={notes.actionItems}
      notesDoc={notes.notesDoc}
      initialJobs={notes.jobs}
      bookmarks={notes.bookmarks}
    />
  );
}
