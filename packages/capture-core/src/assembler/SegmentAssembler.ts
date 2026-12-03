import {
  buildSegments,
  groupWords,
  type BuiltSegment,
  type Source,
  type WordInput,
} from '@vinxa/shared';

export interface SpeakerInfo {
  id: string;
  source: Source;
  diarIndex: number;
}

export interface PartialLine {
  source: Source;
  text: string;
}

export interface AssembledSegment extends BuiltSegment {
  source: Source;
  seq: number;
  speakerId: string | null;
}

export interface SegmentAssemblerOptions {
  source: Source;
  roomMode: boolean;
  /** First seq to use; pass max(seq)+1 when resuming a meeting. */
  startSeq?: number;
  ensureSpeaker: (source: Source, diarIndex: number) => Promise<SpeakerInfo>;
  onSegment: (segment: AssembledSegment) => void | Promise<void>;
  onPartial?: (line: PartialLine | null) => void;
  maxGapMs?: number;
  maxChars?: number;
}

const MIC_SELF_DIAR_INDEX = 0;

/**
 * Turns finalized words for one source into persisted segments.
 * Partials are UI-only; finals are grouped by the shared boundary rules and
 * speaker ids are resolved lazily (mic → "You" unless room mode).
 */
export class SegmentAssembler {
  private open: WordInput[] = [];
  private seq: number;
  private queue: Promise<void> = Promise.resolve();
  private readonly speakers = new Map<string, string>();

  public constructor(private readonly options: SegmentAssemblerOptions) {
    this.seq = options.startSeq ?? 0;
  }

  /** Update the muted italic partial line (UI only). */
  public setPartial(text: string): void {
    const trimmed = text.trim();
    this.options.onPartial?.(
      trimmed.length === 0 ? null : { source: this.options.source, text: trimmed },
    );
  }

  /** Append finalized words; boundary-closed segments are emitted in order. */
  public addFinalWords(words: WordInput[]): Promise<void> {
    if (words.length === 0) return this.queue;

    this.open.push(...words);
    const grouped = groupWords(this.open, {
      ...(this.options.maxGapMs === undefined ? {} : { maxGapMs: this.options.maxGapMs }),
      ...(this.options.maxChars === undefined ? {} : { maxChars: this.options.maxChars }),
    });
    this.open = grouped.open;
    return this.enqueue(grouped.closed);
  }

  /** Close whatever is open (stop or UtteranceEnd) and drain the queue. */
  public finalize(): Promise<void> {
    const words = this.open;
    this.open = [];
    this.setPartial('');

    const segments = buildSegments(words, {
      ...(this.options.maxGapMs === undefined ? {} : { maxGapMs: this.options.maxGapMs }),
      ...(this.options.maxChars === undefined ? {} : { maxChars: this.options.maxChars }),
    });
    return this.enqueue(segments);
  }

  private enqueue(segments: BuiltSegment[]): Promise<void> {
    const run = this.queue.then(async () => {
      for (const segment of segments) {
        await this.emit(segment);
      }
    });
    // Keep the chain usable after a failure; the caller still sees `run`.
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async emit(segment: BuiltSegment): Promise<void> {
    const diarIndex =
      this.options.source === 'mic'
        ? this.options.roomMode
          ? (segment.speaker ?? MIC_SELF_DIAR_INDEX)
          : MIC_SELF_DIAR_INDEX
        : (segment.speaker ?? 0);

    const cacheKey = `${this.options.source}:${diarIndex}`;
    let speakerId = this.speakers.get(cacheKey);

    if (speakerId === undefined) {
      const speaker = await this.options.ensureSpeaker(this.options.source, diarIndex);
      speakerId = speaker.id;
      this.speakers.set(cacheKey, speakerId);
    }

    const assembled: AssembledSegment = {
      ...segment,
      source: this.options.source,
      seq: this.seq,
      speakerId,
    };
    this.seq += 1;
    await this.options.onSegment(assembled);
  }
}
