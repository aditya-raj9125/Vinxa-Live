export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const REDACT_KEY_PATTERN = /token|key|secret|authorization|password|text|email/i;
const MAX_REDACT_DEPTH = 6;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Recursively remove values whose key looks like a secret or PII
 * (token, key, secret, authorization, password, text, email).
 * Never log transcript text or audio — callers must not pass it at all.
 */
export function redact(value: unknown, depth = 0): unknown {
  if (depth > MAX_REDACT_DEPTH) return '[max-depth]';

  if (Array.isArray(value)) return value.map((item) => redact(item, depth + 1));

  if (value instanceof Date) return value.toISOString();

  if (value instanceof Error) {
    return { name: value.name, message: value.message };
  }

  if (isPlainObject(value)) {
    const output: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value)) {
      output[key] = REDACT_KEY_PATTERN.test(key) ? '[redacted]' : redact(child, depth + 1);
    }
    return output;
  }

  return value;
}

interface ProcessLike {
  env?: Record<string, string | undefined>;
}

function resolveMinLevel(): LogLevel {
  const proc = (globalThis as { process?: ProcessLike }).process;
  const raw = proc?.env?.LOG_LEVEL?.toLowerCase();
  if (raw === 'debug' || raw === 'info' || raw === 'warn' || raw === 'error') return raw;
  return 'info';
}

export interface Logger {
  debug(message: string, meta?: Record<string, unknown>): void;
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, meta?: Record<string, unknown>): void;
}

function write(level: LogLevel, scope: string, message: string, meta?: Record<string, unknown>) {
  const safeMeta = meta === undefined ? undefined : (redact(meta) as Record<string, unknown>);
  const isServer = (globalThis as { window?: unknown }).window === undefined;

  if (isServer) {
    const line = JSON.stringify({
      ts: new Date().toISOString(),
      level,
      scope,
      msg: message,
      ...(safeMeta ?? {}),
    });
    switch (level) {
      case 'debug':
        console.debug(line);
        break;
      case 'info':
        console.info(line);
        break;
      case 'warn':
        console.warn(line);
        break;
      case 'error':
        console.error(line);
        break;
    }
    return;
  }

  const prefix = `[${scope}] ${message}`;
  switch (level) {
    case 'debug':
      console.debug(prefix, safeMeta ?? '');
      break;
    case 'info':
      console.info(prefix, safeMeta ?? '');
      break;
    case 'warn':
      console.warn(prefix, safeMeta ?? '');
      break;
    case 'error':
      console.error(prefix, safeMeta ?? '');
      break;
  }
}

const minLevel = resolveMinLevel();

/** Create a scoped logger. Silent below `LOG_LEVEL` (default: info). */
export function createLogger(scope: string): Logger {
  const emit = (level: LogLevel, message: string, meta?: Record<string, unknown>) => {
    if (LEVEL_WEIGHT[level] < LEVEL_WEIGHT[minLevel]) return;
    try {
      write(level, scope, message, meta);
    } catch {
      // Logging must never throw into application code.
    }
  };

  return {
    debug: (message, meta) => emit('debug', message, meta),
    info: (message, meta) => emit('info', message, meta),
    warn: (message, meta) => emit('warn', message, meta),
    error: (message, meta) => emit('error', message, meta),
  };
}
