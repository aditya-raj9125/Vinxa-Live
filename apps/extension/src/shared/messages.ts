import { createLogger, serializeError, toAppError, type SerializedError } from '@vinxa/shared';
import type { ZodType } from 'zod';

export {
  BgToOffSchema,
  OffToBgSchema,
  RecorderStateSchema,
  SerializedErrorSchema,
  SttStatusSchema,
  UiToBgSchema,
  WebToExtSchema,
  type BgToOff,
  type OffToBg,
  type RecorderState,
  type SttStatus,
  type UiToBg,
  type WebToExt,
} from '@vinxa/shared';

const log = createLogger('ext:msg');

export type HandlerResponse<T = Record<string, unknown>> =
  | ({ ok: true } & T)
  | { ok: false; error: SerializedError };

export type MessageHandler<T> = (
  payload: T,
  sender: chrome.runtime.MessageSender,
) => Promise<Record<string, unknown> | void> | Record<string, unknown> | void;

/**
 * Wraps a Chrome runtime message listener with zod validation, try/catch error
 * serialization, async `return true` semantics, and `lastError` consumption.
 */
export function safeHandler<T>(
  schema: ZodType<T>,
  handler: MessageHandler<T>,
): (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: HandlerResponse) => void,
) => boolean {
  return (message, sender, sendResponse) => {
    void chrome.runtime?.lastError;

    const parsed = schema.safeParse(message);
    if (!parsed.success) {
      log.warn('ignored unknown or invalid runtime message');
      return false;
    }

    Promise.resolve()
      .then(() => handler(parsed.data, sender))
      .then((result) => {
        sendResponse({ ok: true, ...(result ?? {}) });
      })
      .catch((err: unknown) => {
        const appErr = toAppError(err, 'INTERNAL');
        log.error('runtime message handler failed', { code: appErr.code });
        sendResponse({ ok: false, error: serializeError(appErr) });
      });

    return true;
  };
}
