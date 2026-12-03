import { z } from 'zod';

export const NotesKeyPointSchema = z.object({
  text: z.string().min(1).max(280),
  segmentRefs: z.array(z.string()).max(6),
});

export const NotesTopicSchema = z.object({
  title: z.string().min(1).max(80),
  startRef: z.string().min(1),
  endRef: z.string().min(1),
});

export const NotesDecisionSchema = z.object({
  text: z.string().min(1).max(300),
  rationale: z.string().max(300).nullable(),
  segmentRefs: z.array(z.string()).min(1).max(6),
  confidence: z.number().min(0).max(1),
});

export const NotesActionItemSchema = z.object({
  task: z.string().min(1).max(300),
  ownerName: z.string().max(80).nullable(),
  dueText: z.string().max(80).nullable(),
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  priority: z.enum(['low', 'medium', 'high']).nullable(),
  segmentRefs: z.array(z.string()).min(1).max(6),
});

export const NotesSchema = z.object({
  title: z.string().min(3).max(80),
  overview: z.string().min(1).max(1200),
  keyPoints: z.array(NotesKeyPointSchema).max(12),
  topics: z.array(NotesTopicSchema).max(10),
  decisions: z.array(NotesDecisionSchema).max(15),
  actionItems: z.array(NotesActionItemSchema).max(25),
});

export type NotesOutput = z.infer<typeof NotesSchema>;

export const ChunkAnalysisSchema = z.object({
  summary: z.string().min(1).max(800),
  topics: z.array(NotesTopicSchema).max(6),
  decisions: z.array(NotesDecisionSchema).max(10),
  actionItems: z.array(NotesActionItemSchema).max(15),
});

export type ChunkAnalysisOutput = z.infer<typeof ChunkAnalysisSchema>;

export const TitleOutputSchema = z.object({
  title: z.string().min(3).max(80),
});

export const AskOutputSchema = z.object({
  answer: z.string().min(1).max(1200),
  citations: z.array(z.object({ ref: z.string().min(1) })).max(8),
});

export const NOTES_JSON_SCHEMA = {
  type: 'OBJECT',
  required: ['title', 'overview', 'keyPoints', 'topics', 'decisions', 'actionItems'],
  properties: {
    title: { type: 'STRING' },
    overview: { type: 'STRING' },
    keyPoints: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['text', 'segmentRefs'],
        properties: {
          text: { type: 'STRING' },
          segmentRefs: { type: 'ARRAY', items: { type: 'STRING' } },
        },
      },
    },
    topics: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['title', 'startRef', 'endRef'],
        properties: {
          title: { type: 'STRING' },
          startRef: { type: 'STRING' },
          endRef: { type: 'STRING' },
        },
      },
    },
    decisions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['text', 'rationale', 'segmentRefs', 'confidence'],
        properties: {
          text: { type: 'STRING' },
          rationale: { type: 'STRING', nullable: true },
          segmentRefs: { type: 'ARRAY', items: { type: 'STRING' } },
          confidence: { type: 'NUMBER' },
        },
      },
    },
    actionItems: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['task', 'ownerName', 'dueText', 'dueDate', 'priority', 'segmentRefs'],
        properties: {
          task: { type: 'STRING' },
          ownerName: { type: 'STRING', nullable: true },
          dueText: { type: 'STRING', nullable: true },
          dueDate: { type: 'STRING', nullable: true },
          priority: { type: 'STRING', nullable: true },
          segmentRefs: { type: 'ARRAY', items: { type: 'STRING' } },
        },
      },
    },
  },
} as const;

export const CHUNK_ANALYSIS_JSON_SCHEMA = {
  type: 'OBJECT',
  required: ['summary', 'topics', 'decisions', 'actionItems'],
  properties: {
    summary: { type: 'STRING' },
    topics: NOTES_JSON_SCHEMA.properties.topics,
    decisions: NOTES_JSON_SCHEMA.properties.decisions,
    actionItems: NOTES_JSON_SCHEMA.properties.actionItems,
  },
} as const;

export const TITLE_JSON_SCHEMA = {
  type: 'OBJECT',
  required: ['title'],
  properties: { title: { type: 'STRING' } },
} as const;

export const ASK_JSON_SCHEMA = {
  type: 'OBJECT',
  required: ['answer', 'citations'],
  properties: {
    answer: { type: 'STRING' },
    citations: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['ref'],
        properties: { ref: { type: 'STRING' } },
      },
    },
  },
} as const;
