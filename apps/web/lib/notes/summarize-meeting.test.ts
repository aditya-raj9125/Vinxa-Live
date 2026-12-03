import { describe, expect, it, vi } from 'vitest';
import { formatTranscriptForLlm, resolveAndFilterRefs } from '@vinxa/shared';

vi.mock('server-only', () => ({}));

import { buildInitialTiptapDoc } from './summarize-meeting';

describe('demo transcript notes grounding (docs/11 §3)', () => {
  it('grounds decisions and action items to real segments and builds Tiptap doc', () => {
    const segments = [
      { id: 'seg-1', speaker_id: 'sp-priya', start_ms: 0, end_ms: 5000, text: 'Okay, quick sync on the Vinxa beta launch.' },
      { id: 'seg-2', speaker_id: 'sp-arjun', start_ms: 6000, end_ms: 12000, text: 'The landing page is about eighty percent done.' },
      { id: 'seg-3', speaker_id: 'sp-priya', start_ms: 13000, end_ms: 19000, text: "Agreed, we'll launch on the fifteenth of January. Arjun, please finalise the landing page by Friday." },
      { id: 'seg-4', speaker_id: 'sp-priya', start_ms: 25000, end_ms: 31000, text: "Also, the Azure DevOps integration, let's push that to the next sprint." },
      { id: 'seg-5', speaker_id: 'sp-priya', start_ms: 37000, end_ms: 42000, text: "Budget for the launch event is fifty thousand rupees, I'll confirm with finance tomorrow." },
    ];
    const speakers = new Map([
      ['sp-priya', 'Priya'],
      ['sp-arjun', 'Arjun'],
    ]);
    const formatted = formatTranscriptForLlm(segments, speakers);

    const grounded = resolveAndFilterRefs(
      {
        title: 'Vinxa Beta Launch Sync',
        overview: 'Aligned on 15 January beta launch and next-sprint Azure DevOps scope.',
        keyPoints: [{ text: 'Event budget is ₹50,000.', segmentRefs: ['S5'] }],
        topics: [{ title: 'Launch sync', startRef: 'S1', endRef: 'S5' }],
        decisions: [
          { text: 'Launch on 15 January', rationale: null, segmentRefs: ['S3'], confidence: 0.96 },
          { text: 'Push Azure DevOps integration to next sprint', rationale: null, segmentRefs: ['S4'], confidence: 0.94 },
        ],
        actionItems: [
          { task: 'Finalise the landing page', ownerName: 'Arjun', dueText: 'by Friday', dueDate: null, priority: 'high', segmentRefs: ['S3'] },
          { task: 'Confirm event budget (₹50,000) with finance', ownerName: 'Priya', dueText: 'tomorrow', dueDate: null, priority: 'medium', segmentRefs: ['S5'] },
        ],
      },
      formatted.refToIds,
      formatted.refToTime,
    );

    expect(grounded.decisions).toHaveLength(2);
    expect(grounded.actionItems[0]?.ownerName).toBe('Arjun');
    expect(grounded.actionItems[1]?.ownerName).toBe('Priya');

    const doc = buildInitialTiptapDoc(grounded) as { type: string; content: unknown[] };
    expect(doc.type).toBe('doc');
    expect(doc.content.length).toBeGreaterThan(4);
  });
});
