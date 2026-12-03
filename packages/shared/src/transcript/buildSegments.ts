import type { BuiltSegment, BuildSegmentsOptions, GroupedWords, WordInput } from './types';

const DEFAULT_MAX_GAP_MS = 1200;
const DEFAULT_MAX_CHARS = 600;

function textOf(words: WordInput[]): string {
  return words
    .map((word) => word.word)
    .join(' ')
    .trim();
}

function buildSegment(words: WordInput[]): BuiltSegment | null {
  const first = words[0];
  const last = words[words.length - 1];
  if (first === undefined || last === undefined) return null;

  const confidences = words
    .map((word) => word.confidence)
    .filter((confidence) => Number.isFinite(confidence));
  const confidence =
    confidences.length === 0
      ? null
      : confidences.reduce((sum, value) => sum + value, 0) / confidences.length;

  return {
    text: textOf(words),
    startMs: first.startMs,
    endMs: last.endMs,
    confidence,
    speaker: first.speaker ?? null,
    words: [...words],
  };
}

/**
 * Group words into segments using the boundary rules from docs/04 §6:
 * speaker change, gap > 1.2 s, speech_final, or > 600 characters.
 * The trailing group is returned as `open` so streaming callers can keep it.
 */
export function groupWords(words: WordInput[], options: BuildSegmentsOptions = {}): GroupedWords {
  const maxGapMs = options.maxGapMs ?? DEFAULT_MAX_GAP_MS;
  const maxChars = options.maxChars ?? DEFAULT_MAX_CHARS;
  const breakOnSpeakerChange = options.breakOnSpeakerChange ?? true;

  const closed: BuiltSegment[] = [];
  let current: WordInput[] = [];

  const close = () => {
    if (current.length === 0) return;
    const segment = buildSegment(current);
    if (segment !== null) closed.push(segment);
    current = [];
  };

  for (const word of words) {
    const previous = current[current.length - 1];

    if (previous !== undefined) {
      const speakerChanged =
        breakOnSpeakerChange &&
        word.speaker !== undefined &&
        previous.speaker !== undefined &&
        word.speaker !== previous.speaker;
      const gap = word.startMs - previous.endMs;
      const tooLong = textOf(current).length + 1 + word.word.length > maxChars;

      if (speakerChanged || gap > maxGapMs || tooLong) close();
    }

    current.push(word);

    if (word.speechFinal === true) close();
  }

  return { closed, open: current };
}

/**
 * Build all segments for a finished word list (refinement pass or stop).
 * Unlike `groupWords`, the trailing group is closed too.
 */
export function buildSegments(
  words: WordInput[],
  options: BuildSegmentsOptions = {},
): BuiltSegment[] {
  const { closed, open } = groupWords(words, options);
  const trailing = buildSegment(open);
  return trailing === null ? closed : [...closed, trailing];
}
