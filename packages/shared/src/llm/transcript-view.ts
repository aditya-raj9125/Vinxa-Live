import { createLogger } from '../logger';
import { formatTimestamp } from '../time';
import type { NotesOutput } from '../schemas/notes';

const log = createLogger('llm:view');

export interface LlmSegmentInput {
  id: string;
  speaker_id: string | null;
  start_ms: number;
  end_ms: number;
  text: string;
}

export interface FormattedTranscript {
  lines: string[];
  text: string;
  refToIds: Map<string, string[]>;
  refToTime: Map<string, { startMs: number; endMs: number }>;
}

/**
 * Formats transcript segments into `[S1] mm:ss Name: text`, merging consecutive
 * same-speaker segments less than 5 s apart.
 */
export function formatTranscriptForLlm(
  segments: LlmSegmentInput[],
  speakerNames: Map<string, string>,
): FormattedTranscript {
  const sorted = [...segments].sort((a, b) => a.start_ms - b.start_ms);
  const groups: Array<{
    speakerId: string | null;
    speakerName: string;
    startMs: number;
    endMs: number;
    texts: string[];
    ids: string[];
  }> = [];

  for (const seg of sorted) {
    const trimmed = seg.text.trim();
    if (!trimmed) continue;
    const speakerName = (seg.speaker_id ? speakerNames.get(seg.speaker_id) : undefined) ?? 'Speaker';
    const prev = groups[groups.length - 1];
    if (
      prev &&
      prev.speakerId === seg.speaker_id &&
      seg.start_ms - prev.endMs < 5000
    ) {
      prev.endMs = Math.max(prev.endMs, seg.end_ms);
      prev.texts.push(trimmed);
      prev.ids.push(seg.id);
    } else {
      groups.push({
        speakerId: seg.speaker_id,
        speakerName,
        startMs: seg.start_ms,
        endMs: seg.end_ms,
        texts: [trimmed],
        ids: [seg.id],
      });
    }
  }

  const refToIds = new Map<string, string[]>();
  const refToTime = new Map<string, { startMs: number; endMs: number }>();
  const lines = groups.map((g, idx) => {
    const ref = `S${idx + 1}`;
    refToIds.set(ref, g.ids);
    refToTime.set(ref, { startMs: g.startMs, endMs: g.endMs });
    return `[${ref}] ${formatTimestamp(g.startMs)} ${g.speakerName}: ${g.texts.join(' ')}`;
  });

  return { lines, text: lines.join('\n'), refToIds, refToTime };
}

export function chunkTranscriptLines(
  lines: string[],
  maxChars = 24_000,
  overlap = 4,
): string[] {
  if (lines.length === 0) return [];
  const chunks: string[] = [];
  let start = 0;

  while (start < lines.length) {
    let end = start;
    let chars = 0;
    while (end < lines.length) {
      const lineLen = (lines[end]?.length ?? 0) + 1;
      if (end > start && chars + lineLen > maxChars) break;
      chars += lineLen;
      end += 1;
    }
    chunks.push(lines.slice(start, end).join('\n'));
    if (end >= lines.length) break;
    start = Math.max(start + 1, end - overlap);
  }

  return chunks;
}

export interface GroundedNotes {
  title: string;
  overview: string;
  keyPoints: Array<{ text: string; segmentIds: string[] }>;
  topics: Array<{ title: string; startMs: number; endMs: number }>;
  decisions: Array<{
    text: string;
    rationale: string | null;
    segmentIds: string[];
    confidence: number;
  }>;
  actionItems: Array<{
    task: string;
    ownerName: string | null;
    dueText: string | null;
    dueDate: string | null;
    priority: 'low' | 'medium' | 'high' | null;
    segmentIds: string[];
  }>;
  discardedRefs: number;
  discardedItems: number;
}

export function resolveAndFilterRefs(
  notes: NotesOutput,
  refToIds: Map<string, string[]>,
  refToTime: Map<string, { startMs: number; endMs: number }>,
): GroundedNotes {
  let discardedRefs = 0;
  let discardedItems = 0;

  const resolveRefs = (refs: string[]): string[] => {
    const ids = new Set<string>();
    for (const r of refs) {
      const mapped = refToIds.get(r);
      if (!mapped || mapped.length === 0) {
        discardedRefs += 1;
        continue;
      }
      for (const id of mapped) ids.add(id);
    }
    return Array.from(ids);
  };

  const keyPoints = notes.keyPoints
    .map((kp) => ({ text: kp.text, segmentIds: resolveRefs(kp.segmentRefs) }))
    .filter((kp) => {
      if (kp.segmentIds.length === 0) {
        discardedItems += 1;
        return false;
      }
      return true;
    });

  const decisions = notes.decisions
    .map((d) => ({
      text: d.text,
      rationale: d.rationale,
      confidence: d.confidence,
      segmentIds: resolveRefs(d.segmentRefs),
    }))
    .filter((d) => {
      if (d.segmentIds.length === 0) {
        discardedItems += 1;
        return false;
      }
      return true;
    });

  const actionItems = notes.actionItems
    .map((a) => ({
      task: a.task,
      ownerName: a.ownerName,
      dueText: a.dueText,
      dueDate: a.dueDate,
      priority: a.priority,
      segmentIds: resolveRefs(a.segmentRefs),
    }))
    .filter((a) => {
      if (a.segmentIds.length === 0) {
        discardedItems += 1;
        return false;
      }
      return true;
    });

  const topics = notes.topics
    .map((t) => {
      const start = refToTime.get(t.startRef);
      const end = refToTime.get(t.endRef);
      if (!start || !end) return null;
      return {
        title: t.title,
        startMs: start.startMs,
        endMs: Math.max(start.startMs, end.endMs),
      };
    })
    .filter((t): t is NonNullable<typeof t> => t !== null);

  if (discardedRefs > 0 || discardedItems > 0) {
    log.warn('discarded ungrounded LLM citations', { discardedRefs, discardedItems });
  }

  return {
    title: notes.title,
    overview: notes.overview,
    keyPoints,
    topics,
    decisions,
    actionItems,
    discardedRefs,
    discardedItems,
  };
}

/**
 * Remaps segment IDs from an older pass to the refined segment with the greatest
 * [start_ms, end_ms] overlap.
 */
export function remapSegmentIds(
  oldIds: string[],
  oldSegments: Array<{ id: string; start_ms: number; end_ms: number }>,
  newSegments: Array<{ id: string; start_ms: number; end_ms: number }>,
): string[] {
  const oldById = new Map(oldSegments.map((s) => [s.id, s]));
  const result = new Set<string>();

  for (const oldId of oldIds) {
    const oldSeg = oldById.get(oldId);
    if (!oldSeg) continue;
    let bestId: string | null = null;
    let bestOverlap = 0;

    for (const candidate of newSegments) {
      const overlap = Math.min(oldSeg.end_ms, candidate.end_ms) - Math.max(oldSeg.start_ms, candidate.start_ms);
      if (overlap > bestOverlap) {
        bestOverlap = overlap;
        bestId = candidate.id;
      }
    }

    if (bestId) result.add(bestId);
  }

  return Array.from(result);
}
