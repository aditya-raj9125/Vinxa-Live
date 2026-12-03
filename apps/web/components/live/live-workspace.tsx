'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { formatTimestamp, type MeetingRow, type SegmentRow, type SpeakerRow } from '@vinxa/shared';
import { useRealtimeSegments } from '@/lib/hooks/useRealtimeSegments';
import { useRecordingTitle } from '@/lib/hooks/useRecordingTitle';
import { useRecorderStore } from '@/lib/stores/useRecorderStore';
import {
  isRecordingActive,
  pauseRecording,
  resumeRecording,
  stopRecording,
} from '@/lib/recording/recording-controller';
import { Button } from '@vinxa/ui';
import { renameSpeakerAction } from '@/lib/actions/speakers';
import { pingExtension, sendExternalMessage } from '@/lib/extension/bridge';
import { createClient } from '@/lib/supabase/browser';
import { LiveTopbar } from './live-topbar';
import { TranscriptStream } from './transcript-stream';
import { Scratchpad } from './scratchpad';
import { DebugDrawer } from './debug-drawer';
import { ProcessingStepper } from './processing-stepper';

export interface LiveWorkspaceProps {
  meeting: MeetingRow;
  initialSegments: SegmentRow[];
  initialSpeakers: SpeakerRow[];
}

export function LiveWorkspace({ meeting, initialSegments, initialSpeakers }: LiveWorkspaceProps) {
  useRecordingTitle();
  const router = useRouter();
  const segments = useRealtimeSegments(meeting.id, initialSegments);
  const [speakers, setSpeakers] = useState<SpeakerRow[]>(initialSpeakers);
  const [debug, setDebug] = useState(false);

  const phase = useRecorderStore((state) => state.phase);
  const elapsedMs = useRecorderStore((state) => state.elapsedMs);
  const levels = useRecorderStore((state) => state.levels);
  const partials = useRecorderStore((state) => state.partials);
  const stt = useRecorderStore((state) => state.stt);
  const unsynced = useRecorderStore((state) => state.unsynced);
  const metrics = useRecorderStore((state) => state.metrics);
  const error = useRecorderStore((state) => state.error);

  const active = isRecordingActive(meeting.id);

  useEffect(() => {
    setDebug(new URLSearchParams(window.location.search).get('debug') === '1');
  }, []);

  const speakerById = useMemo(
    () => new Map(speakers.map((speaker) => [speaker.id, speaker])),
    [speakers],
  );

  async function renameSpeaker(speakerId: string, name: string): Promise<void> {
    const previous = speakers;
    setSpeakers((current) =>
      current.map((speaker) =>
        speaker.id === speakerId ? { ...speaker, display_name: name } : speaker,
      ),
    );

    const result = await renameSpeakerAction({ id: speakerId, name, meetingId: meeting.id });
    if (!result.ok) {
      setSpeakers(previous);
      toast.error(result.message);
      return;
    }
    toast.success('Speaker renamed');
  }

  async function markMoment(): Promise<void> {
    const supabase = createClient();
    const { error: insertError } = await supabase.from('bookmarks').insert({
      meeting_id: meeting.id,
      at_ms: elapsedMs,
      note: 'Marked moment',
    });
    if (insertError !== null) {
      toast.error('Could not save the bookmark.');
      return;
    }
    toast.success(`Marked at ${formatTimestamp(elapsedMs)}`);
  }

  async function handleStop(): Promise<void> {
    try {
      await stopRecording();
      toast.success('Recording stopped — your transcript is saved.');
      router.refresh();
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Stop failed');
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">{meeting.title}</h1>
        <p className="text-sm text-muted">
          {formatTimestamp(elapsedMs)} · {meeting.language} ·{' '}
          {meeting.room_mode ? 'multiple people on mic' : 'mic + tab'}
        </p>
      </div>

      <LiveTopbar
        phase={phase}
        elapsedMs={elapsedMs}
        levels={levels}
        stt={stt}
        active={active}
        onPause={pauseRecording}
        onResume={resumeRecording}
        onStop={() => void handleStop()}
        onMark={() => void markMoment()}
      />

      {phase === 'stopping' || phase === 'stopped' ? (
        <ProcessingStepper phase={phase} meetingId={meeting.id} />
      ) : null}

      {!active && meeting.capture_surface === 'extension' && meeting.status === 'recording' ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-accent bg-surface2 px-3 py-2 text-sm">
          <span className="font-medium text-fg">
            Recording in extension — transcript updates live below.
          </span>
          <Button
            size="sm"
            variant="destructive"
            onClick={() => {
              void pingExtension().then(async (ext) => {
                if (!ext) {
                  toast.error('Extension not detected in this browser.');
                  return;
                }
                const res = await sendExternalMessage(ext.extensionId, { t: 'STOP' });
                if (!res.ok) {
                  toast.error(res.error?.message ?? 'Could not stop extension recording.');
                  return;
                }
                toast.success('Stop requested in extension.');
              });
            }}
          >
            Stop extension recording
          </Button>
        </div>
      ) : !active ? (
        <p className="rounded border border-line bg-surface2 px-3 py-2 text-sm text-muted">
          This recording session is not active in this tab. The transcript below still updates live;
          reloading the tab ends the capture.
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="rounded border border-rec bg-surface2 px-3 py-2 text-sm text-rec">
          {error}
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <TranscriptStream
          segments={segments}
          speakers={speakers}
          partials={partials}
          onRenameSpeaker={(speakerId, name) => {
            void renameSpeaker(speakerId, name);
            const speaker = speakerById.get(speakerId);
            if (speaker) toast.success('Renaming…');
          }}
        />
        <aside className="space-y-4">
          <Scratchpad meetingId={meeting.id} />
        </aside>
      </div>

      {debug ? (
        <DebugDrawer metrics={metrics} stt={stt} unsynced={unsynced} error={error} />
      ) : null}
    </div>
  );
}
