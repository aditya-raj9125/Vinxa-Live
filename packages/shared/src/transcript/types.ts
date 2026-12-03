/**
 * One word from an STT result. Times are absolute ms on the recording timeline.
 * `speechFinal` marks the last word of a speech_final result; `speaker` is the
 * provider's diarization index (only meaningful when diarization is enabled).
 */
export interface WordInput {
  word: string;
  startMs: number;
  endMs: number;
  confidence: number;
  speaker?: number;
  speechFinal?: boolean;
}

export interface SegmentRules {
  /** Close the open segment when the gap to the next word exceeds this. */
  maxGapMs: number;
  /** Close the open segment before it grows beyond this many characters. */
  maxChars: number;
  /** Close when the diarized speaker changes. */
  breakOnSpeakerChange: boolean;
}

export interface BuildSegmentsOptions extends Partial<SegmentRules> {}

/** A finalized, persistable transcript segment produced from words. */
export interface BuiltSegment {
  text: string;
  startMs: number;
  endMs: number;
  /** Mean word confidence, or null when no words carried a confidence. */
  confidence: number | null;
  /** Diarization index of the first word, or null when unknown. */
  speaker: number | null;
  words: WordInput[];
}

export interface GroupedWords {
  /** Segments closed by a boundary rule. */
  closed: BuiltSegment[];
  /** The trailing group that has not hit a boundary yet (streaming). */
  open: WordInput[];
}
