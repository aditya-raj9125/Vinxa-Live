import { describe, expect, it, vi } from 'vitest';
import { NOTES_JSON_SCHEMA, NotesSchema } from '../schemas/notes';
import { CloudflareProvider, FallbackLlmProvider, GeminiProvider, GroqProvider } from './providers';
import {
  chunkTranscriptLines,
  formatTranscriptForLlm,
  remapSegmentIds,
  resolveAndFilterRefs,
} from './transcript-view';

const VALID_NOTES = {
  title: 'Vinxa Beta Launch Sync',
  overview: 'Priya and Arjun aligned on launching the Vinxa beta on 15 January.',
  keyPoints: [{ text: 'Landing page is 80% complete pending pricing copy.', segmentRefs: ['S2'] }],
  topics: [{ title: 'Beta launch planning', startRef: 'S1', endRef: 'S4' }],
  decisions: [
    {
      text: 'Launch Vinxa beta on 15 January.',
      rationale: 'Works for both provided security review finishes by 10 Jan.',
      segmentRefs: ['S3'],
      confidence: 0.95,
    },
    {
      text: 'Push Azure DevOps integration to next sprint.',
      rationale: null,
      segmentRefs: ['S4'],
      confidence: 0.92,
    },
  ],
  actionItems: [
    {
      task: 'Finalise the landing page',
      ownerName: 'Arjun',
      dueText: 'by Friday',
      dueDate: null,
      priority: 'high',
      segmentRefs: ['S3'],
    },
  ],
};

describe('LLM providers', () => {
  it('strips code fences and validates Gemini response', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            candidates: [
              { content: { parts: [{ text: '```json\n' + JSON.stringify(VALID_NOTES) + '\n```' }] } },
            ],
          }),
          { status: 200 },
        ),
      ),
    );
    const gemini = new GeminiProvider('key-123', 'gemini-2.0-flash', fetchMock);
    const out = await gemini.generateJson({
      system: 'sys',
      user: 'usr',
      schema: NotesSchema,
      jsonSchema: NOTES_JSON_SCHEMA,
      maxOutputTokens: 2048,
    });
    expect(out.title).toBe('Vinxa Beta Launch Sync');
  });

  it('repairs invalid JSON output on a second call', async () => {
    let call = 0;
    const fetchMock = vi.fn(() => {
      call += 1;
      const text = call === 1 ? '{"title":"ab"}' : JSON.stringify(VALID_NOTES);
      return Promise.resolve(
        new Response(
          JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }),
          { status: 200 },
        ),
      );
    });
    const gemini = new GeminiProvider('key-123', 'gemini-2.0-flash', fetchMock);
    const out = await gemini.generateJson({
      system: 'sys',
      user: 'usr',
      schema: NotesSchema,
      jsonSchema: NOTES_JSON_SCHEMA,
      maxOutputTokens: 2048,
    });
    expect(call).toBe(2);
    expect(out.decisions).toHaveLength(2);
  });

  it('falls back to Groq when Gemini fails', async () => {
    const geminiFetch = vi.fn(() => Promise.resolve(new Response('fail', { status: 400 })));
    const groqFetch = vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({ choices: [{ message: { content: JSON.stringify(VALID_NOTES) } }] }),
          { status: 200 },
        ),
      ),
    );
    const provider = new FallbackLlmProvider(
      new GeminiProvider('k1', 'gemini-2.0-flash', geminiFetch),
      new GroqProvider('k2', 'llama-3.3-70b-versatile', groqFetch),
    );
    const out = await provider.generateJson({
      system: 'sys',
      user: 'usr',
      schema: NotesSchema,
      jsonSchema: NOTES_JSON_SCHEMA,
      maxOutputTokens: 2048,
    });
    expect(out.actionItems[0]?.ownerName).toBe('Arjun');
  });

  it('calls Cloudflare Workers AI with Bearer token and validates JSON output', async () => {
    const cfFetch = vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({ choices: [{ message: { content: JSON.stringify(VALID_NOTES) } }] }),
          { status: 200 },
        ),
      ),
    );
    const cf = new CloudflareProvider(
      'acc-1234567890',
      'token-1234567890',
      '@cf/meta/llama-3.1-8b-instruct-fast',
      cfFetch,
    );
    const out = await cf.generateJson({
      system: 'sys',
      user: 'usr',
      schema: NotesSchema,
      jsonSchema: NOTES_JSON_SCHEMA,
      maxOutputTokens: 2048,
    });
    expect(cf.modelId).toBe('@cf/meta/llama-3.1-8b-instruct-fast');
    expect(out.title).toBe('Vinxa Beta Launch Sync');
    const firstCallInit = (cfFetch.mock.calls[0] as unknown[] | undefined)?.[1] as RequestInit | undefined;
    const rawBody = typeof firstCallInit?.body === 'string' ? firstCallInit.body : '{}';
    const sentBody = JSON.parse(rawBody) as {
      response_format?: { type?: string; json_schema?: { type?: string } };
    };
    expect(sentBody.response_format?.type).toBe('json_schema');
    expect(sentBody.response_format?.json_schema?.type).toBe('object');
  });
});

describe('transcript view, ref grounding, chunking, and remap', () => {
  it('merges same-speaker <5s segments, discards unknown refs, and drops 0-ref items', () => {
    const formatted = formatTranscriptForLlm(
      [
        { id: 'id-1', speaker_id: 'sp-1', start_ms: 0, end_ms: 2000, text: 'Hello' },
        { id: 'id-2', speaker_id: 'sp-1', start_ms: 3500, end_ms: 5000, text: 'everyone' },
        { id: 'id-3', speaker_id: 'sp-2', start_ms: 6000, end_ms: 9000, text: 'Agreed, launch Jan 15.' },
      ],
      new Map([
        ['sp-1', 'Priya'],
        ['sp-2', 'Arjun'],
      ]),
    );
    expect(formatted.lines).toHaveLength(2);
    expect(formatted.lines[0]).toBe('[S1] 0:00 Priya: Hello everyone');

    const grounded = resolveAndFilterRefs(
      {
        ...VALID_NOTES,
        decisions: [
          { text: 'Valid decision', rationale: null, segmentRefs: ['S2', 'S99'], confidence: 0.9 },
          { text: 'Hallucinated decision', rationale: null, segmentRefs: ['S99'], confidence: 0.8 },
        ],
        actionItems: [
          {
            task: 'No real ref',
            ownerName: null,
            dueText: null,
            dueDate: null,
            priority: null,
            segmentRefs: ['S404'],
          },
        ],
      },
      formatted.refToIds,
      formatted.refToTime,
    );

    expect(grounded.decisions).toHaveLength(1);
    expect(grounded.decisions[0]?.segmentIds).toEqual(['id-3']);
    expect(grounded.actionItems).toHaveLength(0);
    expect(grounded.discardedRefs).toBe(3);
    expect(grounded.discardedItems).toBe(2);
  });

  it('chunks lines with 4-segment overlap', () => {
    const lines = Array.from({ length: 12 }, (_, i) => `[S${i + 1}] 00:0${i} Speaker: ${'x'.repeat(30)}`);
    const chunks = chunkTranscriptLines(lines, 160, 4);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[1]).toContain('[S4]');
  });

  it('remaps segment IDs to the refined segment with greatest time overlap', () => {
    const remapped = remapSegmentIds(
      ['old-1'],
      [{ id: 'old-1', start_ms: 1000, end_ms: 4000 }],
      [
        { id: 'new-a', start_ms: 0, end_ms: 1500 },
        { id: 'new-b', start_ms: 1500, end_ms: 5000 },
      ],
    );
    expect(remapped).toEqual(['new-b']);
  });
});
