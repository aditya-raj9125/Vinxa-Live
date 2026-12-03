import { AppError, toAppError, type Source } from '@vinxa/shared';
import { PART_DURATION_MS, samplesToMs } from './partRotation';

export interface AudioGraphOptions {
  /** Public URL of the bundled worklet, e.g. `/worklets/pcm16-framer.js`. */
  workletUrl: string;
  onFrame: (source: Source, pcm: Int16Array, sampleIndex: number) => void;
  onLevel: (source: Source, level: number) => void;
  onPart: (source: Source, part: number, blob: Blob, startMs: number, durationMs: number) => void;
  onSilence: (source: Source, silent: boolean) => void;
  onError: (error: AppError) => void;
}

interface SourceState {
  stream: MediaStream;
  context: AudioContext;
  sourceNode: MediaStreamAudioSourceNode;
  gain: GainNode;
  analyser: AnalyserNode;
  worklet: AudioWorkletNode;
  recorder: MediaRecorder;
  recorderDest: MediaStreamAudioDestinationNode;
  playbackSource: MediaStreamAudioSourceNode | null;
  chunks: Blob[];
  part: number;
  partStartSample: number;
  samples: number;
  partTimer: ReturnType<typeof setTimeout> | null;
  levelTimer: ReturnType<typeof setInterval> | null;
  paused: boolean;
  active: boolean;
  silentSince: number | null;
  silenceReported: boolean;
}

const SILENCE_RMS = 0.002;
const SILENCE_AFTER_MS = 8000;
const LEVEL_INTERVAL_MS = 100;

/**
 * Per-source audio graph (docs/04 §1–3): 16 kHz STT context + worklet framing,
 * a separate 48 kHz playback context for tab audio, opus recording with 5-min
 * parts, pause via GainNode(0), 10 Hz levels and an 8 s silence warning.
 */
export class AudioGraph {
  private readonly sources = new Map<Source, SourceState>();
  private playback: AudioContext | null = null;

  public constructor(private readonly options: AudioGraphOptions) {}

  public async attach(source: Source, stream: MediaStream): Promise<void> {
    try {
      const context = new AudioContext({ sampleRate: 16_000 });
      await context.audioWorklet.addModule(this.options.workletUrl);

      const sourceNode = context.createMediaStreamSource(stream);
      const gain = context.createGain();
      gain.gain.value = 1;
      const analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      const worklet = new AudioWorkletNode(context, 'pcm16-framer');
      const mute = context.createGain();
      mute.gain.value = 0;
      const recorderDest = context.createMediaStreamDestination();

      sourceNode.connect(gain);
      gain.connect(analyser);
      analyser.connect(worklet);
      worklet.connect(mute);
      mute.connect(context.destination);
      analyser.connect(recorderDest);

      const recorder = createRecorder(recorderDest.stream);
      const state: SourceState = {
        stream,
        context,
        sourceNode,
        gain,
        analyser,
        worklet,
        recorder,
        recorderDest,
        playbackSource: null,
        chunks: [],
        part: 1,
        partStartSample: 0,
        samples: 0,
        partTimer: null,
        levelTimer: null,
        paused: false,
        active: true,
        silentSince: null,
        silenceReported: false,
      };
      this.sources.set(source, state);

      if (source === 'tab') {
        const playback = this.ensurePlayback();
        const playbackSource = playback.createMediaStreamSource(stream);
        playbackSource.connect(playback.destination);
        state.playbackSource = playbackSource;
      }

      worklet.port.onmessage = (event: MessageEvent) => {
        if (state.paused) return;
        const data = event.data as { pcm?: unknown; sampleIndex?: unknown };
        if (!(data.pcm instanceof ArrayBuffer) || typeof data.sampleIndex !== 'number') {
          this.options.onError(new AppError('CAPTURE_FAILED', 'Malformed audio frame'));
          return;
        }
        const pcm = new Int16Array(data.pcm);
        state.samples = data.sampleIndex + pcm.length;
        this.options.onFrame(source, pcm, data.sampleIndex);
      };

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data.size > 0) state.chunks.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(state.chunks, {
          type: recorder.mimeType.length > 0 ? recorder.mimeType : 'audio/webm',
        });
        const startMs = samplesToMs(state.partStartSample);
        const durationMs = Math.max(0, samplesToMs(state.samples) - startMs);
        state.chunks = [];

        if (blob.size > 0) this.options.onPart(source, state.part, blob, startMs, durationMs);
        state.part += 1;
        state.partStartSample = state.samples;

        if (state.active) {
          try {
            recorder.start();
            this.schedulePartRotation(state);
          } catch (error) {
            this.options.onError(toAppError(error, 'CAPTURE_FAILED'));
          }
        }
      };

      recorder.start();
      this.schedulePartRotation(state);
      state.levelTimer = setInterval(() => {
        this.readLevel(source, state);
      }, LEVEL_INTERVAL_MS);
    } catch (error) {
      const appError = toAppError(error, 'CAPTURE_FAILED');
      this.options.onError(appError);
      throw appError;
    }
  }

  public pause(): void {
    for (const state of this.sources.values()) {
      state.paused = true;
      state.gain.gain.value = 0;
    }
  }

  public resume(): void {
    for (const state of this.sources.values()) {
      state.paused = false;
      state.gain.gain.value = 1;
    }
  }

  public async stop(): Promise<void> {
    const states = [...this.sources.values()];
    this.sources.clear();

    for (const state of states) {
      state.active = false;

      if (state.partTimer !== null) clearTimeout(state.partTimer);
      if (state.levelTimer !== null) clearInterval(state.levelTimer);

      if (state.recorder.state !== 'inactive') {
        await new Promise<void>((resolve) => {
          state.recorder.addEventListener('stop', () => resolve(), { once: true });
          state.recorder.stop();
        });
      }

      state.playbackSource?.disconnect();
      state.worklet.port.onmessage = null;
      state.sourceNode.disconnect();
      state.gain.disconnect();
      state.analyser.disconnect();
      state.worklet.disconnect();
      state.recorderDest.disconnect();

      for (const track of state.stream.getTracks()) track.stop();
      await state.context.close();
    }

    if (this.playback !== null) {
      await this.playback.close();
      this.playback = null;
    }
  }

  private ensurePlayback(): AudioContext {
    if (this.playback === null) {
      this.playback = new AudioContext({ sampleRate: 48_000 });
    }
    if (this.playback.state === 'suspended') {
      void this.playback.resume();
    }
    return this.playback;
  }

  private schedulePartRotation(state: SourceState): void {
    if (state.partTimer !== null) clearTimeout(state.partTimer);
    state.partTimer = setTimeout(() => {
      state.partTimer = null;
      if (state.active && state.recorder.state === 'recording') {
        state.recorder.stop();
      }
    }, PART_DURATION_MS);
  }

  private readLevel(source: Source, state: SourceState): void {
    const data = new Float32Array(state.analyser.fftSize);
    state.analyser.getFloatTimeDomainData(data);

    let sum = 0;
    for (const value of data) sum += value * value;
    const rms = Math.sqrt(sum / data.length);
    this.options.onLevel(source, Math.min(1, rms * 4));

    if (state.paused) return;

    const now = performance.now();
    if (rms < SILENCE_RMS) {
      if (state.silentSince === null) state.silentSince = now;
      if (!state.silenceReported && now - state.silentSince >= SILENCE_AFTER_MS) {
        state.silenceReported = true;
        this.options.onSilence(source, true);
      }
      return;
    }

    state.silentSince = null;
    if (state.silenceReported) {
      state.silenceReported = false;
      this.options.onSilence(source, false);
    }
  }
}

function createRecorder(stream: MediaStream): MediaRecorder {
  try {
    return new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus' });
  } catch {
    // Some browsers reject the explicit mimeType; let the browser pick one.
    return new MediaRecorder(stream);
  }
}
