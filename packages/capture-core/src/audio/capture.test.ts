import { describe, expect, it } from 'vitest';
import { AppError } from '@vinxa/shared';
import { mapCaptureError } from './capture';

describe('mapCaptureError', () => {
  it('maps NotAllowedError to MIC_DENIED', () => {
    const error = mapCaptureError(new DOMException('denied', 'NotAllowedError'));
    expect(error.code).toBe('MIC_DENIED');
  });

  it('maps NotFoundError and NotReadableError to MIC_UNAVAILABLE', () => {
    expect(mapCaptureError(new DOMException('missing', 'NotFoundError')).code).toBe(
      'MIC_UNAVAILABLE',
    );
    expect(mapCaptureError(new DOMException('busy', 'NotReadableError')).code).toBe(
      'MIC_UNAVAILABLE',
    );
  });

  it('maps AbortError to a non-retryable CAPTURE_FAILED', () => {
    const error = mapCaptureError(new DOMException('cancelled', 'AbortError'));
    expect(error.code).toBe('CAPTURE_FAILED');
    expect(error.retryable).toBe(false);
  });

  it('preserves AppErrors and wraps unknowns', () => {
    const original = new AppError('NO_TAB_AUDIO', 'no audio');
    expect(mapCaptureError(original)).toBe(original);
    expect(mapCaptureError(new Error('boom')).code).toBe('CAPTURE_FAILED');
  });
});
