import { toAppError } from '@vinxa/shared';
import type { SegmentAssembler } from '../assembler/SegmentAssembler';
import type { LatencyTracker } from './latency';
import type {
  SttFinal,
  SttMetrics,
  SttStatus,
  StreamingProvider,
} from './StreamingProvider';

export interface StreamingTranscriberOptions {
  provider: StreamingProvider;
  assembler: SegmentAssembler;
  latency: LatencyTracker;
  onStatus?: (status: SttStatus) => void;
  onMetric?: (metrics: SttMetrics) => void;
  onError?: (error: ReturnType<typeof toAppError>) => void;
  now?: () => number;
}

/**
 * Wires a StreamingProvider to the segment assembler and latency tracker.
 * Persistence is intentionally outside: the assembler's onSegment callback
 * hands finished segments to the outbox/UI.
 */
export class StreamingTranscriber {
  private readonly unsubscribers: (() => void)[] = [];
  private readonly now: () => number;

  public constructor(private readonly options: StreamingTranscriberOptions) {
    this.now = options.now ?? (() => Date.now());
  }

  public async start(): Promise<void> {
    const { provider } = this.options;

    this.unsubscribers.push(
      provider.on('partial', (payload) => {
        this.options.assembler.setPartial(payload.text);
      }),
      provider.on('final', (payload) => {
        this.handleFinal(payload);
      }),
      provider.on('status', (status) => {
        this.options.onStatus?.(status);
      }),
      provider.on('metric', (metrics) => {
        this.options.onMetric?.(metrics);
      }),
      provider.on('error', (error) => {
        this.options.onError?.(error);
      }),
    );

    await provider.start();
  }

  public sendFrame(pcm: Int16Array, sampleIndex: number): void {
    this.options.latency.recordCapture(sampleIndex, this.now());
    this.options.provider.sendFrame(pcm, sampleIndex);
  }

  public pause(): void {
    this.options.provider.pause();
  }

  public resume(): void {
    this.options.provider.resume();
  }

  public async stop(): Promise<void> {
    await this.options.provider.stop();
    await this.options.assembler.finalize();
    this.detach();
  }

  private handleFinal(frame: SttFinal): void {
    if (frame.words.length === 0) {
      this.options.assembler.finalize().catch((error: unknown) => {
        this.options.onError?.(toAppError(error));
      });
      return;
    }

    const words = frame.words.map((word, index) => ({
      word: word.word,
      startMs: word.startMs,
      endMs: word.endMs,
      confidence: word.confidence,
      ...(word.speaker === undefined ? {} : { speaker: word.speaker }),
      speechFinal: frame.speechFinal && index === frame.words.length - 1,
    }));

    this.options.assembler.addFinalWords(words).catch((error: unknown) => {
      this.options.onError?.(toAppError(error));
    });

    const latencyMs = this.options.latency.recordFinal(
      Math.round(frame.audioEndMs * 16),
      this.now(),
    );
    if (latencyMs !== null) {
      this.options.onMetric?.({
        latencyMs,
        p50: this.options.latency.p50(),
        p95: this.options.latency.p95(),
      });
    }
  }

  private detach(): void {
    for (const unsubscribe of this.unsubscribers) unsubscribe();
    this.unsubscribers.length = 0;
  }
}
