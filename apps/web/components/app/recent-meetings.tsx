'use client';

import { useEffect, useState } from 'react';
import type { MeetingRow as MeetingRowType } from '@vinxa/shared';
import { createClient } from '@/lib/supabase/browser';
import { MeetingRow } from './meeting-row';

export function RecentMeetings({ meetings: initialMeetings }: { meetings: MeetingRowType[] }) {
  const [meetings, setMeetings] = useState<MeetingRowType[]>(initialMeetings);

  useEffect(() => {
    setMeetings(initialMeetings);
  }, [initialMeetings]);

  useEffect(() => {
    const supabase = createClient();
    const reload = async () => {
      const { data } = await supabase
        .from('meetings')
        .select('*')
        .order('started_at', { ascending: false })
        .limit(30);
      if (data) setMeetings(data);
    };

    const channel = supabase
      .channel('dashboard-meetings-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'meetings' }, () => {
        void reload();
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  return (
    <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
      {meetings.map((meeting) => (
        <MeetingRow key={meeting.id} meeting={meeting} />
      ))}
    </ul>
  );
}
