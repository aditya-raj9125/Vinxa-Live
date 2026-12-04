import { AppError } from '../errors';
import { createLogger } from '../logger';
import type { GenerateJsonOptions, LlmProvider } from './types';

const log = createLogger('llm');

export function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const match = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return match?.[1] ? match[1].trim() : trimmed;
}

function parseRetryAfterMs(header: string | null): number | null {
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(30_000, Math.round(seconds * 1000));
  }
  return null;
}

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  fetchImpl: typeof fetch = fetch,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<Response> {
  const maxAttempts = 3;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45_000);
    try {
      const res = await fetchImpl(url, { ...init, signal: controller.signal });
      clearTimeout(timer);
      if (res.status === 429 || res.status >= 500) {
        if (attempt < maxAttempts - 1) {
          const retryMs =
            parseRetryAfterMs(res.headers.get('retry-after')) ??
            Math.min(8000, 500 * 2 ** attempt) + Math.floor(Math.random() * 250);
          await sleep(retryMs);
          continue;
        }
      }
      return res;
    } catch (err) {
      clearTimeout(timer);
      if (attempt < maxAttempts - 1) {
        const retryMs = Math.min(8000, 500 * 2 ** attempt);
        await sleep(retryMs);
        continue;
      }
      throw new AppError('LLM_FAILED', 'LLM request timed out or failed', {
        retryable: true,
        cause: err,
      });
    }
  }
  throw new AppError('LLM_FAILED', 'LLM request exhausted retries', { retryable: true });
}

async function callRawAndValidate<T>(
  rawCall: (userPrompt: string) => Promise<string>,
  opts: GenerateJsonOptions<T>,
): Promise<T> {
  const firstRaw = await rawCall(opts.user);
  const firstClean = stripCodeFences(firstRaw);

  let firstParsed: unknown;
  try {
    firstParsed = JSON.parse(firstClean);
    const validated = opts.schema.safeParse(firstParsed);
    if (validated.success) return validated.data;

    const issues = validated.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
    const repairedRaw = await rawCall(
      `${opts.user}\n\nYour last output failed validation: ${issues}. Return corrected JSON only.`,
    );
    const repairedJson: unknown = JSON.parse(stripCodeFences(repairedRaw));
    const repaired = opts.schema.safeParse(repairedJson);
    if (repaired.success) return repaired.data;
    throw new AppError('LLM_INVALID_OUTPUT', 'LLM output failed schema validation after repair');
  } catch (err) {
    if (err instanceof AppError) throw err;
    const repairedRaw = await rawCall(
      `${opts.user}\n\nYour last output was invalid JSON. Return corrected JSON only.`,
    );
    try {
      const repairedJson: unknown = JSON.parse(stripCodeFences(repairedRaw));
      const repaired = opts.schema.safeParse(repairedJson);
      if (repaired.success) return repaired.data;
    } catch {
      // fall through
    }
    throw new AppError('LLM_INVALID_OUTPUT', 'LLM returned invalid JSON');
  }
}

export class GeminiProvider implements LlmProvider {
  public readonly modelId: string;

  public constructor(
    private readonly apiKey: string,
    modelId = 'gemini-2.5-flash',
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    this.modelId = modelId;
  }

  public async generateJson<T>(opts: GenerateJsonOptions<T>): Promise<T> {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.modelId)}:generateContent?key=${encodeURIComponent(this.apiKey)}`;
    return callRawAndValidate(async (userPrompt) => {
      const res = await fetchWithRetry(
        endpoint,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: opts.system }] },
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            generationConfig: {
              temperature: 0.2,
              maxOutputTokens: opts.maxOutputTokens,
              responseMimeType: 'application/json',
              responseSchema: opts.jsonSchema,
            },
          }),
        },
        this.fetchImpl,
      );
      if (!res.ok) {
        throw new AppError('LLM_FAILED', `Gemini API failed (${res.status})`, {
          retryable: res.status === 429 || res.status >= 500,
        });
      }
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) throw new AppError('LLM_INVALID_OUTPUT', 'Empty Gemini response');
      return text;
    }, opts);
  }
}

export class GroqProvider implements LlmProvider {
  public readonly modelId: string;

  public constructor(
    private readonly apiKey: string,
    modelId = 'openai/gpt-oss-120b',
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    this.modelId = modelId;
  }

  public async generateJson<T>(opts: GenerateJsonOptions<T>): Promise<T> {
    return callRawAndValidate(async (userPrompt) => {
      const res = await fetchWithRetry(
        'https://api.groq.com/openai/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            model: this.modelId,
            temperature: 0.2,
            max_tokens: opts.maxOutputTokens,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: opts.system },
              { role: 'user', content: userPrompt },
            ],
          }),
        },
        this.fetchImpl,
      );
      if (!res.ok) {
        throw new AppError('LLM_FAILED', `Groq API failed (${res.status})`, {
          retryable: res.status === 429 || res.status >= 500,
        });
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content;
      if (!text) throw new AppError('LLM_INVALID_OUTPUT', 'Empty Groq response');
      return text;
    }, opts);
  }
}

function toStandardJsonSchema(node: unknown): Record<string, unknown> {
  if (!node || typeof node !== 'object' || Array.isArray(node)) {
    return {};
  }
  const src = node as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  if (typeof src.type === 'string') {
    const lower = src.type.toLowerCase();
    out.type = src.nullable === true ? [lower, 'null'] : lower;
  }
  if (Array.isArray(src.required)) {
    out.required = src.required;
  }
  if (src.properties && typeof src.properties === 'object' && !Array.isArray(src.properties)) {
    out.properties = Object.fromEntries(
      Object.entries(src.properties as Record<string, unknown>).map(([k, v]) => [
        k,
        toStandardJsonSchema(v),
      ]),
    );
  }
  if (src.items !== undefined) {
    out.items = toStandardJsonSchema(src.items);
  }
  return out;
}

export class CloudflareProvider implements LlmProvider {
  public readonly modelId: string;

  public constructor(
    private readonly accountId: string,
    private readonly apiToken: string,
    modelId = '@cf/meta/llama-3.1-8b-instruct-fast',
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    this.modelId = modelId;
  }

  public async generateJson<T>(opts: GenerateJsonOptions<T>): Promise<T> {
    const standardSchema = toStandardJsonSchema(opts.jsonSchema);
    const systemPrompt = `${opts.system}\n\nReturn valid JSON matching this JSON Schema exactly:\n${JSON.stringify(standardSchema)}`;

    return callRawAndValidate(async (userPrompt) => {
      const res = await fetchWithRetry(
        `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(this.accountId)}/ai/v1/chat/completions`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.apiToken}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            model: this.modelId,
            temperature: 0.2,
            max_tokens: opts.maxOutputTokens,
            response_format: {
              type: 'json_schema',
              json_schema: standardSchema,
            },
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ],
          }),
        },
        this.fetchImpl,
      );
      if (!res.ok) {
        throw new AppError('LLM_FAILED', `Cloudflare AI failed (${res.status})`, {
          retryable: res.status === 429 || res.status >= 500,
        });
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content;
      if (!text) throw new AppError('LLM_INVALID_OUTPUT', 'Empty Cloudflare AI response');
      return text;
    }, opts);
  }
}

export class FallbackLlmProvider implements LlmProvider {
  public readonly modelId: string;

  public constructor(
    private readonly primary: LlmProvider,
    private readonly fallback: LlmProvider | null,
  ) {
    this.modelId = primary.modelId;
  }

  public async generateJson<T>(opts: GenerateJsonOptions<T>): Promise<T> {
    try {
      return await this.primary.generateJson(opts);
    } catch (err) {
      if (!this.fallback) throw err;
      log.warn('primary LLM failed, falling back', {
        primary: this.primary.modelId,
        fallback: this.fallback.modelId,
      });
      return await this.fallback.generateJson(opts);
    }
  }
}
