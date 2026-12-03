'use client';

import { create } from 'zustand';
import type { RecorderState, Source, SttStatus } from '@vinxa/shared';

export interface RecorderMetrics {
  latencyMs: number | null;
  p50: number | null;
  p95: number | null;
}

export interface RecorderStoreState {
  phase: RecorderState['phase'];
  meetingId: string | null;
  elapsedMs: number;
  levels: Record<Source, number>;
  partials: Record<Source, string>;
  stt: Record<Source, SttStatus>;
  unsynced: number;
  metrics: RecorderMetrics;
  error: string | null;
  setPhase: (phase: RecorderState['phase']) => void;
  setMeetingId: (meetingId: string | null) => void;
  setElapsedMs: (elapsedMs: number) => void;
  setLevel: (source: Source, level: number) => void;
  setPartial: (source: Source, text: string) => void;
  setStt: (source: Source, status: SttStatus) => void;
  setUnsynced: (unsynced: number) => void;
  setMetrics: (metrics: RecorderMetrics) => void;
  setError: (error: string | null) => void;
  reset: () => void;
}

const initialState = {
  phase: 'idle' as const,
  meetingId: null,
  elapsedMs: 0,
  levels: { mic: 0, tab: 0 },
  partials: { mic: '', tab: '' },
  stt: {
    mic: { state: 'idle', retries: 0 },
    tab: { state: 'idle', retries: 0 },
  } as Record<Source, SttStatus>,
  unsynced: 0,
  metrics: { latencyMs: null, p50: null, p95: null } as RecorderMetrics,
  error: null,
};

/** Thin UI adapter; all recording logic lives in capture-core/web controller. */
export const useRecorderStore = create<RecorderStoreState>((set) => ({
  ...initialState,
  setPhase: (phase) => set({ phase }),
  setMeetingId: (meetingId) => set({ meetingId }),
  setElapsedMs: (elapsedMs) => set({ elapsedMs }),
  setLevel: (source, level) =>
    set((state) => ({ levels: { ...state.levels, [source]: level } })),
  setPartial: (source, text) =>
    set((state) => ({ partials: { ...state.partials, [source]: text } })),
  setStt: (source, status) =>
    set((state) => ({ stt: { ...state.stt, [source]: status } })),
  setUnsynced: (unsynced) => set({ unsynced }),
  setMetrics: (metrics) => set({ metrics }),
  setError: (error) => set({ error }),
  reset: () => set({ ...initialState }),
}));
