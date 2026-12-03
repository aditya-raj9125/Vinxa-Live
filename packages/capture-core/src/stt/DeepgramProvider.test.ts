import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '@vinxa/shared';
import { DeepgramProvider, type SocketLike } from './DeepgramProvider';
import type { SttFinal, SttStatus } from './StreamingProvider';

class FakeSocket implements SocketLike {
  public readyState = 1;
  public bufferedAmount = 0;
  public sent: (string | ArrayBufferLike)[] = [];
  public onopen: (() => void) | null = null;
  public onmessage: ((event: { data: unknown }) => void) | null = null;
  public onerror: (() => void) | null = null;
  public onclose: ((event: { code: number; reason: string }) => void) | null = null;
  public url = '';
  public protocols: string[] = [];

  public send(data: string | ArrayBufferLike): void {
    this.sent.push(data);
  }

  public close(): void {
    this.readyState = 3;
    this.onclose?.({ code: 1000, reason: 'closed' });
  }

  public open(): void {
    this.onopen?.();
  }

  public message(payload: unknown): void {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }

  public drop(): void {
    this.readyState = 3;
    this.onclose?.({ code: 1006, reason: 'network' });
  }
}

function results(options: {
  final: boolean;
  speechFinal?: boolean;
  text?: string;
  wordStart?: number;
  wordEnd?: number;
}) {
  return {
    type: 'Results',
    is_final: options.final,
    speech_final: options.speechFinal ?? false,
    start: 0,
    duration: 1,
    channel: {
      alternatives: [
        {
          transcript: options.text ?? 'hello',
          confidence: 0.9,
          words: [
            {
              word: options.text ?? 'hello',
              start: options.wordStart ?? 0.5,
              end: options.wordEnd ?? 1,
              confidence: 0.9,
              speaker: 0,
            },
          ],
        },
      ],
    },
  };
}

function setup(token = 'token') {
  const sockets: FakeSocket[] = [];
  const getToken = vi.fn(() => Promise.resolve(token));
  const provider = new DeepgramProvider({
    getToken,
    createSocket: (url, protocols) => {
      const socket = new FakeSocket();
      socket.url = url;
      socket.protocols = protocols;
      sockets.push(socket);
      return socket;
    },
    backoff: () => 1000,
  });
  const statuses: SttStatus[] = [];
  provider.on('status', (status) => statuses.push(status));
  return { provider, sockets, getToken, statuses };
}

describe('DeepgramProvider', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('connects with the bearer subprotocol and verified params', async () => {
    const { provider, sockets, getToken } = setup();
    await provider.start();

    expect(getToken).toHaveBeenCalledTimes(1);
    expect(sockets[0]?.protocols).toEqual(['bearer', 'token']);
    expect(sockets[0]?.url).toContain('model=nova-3');
    expect(sockets[0]?.url).toContain('encoding=linear16');
    expect(sockets[0]?.url).toContain('sample_rate=16000');
  });

  it('maps partial and final results onto the absolute timeline', async () => {
    const { provider, sockets } = setup();
    await provider.start();
    const socket = sockets[0];
    if (socket === undefined) throw new Error('expected socket');

    const partials: string[] = [];
    const finals: SttFinal[] = [];
    provider.on('partial', (payload) => partials.push(payload.text));
    provider.on('final', (payload) => finals.push(payload));

    socket.open();
    provider.sendFrame(new Int16Array(1600), 16_000); // 1 s offset

    socket.message(results({ final: false, text: 'hel' }));
    expect(partials).toEqual(['hel']);

    socket.message(
      results({ final: true, speechFinal: true, wordStart: 0.5, wordEnd: 1.5 }),
    );
    expect(finals).toHaveLength(1);
    expect(finals[0]?.speechFinal).toBe(true);
    expect(finals[0]?.words[0]?.startMs).toBe(1500);
    expect(finals[0]?.words[0]?.endMs).toBe(2500);
  });

  it('reconnects with a fresh token, resends unacked frames and keeps the offset', async () => {
    vi.useFakeTimers();
    const { provider, sockets, getToken, statuses } = setup();
    await provider.start();

    const first = sockets[0];
    if (first === undefined) throw new Error('expected first socket');
    first.open();
    provider.sendFrame(new Int16Array(1600), 16_000);
    first.drop();
    expect(statuses).toContain('reconnecting');

    await vi.advanceTimersByTimeAsync(1000);
    expect(getToken).toHaveBeenCalledTimes(2);

    const second = sockets[1];
    if (second === undefined) throw new Error('expected reconnect socket');
    second.open();
    expect(second.sent.length).toBeGreaterThan(0);

    const finals: SttFinal[] = [];
    provider.on('final', (payload) => finals.push(payload));
    second.message(results({ final: true, wordStart: 0, wordEnd: 0.5 }));
    expect(finals[0]?.words[0]?.endMs).toBe(1500);
  });

  it('emits STT_TOKEN_FAILED when minting the token fails', async () => {
    const provider = new DeepgramProvider({
      getToken: () => Promise.reject(new Error('no token')),
      createSocket: () => new FakeSocket(),
    });
    const errors: AppError[] = [];
    provider.on('error', (error) => errors.push(error));

    await expect(provider.start()).rejects.toBeInstanceOf(AppError);
    expect(errors[0]?.code).toBe('STT_TOKEN_FAILED');
  });

  it('sends KeepAlive while paused or idle', async () => {
    vi.useFakeTimers();
    const { provider, sockets } = setup();
    await provider.start();
    const socket = sockets[0];
    if (socket === undefined) throw new Error('expected socket');
    socket.open();

    await vi.advanceTimersByTimeAsync(3000);
    expect(socket.sent.some((entry) => typeof entry === 'string' && entry.includes('KeepAlive'))).toBe(
      true,
    );

    provider.pause();
    const before = socket.sent.length;
    await vi.advanceTimersByTimeAsync(3000);
    expect(
      socket.sent.slice(before).some((entry) => typeof entry === 'string' && entry.includes('KeepAlive')),
    ).toBe(true);
  });

  it('sends Finalize + CloseStream and resolves stop on close', async () => {
    const { provider, sockets, statuses } = setup();
    await provider.start();
    const socket = sockets[0];
    if (socket === undefined) throw new Error('expected socket');
    socket.open();

    const stopping = provider.stop();
    expect(
      socket.sent.some((entry) => typeof entry === 'string' && entry.includes('Finalize')),
    ).toBe(true);
    expect(
      socket.sent.some((entry) => typeof entry === 'string' && entry.includes('CloseStream')),
    ).toBe(true);

    socket.close();
    await expect(stopping).resolves.toBeUndefined();
    expect(statuses).toContain('closed');
  });
});
