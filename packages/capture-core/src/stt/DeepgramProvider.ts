import { AppError, toAppError } from '@vinxa/shared';
import { FrameRing } from './FrameRing';
import { backoffDelayMs } from './backoff';
import { DEFAULT_LISTEN_CONFIG, buildListenUrl, type ListenConfig } from './buildListenUrl';
import { parseDeepgramMessage } from './deepgramMessages';
import { TypedEmitter } from './TypedEmitter';
import type {
  ProviderEvents,
  SttFinal,
  SttStatus,
  SttWord,
  StreamingProvider,
} from './StreamingProvider';

export interface SocketLike {
  readyState: number;
  bufferedAmount: number;
  send(data: string | ArrayBufferLike): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror: (() => void) | null;
  onclose: ((event: { code: number; reason: string }) => void) | null;
}

const OPEN = 1;
const MAX_RECONNECT_ATTEMPTS = 8;
const MAX_BUFFERED_BYTES = 1_000_000;
const KEEPALIVE_INTERVAL_MS = 3000;
const STOP_TIMEOUT_MS = 5000;

function defaultCreateSocket(url: string, protocols: string[]): SocketLike {
  return new WebSocket(url, protocols) as unknown as SocketLike;
}

export interface DeepgramProviderOptions {
  getToken: () => Promise<string>;
  config?: ListenConfig;
  createSocket?: (url: string, protocols: string[]) => SocketLike;
  backoff?: (attempt: number) => number;
  now?: () => number;
  stopTimeoutMs?: number;
}

/**
 * Deepgram Nova-3 streaming provider (docs/04 §4–5). Owns one WebSocket,
 * refreshes the ephemeral token on reconnect, resends un-acknowledged frames,
 * and keeps the connection alive while paused or idle.
 */
export class DeepgramProvider
  extends TypedEmitter<ProviderEvents>
  implements StreamingProvider
{
  private socket: SocketLike | null = null;
  private status: SttStatus = 'idle';
  private paused = false;
  private stopping = false;
  private offsetMs: number | null = null;
  private lastActivityAt = 0;
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private keepAliveTimer: ReturnType<typeof setInterval> | null = null;
  private stopTimer: ReturnType<typeof setTimeout> | null = null;
  private stopResolve: (() => void) | null = null;

  private readonly frames = new FrameRing(200);
  private readonly config: ListenConfig;
  private readonly now: () => number;
  private readonly backoff: (attempt: number) => number;

  public constructor(private readonly options: DeepgramProviderOptions) {
    super();
    this.config = options.config ?? DEFAULT_LISTEN_CONFIG;
    this.now = options.now ?? (() => Date.now());
    this.backoff = options.backoff ?? ((attempt) => backoffDelayMs(attempt));
  }

  public async start(): Promise<void> {
    this.setStatus('connecting');
    try {
      const token = await this.options.getToken();
      this.open(token);
    } catch (error) {
      const appError = toAppError(error, 'STT_TOKEN_FAILED');
      this.fail(appError);
      throw appError;
    }
  }

  public sendFrame(pcm: Int16Array, sampleIndex: number): void {
    const endMs = (sampleIndex + pcm.length) / 16;
    this.frames.push({ sampleIndex, endMs, pcm });

    if (this.paused) return;
    this.sendPcm(pcm, sampleIndex);
  }

  public pause(): void {
    this.paused = true;
    this.setStatus('paused');
    this.sendControl('KeepAlive');
  }

  public resume(): void {
    this.paused = false;
    this.setStatus('live');
  }

  public stop(): Promise<void> {
    this.stopping = true;
    this.clearKeepAlive();
    this.clearReconnect();
    this.setStatus('closing');

    const socket = this.socket;
    if (socket === null) {
      this.setStatus('closed');
      return Promise.resolve();
    }

    return new Promise<void>((resolve) => {
      this.stopResolve = resolve;

      try {
        this.sendControl('Finalize');
        this.sendControl('CloseStream');
      } catch {
        // Socket may already be closing; the close/timeout path still settles.
      }

      this.stopTimer = setTimeout(() => {
        this.socket?.close();
        this.completeStop();
      }, this.options.stopTimeoutMs ?? STOP_TIMEOUT_MS);
    });
  }

  private open(token: string): void {
    const url = buildListenUrl(this.config);
    const socket = (this.options.createSocket ?? defaultCreateSocket)(url, ['bearer', token]);

    this.socket = socket;
    this.offsetMs = null;
    this.lastActivityAt = this.now();

    socket.onopen = () => {
      this.reconnectAttempt = 0;
      this.setStatus('live');
      this.startKeepAlive();
      this.resendUnacked();
    };
    socket.onmessage = (event) => {
      this.handleMessage(event.data);
    };
    socket.onerror = () => {
      this.emit('error', new AppError('STT_CONNECTION', 'Deepgram WebSocket error'));
    };
    socket.onclose = (event) => {
      this.handleClose(event.code, event.reason);
    };
  }

  private handleMessage(data: unknown): void {
    const message = parseDeepgramMessage(data);
    if (message === null) return;

    if (message.type === 'Results') {
      const alternative = message.channel.alternatives[0];
      if (alternative === undefined) return;

      const words: SttWord[] = alternative.words.map((word) => {
        const startMs = Math.max(0, Math.round(this.absolute(word.start * 1000)));
        const endMs = Math.max(startMs, Math.round(this.absolute(word.end * 1000)));
        return {
          word: word.word,
          startMs,
          endMs,
          confidence: word.confidence,
          ...(word.speaker === undefined ? {} : { speaker: word.speaker }),
        };
      });
      const lastWord = words[words.length - 1];
      const audioEndMs =
        lastWord?.endMs ?? this.absolute((message.start + message.duration) * 1000);

      if (message.is_final === true) {
        this.frames.ack(audioEndMs);
        const frame: SttFinal = {
          text: alternative.transcript,
          words,
          speechFinal: message.speech_final === true,
          audioEndMs,
        };
        this.emit('final', frame);
      } else {
        this.emit('partial', { text: alternative.transcript });
      }
      return;
    }

    if (message.type === 'UtteranceEnd') {
      this.emit('final', {
        text: '',
        words: [],
        speechFinal: true,
        audioEndMs: this.absolute(message.last_word_end * 1000),
      });
    }
  }

  private handleClose(code: number, reason: string): void {
    this.clearKeepAlive();
    this.socket = null;

    if (this.stopping) {
      this.completeStop();
      return;
    }
    if (this.status === 'failed' || this.status === 'closed') return;

    this.setStatus('reconnecting');
    this.scheduleReconnect(reason.length > 0 ? reason : `close code ${code}`);
  }

  private scheduleReconnect(reason: string): void {
    if (this.reconnectAttempt >= MAX_RECONNECT_ATTEMPTS) {
      this.fail(
        new AppError(
          'STT_CONNECTION',
          `Reconnect failed after ${MAX_RECONNECT_ATTEMPTS} attempts: ${reason}`,
        ),
      );
      return;
    }

    const delay = this.backoff(this.reconnectAttempt);
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.reconnect();
    }, delay);
  }

  private async reconnect(): Promise<void> {
    try {
      const token = await this.options.getToken();
      this.open(token);
    } catch (error) {
      const appError = toAppError(error, 'STT_TOKEN_FAILED');
      this.emit('error', appError);
      this.scheduleReconnect(appError.message);
    }
  }

  private sendPcm(pcm: Int16Array, sampleIndex: number): void {
    const socket = this.socket;
    if (socket === null || socket.readyState !== OPEN) return;
    if (socket.bufferedAmount > MAX_BUFFERED_BYTES) return;

    if (this.offsetMs === null) this.offsetMs = sampleIndex / 16;
    socket.send(pcm.buffer);
    this.lastActivityAt = this.now();
  }

  private resendUnacked(): void {
    for (const frame of this.frames.unacked()) {
      this.sendPcm(frame.pcm, frame.sampleIndex);
    }
  }

  private startKeepAlive(): void {
    this.clearKeepAlive();
    this.keepAliveTimer = setInterval(() => {
      if (this.socket === null) return;
      if (this.paused || this.now() - this.lastActivityAt >= KEEPALIVE_INTERVAL_MS) {
        this.sendControl('KeepAlive');
      }
    }, KEEPALIVE_INTERVAL_MS);
  }

  private sendControl(type: 'KeepAlive' | 'Finalize' | 'CloseStream'): void {
    const socket = this.socket;
    if (socket === null || socket.readyState !== OPEN) return;

    try {
      socket.send(JSON.stringify({ type }));
    } catch {
      // Control frames are best-effort; close handling recovers.
    }
  }

  private absolute(localMs: number): number {
    return (this.offsetMs ?? 0) + localMs;
  }

  private setStatus(status: SttStatus): void {
    this.status = status;
    this.emit('status', status);
  }

  private fail(error: AppError): void {
    this.clearKeepAlive();
    this.clearReconnect();
    this.setStatus('failed');
    this.emit('error', error);
  }

  private completeStop(): void {
    if (this.stopTimer !== null) {
      clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    this.setStatus('closed');
    const resolve = this.stopResolve;
    this.stopResolve = null;
    resolve?.();
  }

  private clearKeepAlive(): void {
    if (this.keepAliveTimer !== null) {
      clearInterval(this.keepAliveTimer);
      this.keepAliveTimer = null;
    }
  }

  private clearReconnect(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
}
