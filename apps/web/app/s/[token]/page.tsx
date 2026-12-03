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
  decisions: Array<{ id: string; text: string; rationale: string | null }>;
  action_items: Array<{
    id: string;
    task: string;
    owner_name: string | null;
    due_text: string | null;
    status: string;
  }>;
  segments: Array<{
    id: string;
    start_ms: number;
    text: string;
    speaker_name?: string;
  }>;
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
  const { meeting, summary, decisions, action_items: actionItems, segments } = payload;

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

      {segments.length > 0 ? (
        <section className="space-y-2">
          <h2 className="font-display text-lg font-bold">Transcript</h2>
          <ol className="divide-y divide-line rounded-lg border border-line bg-surface px-4">
            {segments.map((seg) => (
              <li key={seg.id} className="flex gap-3 py-2.5 text-sm">
                <span className="w-14 shrink-0 font-mono text-xs text-muted">
                  {formatTimestamp(seg.start_ms)}
                </span>
                <div>
                  <span className="font-medium text-fg">{seg.speaker_name ?? 'Speaker'}: </span>
                  <span className="text-muted">{seg.text}</span>
                </div>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </div>
  );
}
