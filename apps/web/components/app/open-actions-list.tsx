'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Badge, EmptyState } from '@vinxa/ui';
import { createClient } from '@/lib/supabase/browser';

export interface DashboardActionItem {
  id: string;
  meeting_id: string;
  task: string;
  owner_name: string | null;
  due_text: string | null;
  priority: string | null;
  status: string;
  meeting_title: string;
}

export function OpenActionsList({
  initialItems,
}: {
  initialItems: DashboardActionItem[];
}) {
  const [items, setItems] = useState<DashboardActionItem[]>(initialItems);

  useEffect(() => {
    setItems(initialItems);
  }, [initialItems]);

  const reload = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from('action_items')
      .select('id, meeting_id, task, owner_name, due_text, priority, status, meetings(title)')
      .eq('status', 'open')
      .order('created_at', { ascending: false })
      .limit(30);

    if (data) {
      setItems(
        data.map((row) => {
          const meetingObj = row.meetings as unknown as { title?: string } | null;
          return {
            id: row.id,
            meeting_id: row.meeting_id,
            task: row.task,
            owner_name: row.owner_name,
            due_text: row.due_text,
            priority: row.priority,
            status: row.status,
            meeting_title: meetingObj?.title ?? 'Untitled meeting',
          };
        }),
      );
    }
  }, []);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel('dashboard-open-actions-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'action_items' }, () => {
        void reload();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'meetings' }, () => {
        void reload();
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [reload]);

  async function markDone(item: DashboardActionItem) {
    setItems((cur) => cur.filter((a) => a.id !== item.id));
    const supabase = createClient();
    const { error } = await supabase
      .from('action_items')
      .update({ status: 'done' })
      .eq('id', item.id);
    if (error) {
      setItems((cur) => [item, ...cur]);
      toast.error('Could not update action item.');
    } else {
      toast.success('Marked done');
    }
  }

  if (items.length === 0) {
    return (
      <EmptyState
        title="No open actions yet"
        description="Action items appear here once your first meeting notes are generated. Owners and due dates are only filled when someone actually says them."
      />
    );
  }

  return (
    <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
      {items.map((item) => (
        <li key={item.id} className="flex items-start justify-between gap-3 px-4 py-3 text-sm">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={item.status === 'done'}
              onChange={() => void markDone(item)}
              className="mt-1 h-4 w-4 rounded border-line accent-accent"
            />
            <div>
              <p className="font-medium text-fg">{item.task}</p>
              <Link
                href={`/app/meetings/${item.meeting_id}`}
                className="mt-0.5 inline-block text-xs text-muted hover:text-fg hover:underline"
              >
                {item.meeting_title}
              </Link>
            </div>
          </label>
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            {item.owner_name ? <Badge>{item.owner_name}</Badge> : null}
            {item.due_text ? <Badge variant="warn">{item.due_text}</Badge> : null}
            {item.priority === 'high' ? <Badge variant="rec">high</Badge> : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
