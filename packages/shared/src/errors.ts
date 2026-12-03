/**
 * Stable, user-safe error codes shared by web, extension and capture-core.
 * Contracts: docs/07 §1.
 */
export type ErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'VALIDATION'
  | 'RATE_LIMITED'
  | 'NO_TAB_AUDIO'
  | 'MIC_DENIED'
  | 'MIC_UNAVAILABLE'
  | 'CAPTURE_FAILED'
  | 'STT_TOKEN_FAILED'
  | 'STT_CONNECTION'
  | 'STT_QUOTA'
  | 'DB_ERROR'
  | 'STORAGE_ERROR'
  | 'DELETE_STORAGE_FAILED'
  | 'LLM_FAILED'
  | 'LLM_INVALID_OUTPUT'
  | 'EXTENSION_UNAVAILABLE'
  | 'INTERNAL';

const DEFAULT_STATUS: Record<ErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  VALIDATION: 400,
  RATE_LIMITED: 429,
  NO_TAB_AUDIO: 422,
  MIC_DENIED: 403,
  MIC_UNAVAILABLE: 409,
  CAPTURE_FAILED: 500,
  STT_TOKEN_FAILED: 502,
  STT_CONNECTION: 502,
  STT_QUOTA: 429,
  DB_ERROR: 500,
  STORAGE_ERROR: 500,
  DELETE_STORAGE_FAILED: 502,
  LLM_FAILED: 502,
  LLM_INVALID_OUTPUT: 502,
  EXTENSION_UNAVAILABLE: 503,
  INTERNAL: 500,
};

const DEFAULT_RETRYABLE: Record<ErrorCode, boolean> = {
  UNAUTHENTICATED: false,
  FORBIDDEN: false,
  NOT_FOUND: false,
  CONFLICT: false,
  VALIDATION: false,
  RATE_LIMITED: true,
  NO_TAB_AUDIO: false,
  MIC_DENIED: false,
  MIC_UNAVAILABLE: false,
  CAPTURE_FAILED: true,
  STT_TOKEN_FAILED: true,
  STT_CONNECTION: true,
  STT_QUOTA: false,
  DB_ERROR: true,
  STORAGE_ERROR: true,
  DELETE_STORAGE_FAILED: true,
  LLM_FAILED: true,
  LLM_INVALID_OUTPUT: true,
  EXTENSION_UNAVAILABLE: true,
  INTERNAL: false,
};

const DEFAULT_MESSAGE: Record<ErrorCode, string> = {
  UNAUTHENTICATED: 'Please sign in to continue.',
  FORBIDDEN: 'You do not have access to this resource.',
  NOT_FOUND: 'We could not find that item.',
  CONFLICT: 'That action conflicts with an existing item.',
  VALIDATION: 'Some of the information provided is not valid.',
  RATE_LIMITED: 'Too many requests. Please wait a moment and try again.',
  NO_TAB_AUDIO: 'No tab audio was shared. Choose “Share tab audio” and try again.',
  MIC_DENIED: 'Microphone access was denied. Allow it in your browser settings.',
  MIC_UNAVAILABLE: 'No microphone is available.',
  CAPTURE_FAILED: 'Recording could not start.',
  STT_TOKEN_FAILED: 'Transcription could not be authorised. Please retry.',
  STT_CONNECTION: 'Transcription connection dropped. Reconnecting…',
  STT_QUOTA: 'The transcription quota is exhausted right now.',
  DB_ERROR: 'Something went wrong saving your data. Please retry.',
  STORAGE_ERROR: 'Something went wrong with file storage. Please retry.',
  DELETE_STORAGE_FAILED: 'Audio could not be deleted yet. Please retry the deletion.',
  LLM_FAILED: 'The notes could not be generated. You can retry.',
  LLM_INVALID_OUTPUT: 'The notes came back in an unexpected format. You can retry.',
  EXTENSION_UNAVAILABLE: 'The Vinxa Live extension is not available.',
  INTERNAL: 'Something went wrong on our side. Please retry.',
};

export interface AppErrorOptions {
  /** Safe to show in the UI; defaults to a code-specific message. */
  userMessage?: string;
  retryable?: boolean;
  status?: number;
  cause?: unknown;
  /** Non-PII metadata only. */
  meta?: Record<string, string | number | boolean>;
}

/**
 * Typed application error. Every I/O boundary converts failures into one of
 * these instead of rethrowing raw errors (docs/08 §1).
 */
export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly opts: AppErrorOptions;

  public constructor(code: ErrorCode, message: string, opts: AppErrorOptions = {}) {
    super(message, { cause: opts.cause });
    this.name = 'AppError';
    this.code = code;
    this.opts = opts;
  }

  public get status(): number {
    return this.opts.status ?? DEFAULT_STATUS[this.code];
  }

  public get retryable(): boolean {
    return this.opts.retryable ?? DEFAULT_RETRYABLE[this.code];
  }

  public get userMessage(): string {
    return this.opts.userMessage ?? DEFAULT_MESSAGE[this.code];
  }
}

/** Serialized form that may cross a process boundary (API JSON, runtime messages). */
export interface SerializedError {
  code: ErrorCode;
  message: string;
  retryable: boolean;
  requestId?: string;
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

interface PostgrestLike {
  code: string;
  message?: unknown;
  details?: unknown;
  hint?: unknown;
}

function isPostgrestLike(error: unknown): error is PostgrestLike {
  if (typeof error !== 'object' || error === null || !('code' in error)) return false;
  return typeof (error as { code?: unknown }).code === 'string';
}

const POSTGREST_CODE_MAP: Record<string, ErrorCode> = {
  '23505': 'CONFLICT',
  '42501': 'FORBIDDEN',
  PGRST116: 'NOT_FOUND',
  P0002: 'NOT_FOUND',
  '28000': 'UNAUTHENTICATED',
};

/**
 * Normalise anything thrown at an I/O boundary into an {@link AppError}.
 * Maps PostgrestError codes per docs/03 §5 and common DOMExceptions.
 */
export function toAppError(error: unknown, fallback: ErrorCode = 'INTERNAL'): AppError {
  if (isAppError(error)) return error;

  if (isPostgrestLike(error)) {
    const mapped = POSTGREST_CODE_MAP[error.code] ?? fallback;
    const detail =
      typeof error.message === 'string' && error.message.length > 0
        ? error.message
        : 'Database request failed';
    return new AppError(mapped, detail, { cause: error });
  }

  if (typeof DOMException !== 'undefined' && error instanceof DOMException) {
    if (error.name === 'AbortError') {
      return new AppError('INTERNAL', 'Operation aborted', { retryable: true, cause: error });
    }
    if (error.name === 'NotAllowedError') {
      return new AppError('FORBIDDEN', error.message || 'Permission denied', { cause: error });
    }
    if (error.name === 'NotFoundError') {
      return new AppError('NOT_FOUND', error.message || 'Resource not found', { cause: error });
    }
    return new AppError(fallback, error.message || 'Browser operation failed', { cause: error });
  }

  if (error instanceof Error) {
    if (error.name === 'AbortError') {
      return new AppError('INTERNAL', 'Operation aborted', { retryable: true, cause: error });
    }
    return new AppError(fallback, error.message || DEFAULT_MESSAGE[fallback], { cause: error });
  }

  return new AppError(fallback, DEFAULT_MESSAGE[fallback], { cause: error });
}

/** Convert to the wire-safe shape used by API responses and extension messages. */
export function serializeError(error: unknown, requestId?: string): SerializedError {
  const appError = toAppError(error);
  return {
    code: appError.code,
    message: appError.userMessage,
    retryable: appError.retryable,
    ...(requestId === undefined ? {} : { requestId }),
  };
}
