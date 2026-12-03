import type { RecorderState, Source, SttStatus } from '@vinxa/shared';
import type { Outbox } from './outbox/Outbox';

export interface RecorderBackend {
  pause(): void;
  resume(): void;
  stop(): Promise<void>;
}

export interface RecorderSessionOptions {
  meetingId: string;
  startBackend: () => Promise<RecorderBackend>;
  outbox: Pick<Outbox, 'drain' | 'size'>;
  finalizeMeeting: (durationMs: number) => Promise<void>;
  onState: (state: RecorderState) => void;
  now?: () => number;
}

const IDLE_STT: Record<Source, SttStatus> = {
  mic: { state: 'idle', retries: 0 },
  tab: { state: 'idle', retries: 0 },
};

/**
 * Phase machine for one recording. Owns no browser APIs: the web layer injects
 * the audio/STT backend, the outbox and the meeting finalizer, so the flow is
 * unit-testable with fakes.
 */
export class RecorderSession {
  private phase: RecorderState['phase'] = 'idle';
  private backend: RecorderBackend | null = null;
  private startedAt = 0;
  private pausedAt = 0;
  private pausedTotal = 0;
  private unsynced = 0;
  private stt: Record<Source, SttStatus> = { ...IDLE_STT };
  private readonly now: () => number;

  public constructor(private readonly options: RecorderSessionOptions) {
    this.now = options.now ?? (() => Date.now());
  }

  public async start(): Promise<void> {
    if (this.phase !== 'idle') return;
    this.setPhase('starting');
    this.startedAt = this.now();
    this.backend = await this.options.startBackend();
    this.setPhase('recording');
  }

  public pause(): void {
    if (this.phase !== 'recording' || this.backend === null) return;
    this.backend.pause();
    this.pausedAt = this.now();
    this.setPhase('paused');
  }

  public resume(): void {
    if (this.phase !== 'paused' || this.backend === null) return;
    this.backend.resume();
    this.pausedTotal += this.now() - this.pausedAt;
    this.setPhase('recording');
  }

  public async stop(): Promise<void> {
    if (this.phase === 'stopped' || this.phase === 'stopping' || this.phase === 'idle') return;
    const durationMs = this.elapsedMs();
    this.setPhase('stopping');

    if (this.backend !== null) await this.backend.stop();
    await this.options.outbox.drain();
    await this.options.finalizeMeeting(durationMs);

    this.setPhase('stopped');
  }

  public setStt(source: Source, status: SttStatus): void {
    this.stt = { ...this.stt, [source]: status };
    this.emit();
  }

  public async refreshUnsynced(): Promise<void> {
    this.unsynced = await this.options.outbox.size();
    this.emit();
  }

  public setUnsynced(unsynced: number): void {
    this.unsynced = Math.max(0, Math.trunc(unsynced));
    this.emit();
  }

  public elapsedMs(): number {
    if (this.phase === 'recording') {
      return Math.max(0, this.now() - this.startedAt - this.pausedTotal);
    }
    if (this.phase === 'paused') {
      return Math.max(0, this.pausedAt - this.startedAt - this.pausedTotal);
    }
    return 0;
  }

  public getPhase(): RecorderState['phase'] {
    return this.phase;
  }

  private setPhase(phase: RecorderState['phase']): void {
    this.phase = phase;
    this.emit();
  }

  private emit(): void {
    this.options.onState({
      phase: this.phase,
      meetingId: this.options.meetingId,
      elapsedMs: this.elapsedMs(),
      stt: this.stt,
      unsynced: this.unsynced,
    });
  }
}
