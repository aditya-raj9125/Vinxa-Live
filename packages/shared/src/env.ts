import type { ZodTypeAny, output } from 'zod';
import { AppError } from './errors';

/**
 * Validate an environment-like record with a zod schema.
 * Empty/whitespace-only values are treated as unset so `.optional()` and
 * `.default()` behave correctly on hosts (Vercel) that define blank variables.
 * Fails fast with a readable message that lists field paths (never values).
 */
export function parseEnv<S extends ZodTypeAny>(
  schema: S,
  source: Record<string, string | undefined>,
): output<S> {
  const normalised: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(source)) {
    normalised[key] = value === undefined || value.trim().length === 0 ? undefined : value;
  }

  const result = schema.safeParse(normalised);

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
