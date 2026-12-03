import { describe, expect, it, vi } from 'vitest';
import { RecorderSession } from './RecorderSession';

function setup() {
  let now = 1000;
  const states: string[] = [];
  const finalizeMeeting = vi.fn(() => Promise.resolve());
  const drain = vi.fn(() => Promise.resolve());
  const size = vi.fn(() => Promise.resolve(0));
  const backend = {
    pause: vi.fn(),
    resume: vi.fn(),
    stop: vi.fn(() => Promise.resolve()),
  };

  const session = new RecorderSession({
    meetingId: '11111111-1111-4111-8111-111111111111',
    startBackend: () => Promise.resolve(backend),
    outbox: { drain, size },
    finalizeMeeting,
    onState: (state) => states.push(state.phase),
    now: () => now,
  });

  return {
    session,
    states,
    backend,
    finalizeMeeting,
    drain,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

describe('RecorderSession', () => {
  it('runs idle → starting → recording → stopped', async () => {
    const { session, states } = setup();
    await session.start();
    expect(states).toEqual(['starting', 'recording']);

    await session.stop();
    expect(states).toEqual(['starting', 'recording', 'stopping', 'stopped']);
  });

  it('tracks elapsed time excluding pauses', async () => {
    const { session, advance } = setup();
    await session.start();
    advance(5000);
    session.pause();
    expect(session.elapsedMs()).toBe(5000);
    advance(3000);
    session.resume();
    advance(2000);
    expect(session.elapsedMs()).toBe(7000);
  });

  it('drains the outbox and finalizes with the duration on stop', async () => {
    const { session, advance, drain, finalizeMeeting, backend } = setup();
    await session.start();
    advance(65_000);
    await session.stop();

    expect(backend.stop).toHaveBeenCalledTimes(1);
    expect(drain).toHaveBeenCalledTimes(1);
    expect(finalizeMeeting).toHaveBeenCalledWith(65_000);
  });

  it('ignores duplicate start/stop calls', async () => {
    const { session } = setup();
    await session.start();
    await session.start();
    await session.stop();
    await session.stop();
    expect(session.getPhase()).toBe('stopped');
  });
});
