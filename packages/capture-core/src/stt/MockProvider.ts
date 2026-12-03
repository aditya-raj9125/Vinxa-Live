import type { AppError } from '@vinxa/shared';
import { TypedEmitter } from './TypedEmitter';
import type {
  ProviderEvents,
  SttFinal,
  SttStatus,
  SttWord,
  StreamingProvider,
} from './StreamingProvider';

export interface MockLine {
  text: string;
  startMs: number;
  endMs: number;
  speaker?: number;
}

function wordsFor(line: MockLine): SttWord[] {
  const parts = line.text.split(/\s+/).filter(Boolean);
  const span = Math.max(1, line.endMs - line.startMs);
  const perWord = span / Math.max(1, parts.length);

  return parts.map((word, index) => ({
    word,
    startMs: Math.round(line.startMs + perWord * index),
    endMs: Math.round(line.startMs + perWord * (index + 1)),
    confidence: 0.95,
    ...(line.speaker === undefined ? {} : { speaker: line.speaker }),
  }));
}

/**
 * Scripted provider used by the simulator and tests. Emits a partial followed
 * by a final for each line at `startMs / speed`, driving the REAL assembler,
 * outbox and UI path without any network.
 */
export class MockProvider
  extends TypedEmitter<ProviderEvents>
  implements StreamingProvider
{
  private timers: ReturnType<typeof setTimeout>[] = [];
  private paused = false;
  private status: SttStatus = 'idle';

  public constructor(
    private readonly lines: MockLine[],
    private readonly speed = 1,
  ) {
    super();
  }

  public start(): Promise<void> {
    this.setStatus('live');

    for (const line of this.lines) {
      const atMs = Math.max(0, line.startMs / Math.max(0.1, this.speed));
      this.timers.push(
        setTimeout(() => {
          if (this.paused) return;
          this.emit('partial', { text: line.text });
          this.timers.push(
            setTimeout(() => {
              if (this.paused) return;
              const frame: SttFinal = {
                text: line.text,
                words: wordsFor(line),
                speechFinal: true,
                audioEndMs: line.endMs,
              };
              this.emit('final', frame);
            }, 150),
          );
        }, atMs),
      );
    }

    return Promise.resolve();
  }

  public sendFrame(): void {
    // The mock derives timing from the script, not from PCM.
  }

  public pause(): void {
    this.paused = true;
    this.setStatus('paused');
  }

  public resume(): void {
    this.paused = false;
    this.setStatus('live');
  }

  public stop(): Promise<void> {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers = [];
    this.setStatus('closed');
    return Promise.resolve();
  }

  public fail(error: AppError): void {
    this.setStatus('failed');
    this.emit('error', error);
  }

  private setStatus(status: SttStatus): void {
    this.status = status;
    this.emit('status', status);
  }

  public getStatus(): SttStatus {
    return this.status;
  }
}
