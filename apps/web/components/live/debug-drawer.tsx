'use client';

import type { SttStatus } from '@vinxa/shared';
import { Card, CardContent, CardHeader, CardTitle } from '@vinxa/ui';
import type { RecorderMetrics } from '@/lib/stores/useRecorderStore';

export interface DebugDrawerProps {
  metrics: RecorderMetrics;
  stt: Record<'mic' | 'tab', SttStatus>;
  unsynced: number;
  error: string | null;
}

export function DebugDrawer({ metrics, stt, unsynced, error }: DebugDrawerProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Debug</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="grid gap-2 text-xs sm:grid-cols-2">
          <Row label="Latency last" value={metrics.latencyMs === null ? '—' : `${metrics.latencyMs} ms`} />
          <Row label="p50" value={metrics.p50 === null ? '—' : `${Math.round(metrics.p50)} ms`} />
          <Row label="p95" value={metrics.p95 === null ? '—' : `${Math.round(metrics.p95)} ms`} />
          <Row label="Mic socket" value={stt.mic.state} />
          <Row label="Tab socket" value={stt.tab.state} />
          <Row label="Unsynced segments" value={String(unsynced)} />
          <Row label="Last error" value={error ?? 'none'} />
        </dl>
      </CardContent>
    </Card>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded border border-line bg-surface2 px-2 py-1.5">
      <dt className="text-muted">{label}</dt>
      <dd className="font-mono text-fg">{value}</dd>
    </div>
  );
}
