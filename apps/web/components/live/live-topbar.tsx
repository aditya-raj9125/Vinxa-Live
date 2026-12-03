'use client';

import type { RecorderState, Source, SttStatus } from '@vinxa/shared';
import { Badge, Button, RecPill } from '@vinxa/ui';
import { LevelMeters } from './level-meters';

export interface LiveTopbarProps {
  phase: RecorderState['phase'];
  elapsedMs: number;
  levels: Record<Source, number>;
  stt: Record<Source, SttStatus>;
  active: boolean;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onMark: () => void;
}

const STT_LABEL: Record<SttStatus['state'], string> = {
  idle: 'idle',
  connecting: 'connecting…',
  open: 'live',
  reconnecting: 'reconnecting…',
  closed: 'closed',
  error: 'error',
};

export function LiveTopbar({
  phase,
  elapsedMs,
  levels,
  stt,
  active,
  onPause,
  onResume,
  onStop,
  onMark,
}: LiveTopbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-surface p-3">
      <RecPill elapsedMs={elapsedMs} paused={phase === 'paused'} />
      <LevelMeters levels={levels} />

      <div className="flex items-center gap-1.5">
        <Badge variant={stt.mic.state === 'open' ? 'success' : 'neutral'}>
          Mic · {STT_LABEL[stt.mic.state]}
        </Badge>
        <Badge variant={stt.tab.state === 'open' ? 'success' : 'neutral'}>
          Tab · {STT_LABEL[stt.tab.state]}
        </Badge>
      </div>

      <div className="ml-auto flex items-center gap-2">
        <Button
          size="sm"
          variant="secondary"
          onClick={phase === 'paused' ? onResume : onPause}
          disabled={!active || (phase !== 'recording' && phase !== 'paused')}
        >
          {phase === 'paused' ? 'Resume' : 'Pause'}
        </Button>
        <Button size="sm" variant="secondary" onClick={onMark} disabled={!active}>
          Mark moment
        </Button>
        <Button size="sm" variant="destructive" onClick={onStop} disabled={!active}>
          Stop
        </Button>
      </div>
    </div>
  );
}
