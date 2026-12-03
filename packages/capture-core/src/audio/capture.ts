import { AppError, isAppError, toAppError } from '@vinxa/shared';

/**
 * Map browser capture failures to stable AppErrors (docs/04 §2).
 * NotAllowedError → MIC_DENIED; NotFound/NotReadable → MIC_UNAVAILABLE.
 */
export function mapCaptureError(error: unknown): AppError {
  if (isAppError(error)) return error;

  if (typeof DOMException !== 'undefined' && error instanceof DOMException) {
    if (error.name === 'NotAllowedError') {
      return new AppError('MIC_DENIED', error.message || 'Permission denied', { cause: error });
    }
    if (error.name === 'NotFoundError' || error.name === 'NotReadableError') {
      return new AppError('MIC_UNAVAILABLE', error.message || 'No microphone available', {
        cause: error,
      });
    }
    if (error.name === 'AbortError') {
      return new AppError('CAPTURE_FAILED', 'Tab sharing was cancelled', {
        cause: error,
        retryable: false,
      });
    }
  }

  return toAppError(error, 'CAPTURE_FAILED');
}

export interface MicConstraintsOptions {
  deviceId?: string;
}

/** Microphone stream: mono, echo cancellation, noise suppression, AGC. */
export async function getMicStream(options: MicConstraintsOptions = {}): Promise<MediaStream> {
  const audio: MediaTrackConstraints = {
    channelCount: 1,
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
    ...(options.deviceId === undefined ? {} : { deviceId: { exact: options.deviceId } }),
  };

  try {
    return await navigator.mediaDevices.getUserMedia({ audio, video: false });
  } catch (error) {
    throw mapCaptureError(error);
  }
}

export interface TabCapture {
  stream: MediaStream;
  stop: () => void;
}

/**
 * Shared-tab stream. Video is stopped immediately; audio is kept. A missing
 * audio track is a blocking NO_TAB_AUDIO error (never record silence silently).
 */
export async function getTabStream(): Promise<TabCapture> {
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
    for (const track of stream.getVideoTracks()) track.stop();

    if (stream.getAudioTracks().length === 0) {
      for (const track of stream.getTracks()) track.stop();
      throw new AppError(
        'NO_TAB_AUDIO',
        "No tab audio was shared. Tick “Also share tab audio” in the picker.",
      );
    }

    return {
      stream,
      stop: () => {
        for (const track of stream.getTracks()) track.stop();
      },
    };
  } catch (error) {
    throw mapCaptureError(error);
  }
}
