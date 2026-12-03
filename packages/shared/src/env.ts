import type { ZodTypeAny, output } from 'zod';
import { AppError } from './errors';

/**
 * Validate an environment-like record with a zod schema.
 * Fails fast with a readable message that lists field paths (never values).
 */
export function parseEnv<S extends ZodTypeAny>(
  schema: S,
  source: Record<string, string | undefined>,
): output<S> {
  const result = schema.safeParse(source);

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('; ');
    throw new AppError('INTERNAL', `Invalid environment: ${details}`, {
      userMessage: 'The app is not configured correctly. Check the environment variables.',
    });
  }

  return result.data as output<S>;
}
