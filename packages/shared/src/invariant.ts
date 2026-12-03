import { AppError } from './errors';

/**
 * Assert a programmer invariant. Throws a typed AppError so it flows through
 * the same error handling as I/O failures.
 */
export function invariant(condition: unknown, message: string): asserts condition {
  if (!condition) throw new AppError('INTERNAL', message);
}

/** Compile-time exhaustiveness check for switch statements over unions. */
export function assertNever(value: never): never {
  throw new AppError('INTERNAL', `Unhandled variant: ${String(value)}`);
}
