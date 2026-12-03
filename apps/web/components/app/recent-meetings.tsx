import type { MeetingRow as MeetingRowType } from '@vinxa/shared';
import { MeetingRow } from './meeting-row';

export function RecentMeetings({ meetings }: { meetings: MeetingRowType[] }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
      {meetings.map((meeting) => (
        <MeetingRow key={meeting.id} meeting={meeting} />
      ))}
    </ul>
  );
}
