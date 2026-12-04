'use client';

import { useCallback, useEffect, useState } from 'react';
import { formatDuration } from '@vinxa/shared';
import { createClient } from '@/lib/supabase/browser';

export interface StatTilesProps {
  meetings: number;
  totalMs: number;
  openActions: number;
}

const TILES = [
  { key: 'meetings', label: 'Meetings', hint: 'Across this workspace' },
  { key: 'hours', label: 'Recorded time', hint: 'All sessions' },
  { key: 'actions', label: 'Open actions', hint: 'From generated notes' },
] as const;

export function StatTiles({
  meetings: initialMeetings,
  totalMs: initialTotalMs,
  openActions: initialOpenActions,
}: StatTilesProps) {
  const [counts, setCounts] = useState({
    meetings: initialMeetings,
    totalMs: initialTotalMs,
    openActions: initialOpenActions,
  });

  useEffect(() => {
    setCounts({
      meetings: initialMeetings,
      totalMs: initialTotalMs,
      openActions: initialOpenActions,
    });
  }, [initialMeetings, initialTotalMs, initialOpenActions]);

  const reloadStats = useCallback(async () => {
    const supabase = createClient();
    const [meetingsRes, actionsRes] = await Promise.all([
      supabase.from('meetings').select('duration_ms').neq('status', 'deleting'),
      supabase.from('action_items').select('id', { count: 'exact', head: true }).eq('status', 'open'),
    ]);

    if (meetingsRes.data || actionsRes.count !== null) {
      setCounts((prev) => ({
        meetings: meetingsRes.data ? meetingsRes.data.length : prev.meetings,
        totalMs: meetingsRes.data
          ? meetingsRes.data.reduce((sum, row) => sum + (row.duration_ms ?? 0), 0)
          : prev.totalMs,
        openActions: actionsRes.count ?? prev.openActions,
      }));
    }
  }, []);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel('dashboard-stats-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'meetings' }, () => {
        void reloadStats();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'action_items' }, () => {
        void reloadStats();
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [reloadStats]);

  const values: Record<(typeof TILES)[number]['key'], string> = {
    meetings: String(counts.meetings),
    hours: formatDuration(counts.totalMs),
    actions: String(counts.openActions),
  };

  return (
    <dl className="grid gap-3 sm:grid-cols-3">
      {TILES.map((tile) => (
        <div key={tile.key} className="rounded-lg border border-line bg-surface p-5">
          <dt className="text-sm text-muted">{tile.label}</dt>
          <dd className="mt-1 font-display text-2xl font-bold tracking-tight">{values[tile.key]}</dd>
          <p className="mt-1 text-xs text-muted">{tile.hint}</p>
        </div>
      ))}
    </dl>
  );
}
