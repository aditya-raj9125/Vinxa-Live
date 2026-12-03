import { AppError } from '@vinxa/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installFakeChrome } from '../test/fakeChrome';
import { safeHandler, UiToBgSchema } from './messages';

describe('safeHandler', () => {
  beforeEach(() => {
    installFakeChrome();
  });

  it('ignores unknown messages and returns false', () => {
    const listener = safeHandler(UiToBgSchema, () => ({ ok: true }));
    const sendResponse = vi.fn();
    const res = listener({ t: 'UNKNOWN_CMD' }, {}, sendResponse);
    expect(res).toBe(false);
    expect(sendResponse).not.toHaveBeenCalled();
  });

  it('catches AppError and always calls sendResponse', async () => {
    const listener = safeHandler(UiToBgSchema, () => {
      throw new AppError('CONFLICT', 'Already recording');
    });
    const sendResponse = vi.fn();
    const res = listener({ t: 'STOP' }, {}, sendResponse);
    expect(res).toBe(true);
    await new Promise((r) => setTimeout(r, 10));
    expect(sendResponse).toHaveBeenCalledWith({
      ok: false,
      error: expect.objectContaining({ code: 'CONFLICT' }) as unknown,
    });
  });
});
