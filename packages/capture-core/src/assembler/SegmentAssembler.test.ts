import { describe, expect, it, vi } from 'vitest';
import type { Source } from '@vinxa/shared';
import { SegmentAssembler, type AssembledSegment, type PartialLine } from './SegmentAssembler';

function makeAssembler(
  source: Source,
  roomMode = false,
  startSeq = 0,
  onPartial?: (line: PartialLine | null) => void,
) {
  const ensureSpeaker = vi.fn((src: Source, diarIndex: number) =>
    Promise.resolve({ id: `${src}-${diarIndex}`, source: src, diarIndex }),
  );
  const segments: AssembledSegment[] = [];
  const assembler = new SegmentAssembler({
    source,
    roomMode,
    startSeq,
    ensureSpeaker,
    onSegment: (segment) => {
      segments.push(segment);
    },
    ...(onPartial === undefined ? {} : { onPartial }),
  });
  return { assembler, ensureSpeaker, segments };
}

describe('SegmentAssembler', () => {
  it('emits a final segment with seq and the self speaker for mic', async () => {
    const { assembler, segments, ensureSpeaker } = makeAssembler('mic');

    await assembler.addFinalWords([
      { word: 'hello', startMs: 0, endMs: 200, confidence: 0.9, speechFinal: true },
    ]);

    expect(segments).toHaveLength(1);
    expect(segments[0]?.seq).toBe(0);
    expect(segments[0]?.speakerId).toBe('mic-0');
    expect(ensureSpeaker).toHaveBeenCalledWith('mic', 0);
  });

  it('maps tab diarization indices to speakers', async () => {
    const { assembler, segments } = makeAssembler('tab');
    await assembler.addFinalWords([
      { word: 'remote', startMs: 0, endMs: 300, confidence: 0.9, speaker: 3, speechFinal: true },
    ]);
    expect(segments[0]?.speakerId).toBe('tab-3');
  });

  it('uses diarization for mic only in room mode', async () => {
    const normal = makeAssembler('mic', false);
    await normal.assembler.addFinalWords([
      { word: 'a', startMs: 0, endMs: 100, confidence: 1, speaker: 2, speechFinal: true },
    ]);
    expect(normal.segments[0]?.speakerId).toBe('mic-0');

    const room = makeAssembler('mic', true);
    await room.assembler.addFinalWords([
      { word: 'b', startMs: 0, endMs: 100, confidence: 1, speaker: 2, speechFinal: true },
    ]);
    expect(room.segments[0]?.speakerId).toBe('mic-2');
  });

  it('continues seq from startSeq and caches speaker lookups', async () => {
    const { assembler, segments, ensureSpeaker } = makeAssembler('mic', false, 5);

    await assembler.addFinalWords([
      { word: 'one', startMs: 0, endMs: 100, confidence: 1, speechFinal: true },
    ]);
    await assembler.addFinalWords([
      { word: 'two', startMs: 200, endMs: 300, confidence: 1, speechFinal: true },
    ]);

    expect(segments.map((segment) => segment.seq)).toEqual([5, 6]);
    expect(ensureSpeaker).toHaveBeenCalledTimes(1);
  });

  it('closes open words on finalize and clears the partial', async () => {
    const partials: (PartialLine | null)[] = [];
    const { assembler, segments } = makeAssembler('mic', false, 0, (line) => {
      partials.push(line);
    });

    assembler.setPartial('half sent');
    await assembler.addFinalWords([
      { word: 'final', startMs: 0, endMs: 200, confidence: 1 },
    ]);
    await assembler.finalize();

    expect(segments).toHaveLength(1);
    expect(segments[0]?.text).toBe('final');
    expect(partials[0]).toEqual({ source: 'mic', text: 'half sent' });
    expect(partials.at(-1)).toBeNull();
  });
});
