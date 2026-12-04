import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { formatDuration, formatTimestamp } from '@vinxa/shared';
import { Badge, Card, CardContent, CardHeader, CardTitle, Logo } from '@vinxa/ui';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Shared meeting notes',
  robots: { index: false, follow: false },
};

interface SharedMeetingPayload {
  meeting: {
    id: string;
    title: string;
    started_at: string;
    duration_ms: number | null;
    platform: string;
  };
  summary: { overview?: string; key_points?: Array<{ text?: string }> } | null;
  decisions?: Array<{ id: string; text: string; rationale: string | null }> | null;
  action_items?: Array<{
    id: string;
    task: string;
    owner_name: string | null;
    due_text: string | null;
    status: string;
  }> | null;
  speakers?: Array<{
    id: string;
    display_name: string;
    color_index?: number;
  }> | null;
  transcript?: Array<{
    id: string;
    speaker_id?: string | null;
    start_ms: number;
    end_ms?: number;
    text: string;
  }> | null;
}

export default async function SharedMeetingPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('get_shared_meeting', { p_token: token });

  if (error || !data) {
    notFound();
  }

  const payload = data as unknown as SharedMeetingPayload;
  if (!payload?.meeting) {
    notFound();
  }

  const meeting = payload.meeting;
  const summary = payload.summary ?? null;
  const decisions = Array.isArray(payload.decisions) ? payload.decisions : [];
  const actionItems = Array.isArray(payload.action_items) ? payload.action_items : [];
  const speakers = Array.isArray(payload.speakers) ? payload.speakers : [];
  const transcript = Array.isArray(payload.transcript) ? payload.transcript : [];
  const speakerNames = new Map(speakers.map((s) => [s.id, s.display_name]));
  const keyPoints = Array.isArray(summary?.key_points)
    ? summary.key_points.map((k) => k?.text ?? '').filter(Boolean)
    : [];

  return (
    <div className="mx-auto min-h-screen max-w-3xl space-y-6 px-4 py-10 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <Link href="/">
          <Logo />
        </Link>
        <Badge>Recorded with Vinxa Live</Badge>
      </header>

      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <Badge>{formatDuration(meeting.duration_ms ?? 0)}</Badge>
          <Badge>{meeting.platform.replace('_', ' ')}</Badge>
        </div>
        <h1 className="font-display text-3xl font-bold tracking-tight">{meeting.title}</h1>
        <p className="text-sm text-muted">
          {new Intl.DateTimeFormat('en-IN', {
            dateStyle: 'medium',
            timeStyle: 'short',
            timeZone: 'Asia/Kolkata',
          }).format(new Date(meeting.started_at))}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Overview</CardTitle>
        </CardHeader>
        <CardContent className="text-sm leading-6 text-fg">
          {summary?.overview || 'No summary available.'}
        </CardContent>
      </Card>

      {keyPoints.length > 0 ? (
        <section className="space-y-2">
          <h2 className="font-display text-lg font-bold">Key points</h2>
          <ul className="space-y-1.5 rounded-lg border border-line bg-surface p-4 text-sm text-fg">
            {keyPoints.map((kp, idx) => (
              <li key={idx} className="flex gap-2">
                <span className="text-muted">•</span>
                <span>{kp}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {decisions.length > 0 ? (
        <section className="space-y-2">
          <h2 className="font-display text-lg font-bold">Decisions</h2>
          {decisions.map((d) => (
            <div
              key={d.id}
              className="rounded-lg border border-line border-l-4 border-l-accent bg-surface p-3 text-sm"
            >
              <p className="font-medium text-fg">{d.text}</p>
              {d.rationale ? <p className="mt-1 text-xs text-muted">{d.rationale}</p> : null}
            </div>
          ))}
        </section>
      ) : null}

      {actionItems.length > 0 ? (
        <section className="space-y-2">
          <h2 className="font-display text-lg font-bold">Action items</h2>
          <ul className="space-y-2">
            {actionItems.map((a) => (
              <li
                key={a.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface p-3 text-sm"
              >
                <span className={a.status === 'done' ? 'line-through text-muted' : 'text-fg'}>
                  {a.task}
                </span>
                <span className="flex gap-1.5">
                  {a.owner_name ? <Badge>{a.owner_name}</Badge> : null}
                  {a.due_text ? <Badge variant="warn">{a.due_text}</Badge> : null}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {transcript.length > 0 ? (
        <section className="space-y-2">
          <h2 className="font-display text-lg font-bold">Transcript</h2>
          <ol className="divide-y divide-line rounded-lg border border-line bg-surface px-4">
            {transcript.map((seg) => {
              const speakerName =
                (seg.speaker_id ? speakerNames.get(seg.speaker_id) : undefined) ?? 'Speaker';
              return (
                <li key={seg.id} className="flex gap-3 py-2.5 text-sm">
                  <span className="w-14 shrink-0 font-mono text-xs text-muted">
                    {formatTimestamp(seg.start_ms)}
                  </span>
                  <div>
                    <span className="font-medium text-fg">{speakerName}: </span>
                    <span className="text-muted">{seg.text}</span>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ) : null}
    </div>
  );
}
