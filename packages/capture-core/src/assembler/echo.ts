export interface EchoSegment {
  startMs: number;
  endMs: number;
  text: string;
}

export interface EchoOptions {
  slackMs?: number;
  threshold?: number;
  minWords?: number;
}

const DEFAULT_SLACK_MS = 1500;
const DEFAULT_THRESHOLD = 0.8;
const DEFAULT_MIN_WORDS = 3;

/** Lowercase, strip punctuation, collapse whitespace. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenSet(text: string): Set<string> {
  const normalized = normalize(text);
  return new Set(normalized.length === 0 ? [] : normalized.split(' '));
}

/**
 * Jaccard similarity on word sets. Returns 0 when either side has fewer than
 * three tokens, which avoids dropping short legitimate utterances.
 */
export function tokenSetSimilarity(a: string, b: string, minWords = DEFAULT_MIN_WORDS): number {
  const left = tokenSet(a);
  const right = tokenSet(b);
  if (left.size < minWords || right.size < minWords) return 0;

  let intersection = 0;
  for (const token of left) {
    if (right.has(token)) intersection += 1;
  }
  const union = left.size + right.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Mic segments are dropped when the mic heard the tab (speakers, not
 * headphones): a similar tab segment overlaps within ±slackMs.
 */
export function shouldDropMicSegment(
  mic: EchoSegment,
  tabSegments: readonly EchoSegment[],
  options: EchoOptions = {},
): boolean {
  const slackMs = options.slackMs ?? DEFAULT_SLACK_MS;
  const threshold = options.threshold ?? DEFAULT_THRESHOLD;
  const minWords = options.minWords ?? DEFAULT_MIN_WORDS;

  const windowStart = mic.startMs - slackMs;
  const windowEnd = mic.endMs + slackMs;

  return tabSegments.some((tab) => {
    const overlaps = tab.endMs >= windowStart && tab.startMs <= windowEnd;
    return overlaps && tokenSetSimilarity(mic.text, tab.text, minWords) >= threshold;
  });
}
