'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  formatDuration,
  formatTimestamp,
  type ActionItemRow,
  type BookmarkRow,
  type DecisionRow,
  type JobRow,
  type MeetingRow,
  type NotesDocRow,
  type SegmentRow,
  type SpeakerRow,
  type SummaryRow,
} from '@vinxa/shared';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, StatusChip } from '@vinxa/ui';
import { renameMeetingAction } from '@/lib/actions/meetings';
import { useProcessingPipeline } from '@/lib/hooks/useProcessingPipeline';
import { createClient } from '@/lib/supabase/browser';
import { NotesEditor } from './notes-editor';
import { TranscriptTab } from './transcript-tab';

interface MeetingWorkspaceProps {
  meeting: MeetingRow;
  segments: SegmentRow[];
  speakers: SpeakerRow[];
  summary: SummaryRow | null;
  decisions: DecisionRow[];
  actionItems: ActionItemRow[];
  notesDoc: NotesDocRow | null;
  initialJobs: JobRow[];
  bookmarks: BookmarkRow[];
}

export function MeetingWorkspace({
  meeting: initialMeeting,
  segments: initialSegments,
  speakers: initialSpeakers,
  summary: initialSummary,
  decisions: initialDecisions,
  actionItems: initialActions,
  notesDoc: initialNotesDoc,
  initialJobs,
  bookmarks,
}: MeetingWorkspaceProps) {
  const router = useRouter();
  const [meeting, setMeeting] = useState(initialMeeting);
  const [segments, setSegments] = useState<SegmentRow[]>(initialSegments);
  const [speakers, setSpeakers] = useState<SpeakerRow[]>(initialSpeakers);
  const [summary, setSummary] = useState<SummaryRow | null>(initialSummary);
  const [decisions, setDecisions] = useState<DecisionRow[]>(initialDecisions);
  const [notesDoc, setNotesDoc] = useState<NotesDocRow | null>(initialNotesDoc);
  const [titleDraft, setTitleDraft] = useState(initialMeeting.title);
  const [editingTitle, setEditingTitle] = useState(false);
  const [tab, setTab] = useState<'notes' | 'transcript' | 'ask'>('notes');
  const [highlightMs, setHighlightMs] = useState<number | null>(null);
  const [actionItems, setActionItems] = useState<ActionItemRow[]>(initialActions);
  const [shareUrl, setShareUrl] = useState<string | null>(
    initialMeeting.share_enabled && initialMeeting.share_token
      ? `/s/${initialMeeting.share_token}`
      : null,
  );
  const [sharing, setSharing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [askQuestion, setAskQuestion] = useState('');
  const [askAnswer, setAskAnswer] = useState<{ answer: string; citations: Array<{ ref: string }> } | null>(null);
  const [asking, setAsking] = useState(false);

  const refreshMeetingData = useCallback(async () => {
    const supabase = createClient();
    const [meetingRes, summaryRes, decisionsRes, actionsRes, notesRes, speakersRes, segsRes] =
      await Promise.all([
        supabase.from('meetings').select('*').eq('id', initialMeeting.id).maybeSingle(),
        supabase.from('summaries').select('*').eq('meeting_id', initialMeeting.id).maybeSingle(),
        supabase
          .from('decisions')
          .select('*')
          .eq('meeting_id', initialMeeting.id)
          .order('created_at', { ascending: true }),
        supabase
          .from('action_items')
          .select('*')
          .eq('meeting_id', initialMeeting.id)
          .order('created_at', { ascending: true }),
        supabase.from('notes_docs').select('*').eq('meeting_id', initialMeeting.id).maybeSingle(),
        supabase.from('speakers').select('*').eq('meeting_id', initialMeeting.id),
        supabase
          .from('transcript_segments')
          .select('*')
          .eq('meeting_id', initialMeeting.id)
          .order('start_ms', { ascending: true }),
      ]);

    if (meetingRes.data) {
      const nextMeeting = meetingRes.data;
      setMeeting(nextMeeting);
      setTitleDraft((cur) => (editingTitle ? cur : nextMeeting.title));
    }
    if (summaryRes.data !== undefined) setSummary(summaryRes.data);
    if (decisionsRes.data) setDecisions(decisionsRes.data);
    if (actionsRes.data) setActionItems(actionsRes.data);
    if (notesRes.data !== undefined) setNotesDoc(notesRes.data);
    if (speakersRes.data) setSpeakers(speakersRes.data);
    if (segsRes.data) {
      const refined = segsRes.data.filter((s) => s.pass === 'refined');
      const live = segsRes.data.filter((s) => s.pass === 'live');
      setSegments(refined.length > 0 ? refined : live);
    }
  }, [editingTitle, initialMeeting.id]);

  const { jobs, running, retryJob } = useProcessingPipeline(
    meeting.id,
    meeting.status,
    refreshMeetingData,
  );
  const displayJobs = jobs.length > 0 ? jobs : initialJobs;

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`meeting-realtime-${initialMeeting.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'meetings', filter: `id=eq.${initialMeeting.id}` },
        () => void refreshMeetingData(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'summaries', filter: `meeting_id=eq.${initialMeeting.id}` },
        () => void refreshMeetingData(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'decisions', filter: `meeting_id=eq.${initialMeeting.id}` },
        () => void refreshMeetingData(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'action_items', filter: `meeting_id=eq.${initialMeeting.id}` },
        () => void refreshMeetingData(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'transcript_segments', filter: `meeting_id=eq.${initialMeeting.id}` },
        () => void refreshMeetingData(),
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [initialMeeting.id, refreshMeetingData]);

  const segmentStartById = useMemo(
    () => new Map(segments.map((s) => [s.id, s.start_ms])),
    [segments],
  );

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('t');
    if (t !== null) {
      const parsed = Number(t);
      if (Number.isFinite(parsed) && parsed >= 0) {
        setTab('transcript');
        setHighlightMs(parsed);
      }
    }
  }, []);

  function jumpToMs(ms: number) {
    setTab('transcript');
    setHighlightMs(ms);
  }

  function firstSegmentMs(ids: string[]): number | null {
    for (const id of ids) {
      const ms = segmentStartById.get(id);
      if (ms !== undefined) return ms;
    }
    return null;
  }

  async function saveTitle() {
    setEditingTitle(false);
    const trimmed = titleDraft.trim();
    if (!trimmed || trimmed === meeting.title) {
      setTitleDraft(meeting.title);
      return;
    }
    const prev = meeting.title;
    setMeeting((m) => ({ ...m, title: trimmed, title_source: 'user' }));
    const res = await renameMeetingAction({ id: meeting.id, title: trimmed });
    if (!res.ok) {
      setMeeting((m) => ({ ...m, title: prev }));
      setTitleDraft(prev);
      toast.error(res.message);
    } else {
      toast.success('Title updated');
    }
  }

  async function toggleActionItem(item: ActionItemRow) {
    const nextStatus = item.status === 'done' ? 'open' : 'done';
    setActionItems((cur) =>
      cur.map((a) => (a.id === item.id ? { ...a, status: nextStatus } : a)),
    );
    const supabase = createClient();
    const { error } = await supabase
      .from('action_items')
      .update({ status: nextStatus })
      .eq('id', item.id);
    if (error) {
      setActionItems((cur) =>
        cur.map((a) => (a.id === item.id ? { ...a, status: item.status } : a)),
      );
      toast.error('Could not update action item.');
    }
  }

  async function toggleShare() {
    setSharing(true);
    try {
      const res = await fetch(`/api/meetings/${meeting.id}/share`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ enabled: !shareUrl }),
      });
      if (!res.ok) {
        toast.error('Could not update share link.');
        return;
      }
      const data = (await res.json()) as { url?: string | null };
      setShareUrl(data.url ?? null);
      if (data.url) {
        const full = `${window.location.origin}${data.url}`;
        await navigator.clipboard.writeText(full).catch(() => {});
        toast.success('Share link copied');
      } else {
        toast.success('Share link revoked');
      }
    } finally {
      setSharing(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm('Permanently delete this meeting, its audio files, and all notes?')) {
      return;
    }
    setDeleting(true);
    try {
      const res = await fetch(`/api/meetings/${meeting.id}`, { method: 'DELETE' });
      const data = (await res.json()) as {
        receipt?: { rows_deleted?: { transcript_segments?: number }; storage_objects_deleted?: number };
        error?: { message?: string };
      };
      if (!res.ok) {
        toast.error(data.error?.message ?? 'Delete failed');
        return;
      }
      const segs = data.receipt?.rows_deleted?.transcript_segments ?? 0;
      const files = data.receipt?.storage_objects_deleted ?? 0;
      toast.success(`Deleted: ${segs} segments, ${files} audio files`);
      router.push('/app');
      router.refresh();
    } finally {
      setDeleting(false);
    }
  }

  function copyAzureDevOps() {
    const patches = actionItems.map((a) => [
      { op: 'add', path: '/fields/System.Title', value: a.task },
      {
        op: 'add',
        path: '/fields/System.Description',
        value: [
          a.owner_name ? `Owner: ${a.owner_name}` : null,
          a.due_text ? `Due: ${a.due_text}` : null,
          `Meeting: ${meeting.title}`,
        ]
          .filter(Boolean)
          .join(' · '),
      },
    ]);
    void navigator.clipboard.writeText(JSON.stringify(patches, null, 2));
    toast.success('Copied Azure DevOps JSON Patch work items');
  }

  async function submitAsk(e: React.FormEvent) {
    e.preventDefault();
    const q = askQuestion.trim();
    if (!q) return;
    setAsking(true);
    try {
      const res = await fetch(`/api/meetings/${meeting.id}/ask`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ question: q }),
      });
      if (!res.ok) {
        toast.error('Could not answer question.');
        return;
      }
      setAskAnswer((await res.json()) as { answer: string; citations: Array<{ ref: string }> });
    } finally {
      setAsking(false);
    }
  }

  const keyPoints = Array.isArray(summary?.key_points)
    ? (summary.key_points as Array<{ text?: string; segment_ids?: string[] }>)
    : [];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <StatusChip status={meeting.status} />
          <Badge>{meeting.language}</Badge>
          <Badge>{formatDuration(meeting.duration_ms ?? 0)}</Badge>
          <Badge>{meeting.platform.replace('_', ' ')}</Badge>
        </div>

        {editingTitle ? (
          <Input
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={() => void saveTitle()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void saveTitle();
              if (e.key === 'Escape') {
                setTitleDraft(meeting.title);
                setEditingTitle(false);
              }
            }}
            className="font-display text-2xl font-bold"
          />
        ) : (
          <h1
            onClick={() => setEditingTitle(true)}
            title="Click to rename"
            className="cursor-pointer font-display text-3xl font-bold tracking-tight hover:text-accent"
          >
            {meeting.title}
          </h1>
        )}

        <p className="text-sm text-muted">
          {new Intl.DateTimeFormat('en-IN', {
            dateStyle: 'medium',
            timeStyle: 'short',
            timeZone: 'Asia/Kolkata',
          }).format(new Date(meeting.started_at))}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" asChild>
            <Link href={`/api/meetings/${meeting.id}/export?format=md`}>Export MD</Link>
          </Button>
          <Button variant="secondary" size="sm" asChild>
            <Link href={`/api/meetings/${meeting.id}/export?format=pdf`}>Export PDF</Link>
          </Button>
          <Button variant="secondary" size="sm" loading={sharing} onClick={() => void toggleShare()}>
            {shareUrl ? 'Revoke share' : 'Share'}
          </Button>
          {shareUrl ? (
            <Link href={shareUrl} className="text-xs text-accent underline">
              Open shared view
            </Link>
          ) : null}
          <Button variant="ghost" size="sm" asChild>
            <Link href={`/app/meetings/${meeting.id}/live`}>Live view</Link>
          </Button>
          <Button
            variant="destructive"
            size="sm"
            loading={deleting}
            onClick={() => void handleDelete()}
          >
            Delete
          </Button>
        </div>
      </header>

      {displayJobs.some((j) => j.status === 'running' || j.status === 'failed') ? (
        <div className="space-y-2">
          {displayJobs
            .filter((j) => j.status === 'running' || j.status === 'failed')
            .map((j) => (
              <div
                key={j.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-line bg-surface2 px-3 py-2 text-xs"
              >
                <span>
                  <strong className="uppercase">{j.kind}</strong>: {j.status}
                  {j.last_error ? ` — ${j.last_error}` : ''}
                </span>
                {j.status === 'failed' ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={running}
                    onClick={() => void retryJob(j.kind).then(() => router.refresh())}
                  >
                    Retry {j.kind}
                  </Button>
                ) : null}
              </div>
            ))}
        </div>
      ) : null}

      <div className="flex gap-2 border-b border-line pb-2" role="tablist">
        {(['notes', 'transcript', 'ask'] as const).map((t) => (
          <Button
            key={t}
            size="sm"
            variant={tab === t ? 'primary' : 'ghost'}
            onClick={() => setTab(t)}
          >
            {t === 'notes' ? 'Notes' : t === 'transcript' ? `Transcript (${segments.length})` : 'Ask'}
          </Button>
        ))}
      </div>

      {tab === 'notes' ? (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Overview</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm leading-6">
              <p className="text-fg">
                {summary?.overview || 'No summary yet. Click Regenerate below once transcript segments exist.'}
              </p>
              {keyPoints.length > 0 ? (
                <ul className="list-disc space-y-1.5 pl-5 text-muted">
                  {keyPoints.map((kp, idx) => {
                    const ms = firstSegmentMs(kp.segment_ids ?? []);
                    return (
                      <li key={idx}>
                        <span className="text-fg">{kp.text}</span>
                        {ms !== null ? (
                          <button
                            type="button"
                            onClick={() => jumpToMs(ms)}
                            className="ml-2 font-mono text-xs text-accent hover:underline"
                          >
                            [{formatTimestamp(ms)}]
                          </button>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </CardContent>
          </Card>

          <section className="space-y-3">
            <h2 className="font-display text-lg font-bold">Decisions</h2>
            {decisions.length === 0 ? (
              <p className="text-sm text-muted">No decisions recorded.</p>
            ) : (
              <div className="space-y-2">
                {decisions.map((d) => {
                  const ms = firstSegmentMs(d.segment_ids);
                  return (
                    <div
                      key={d.id}
                      className="rounded-lg border border-line border-l-4 border-l-accent bg-surface p-3 text-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-medium text-fg">{d.text}</p>
                        {ms !== null ? (
                          <button
                            type="button"
                            onClick={() => jumpToMs(ms)}
                            className="shrink-0 font-mono text-xs text-accent hover:underline"
                          >
                            {formatTimestamp(ms)}
                          </button>
                        ) : null}
                      </div>
                      {d.rationale ? <p className="mt-1 text-xs text-muted">{d.rationale}</p> : null}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold">Action items</h2>
              {actionItems.length > 0 ? (
                <Button size="sm" variant="secondary" onClick={copyAzureDevOps}>
                  Copy as Azure DevOps work items
                </Button>
              ) : null}
            </div>
            {actionItems.length === 0 ? (
              <p className="text-sm text-muted">No action items recorded.</p>
            ) : (
              <ul className="space-y-2">
                {actionItems.map((a) => {
                  const ms = firstSegmentMs(a.segment_ids);
                  return (
                    <li
                      key={a.id}
                      className="flex items-start justify-between gap-3 rounded-lg border border-line bg-surface p-3 text-sm"
                    >
                      <label className="flex cursor-pointer items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={a.status === 'done'}
                          onChange={() => void toggleActionItem(a)}
                          className="mt-1"
                        />
                        <span className={a.status === 'done' ? 'line-through text-muted' : 'text-fg'}>
                          {a.task}
                          <span className="ml-2 inline-flex flex-wrap gap-1.5">
                            {a.owner_name ? <Badge>{a.owner_name}</Badge> : null}
                            {a.due_text ? <Badge variant="warn">{a.due_text}</Badge> : null}
                          </span>
                        </span>
                      </label>
                      {ms !== null ? (
                        <button
                          type="button"
                          onClick={() => jumpToMs(ms)}
                          className="shrink-0 font-mono text-xs text-accent hover:underline"
                        >
                          {formatTimestamp(ms)}
                        </button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {bookmarks.length > 0 ? (
            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold">Bookmarks</h2>
              <div className="flex flex-wrap gap-2">
                {bookmarks.map((b) => (
                  <Button
                    key={b.id}
                    size="sm"
                    variant="secondary"
                    onClick={() => jumpToMs(b.at_ms)}
                  >
                    {formatTimestamp(b.at_ms)} {b.note ? `· ${b.note}` : ''}
                  </Button>
                ))}
              </div>
            </section>
          ) : null}

          <NotesEditor
            meetingId={meeting.id}
            initialContent={notesDoc?.content ?? null}
            regenerating={running}
            onRegenerate={async () => {
              await retryJob('summarize');
              router.refresh();
            }}
          />
        </div>
      ) : tab === 'transcript' ? (
        <TranscriptTab
          meetingId={meeting.id}
          initialSegments={segments}
          initialSpeakers={speakers}
          highlightMs={highlightMs}
          onJumpToMs={jumpToMs}
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Ask this meeting</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={(e) => void submitAsk(e)} className="flex gap-2">
              <Input
                value={askQuestion}
                onChange={(e) => setAskQuestion(e.target.value)}
                placeholder="Ask a question grounded in this transcript…"
                aria-label="Ask this meeting"
              />
              <Button type="submit" loading={asking}>
                Ask
              </Button>
            </form>
            {askAnswer ? (
              <div className="rounded border border-line bg-surface2 p-3 text-sm">
                <p className="text-fg">{askAnswer.answer}</p>
              </div>
            ) : null}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
