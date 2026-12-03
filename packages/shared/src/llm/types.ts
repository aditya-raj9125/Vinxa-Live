import type { ZodType } from 'zod';

export interface GenerateJsonOptions<T> {
  system: string;
  user: string;
  schema: ZodType<T>;
  jsonSchema: Record<string, unknown>;
  maxOutputTokens: number;
  signal?: AbortSignal;
}

export interface LlmProvider {
  readonly modelId: string;
  generateJson<T>(opts: GenerateJsonOptions<T>): Promise<T>;
}
