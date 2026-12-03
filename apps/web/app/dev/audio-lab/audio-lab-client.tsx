'use client';

import { useEffect, useRef, useState } from 'react';
import { toAppError } from '@vinxa/shared';
import { getMicStream, getTabStream } from '@vinxa/capture-core';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from '@vinxa/ui';

type Cleanup = () => void;

export function AudioLabClient() {
  const [micLevel, setMicLevel] = useState(0);
  const [tabLevel, setTabLevel] = useState(0);
  const [frames, setFrames] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cleanups = useRef<Cleanup[]>([]);

  useEffect(
    () => () => {
      for (const cleanup of cleanups.current) cleanup();
      cleanups.current = [];
    },
    [],
  );

  async function startMic(): Promise<void> {
    setError(null);
    try {
      const stream = await getMicStream();
      const context = new AudioContext({ sampleRate: 16_000 });
      await context.audioWorklet.addModule('/worklets/pcm16-framer.js');

      const source = context.createMediaStreamSource(stream);
      const worklet = new AudioWorkletNode(context, 'pcm16-framer');
      const mute = context.createGain();
      mute.gain.value = 0;
      source.connect(worklet);
      worklet.connect(mute);
      mute.connect(context.destination);

      worklet.port.onmessage = () => setFrames((count) => count + 1);
      const stopMeter = meter(stream, context, setMicLevel);

      cleanups.current.push(stopMeter, () => {
        for (const track of stream.getTracks()) track.stop();
        void context.close();
      });
      setMessage('Microphone live — the frame counter should rise and the meter should move.');
    } catch (caught) {
      setError(toAppError(caught).userMessage);
    }
  }

  async function startTab(): Promise<void> {
    setError(null);
    try {
      const tab = await getTabStream();
      const context = new AudioContext({ sampleRate: 48_000 });
      const source = context.createMediaStreamSource(tab.stream);

      // Keep the captured tab audible to the user while recording.
      source.connect(context.destination);
      const stopMeter = meter(tab.stream, context, setTabLevel);

      cleanups.current.push(stopMeter, tab.stop, () => {
        void context.close();
      });
      setMessage('Tab shared — it should still be audible, and the tab meter should move.');
    } catch (caught) {
      setError(toAppError(caught).userMessage);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Microphone</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <LevelBar level={micLevel} label="Mic level" />
            <p className="font-mono text-xs text-muted">worklet frames: {frames}</p>
            <Button onClick={() => void startMic()} variant="secondary">
              Enable microphone
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Shared tab</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <LevelBar level={tabLevel} label="Tab level" />
            <p className="text-xs text-muted">
              Choose a tab and tick “Also share tab audio”; playback must stay audible.
            </p>
            <Button onClick={() => void startTab()} variant="secondary">
              Share a tab
            </Button>
          </CardContent>
        </Card>
      </div>

      <div aria-live="polite" className="space-y-2">
        {message ? <Badge variant="success">{message}</Badge> : null}
        {error ? (
          <p role="alert" className="text-sm text-rec">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function LevelBar({ level, label }: { level: number; label: string }) {
  return (
    <div>
      <div className="mb-1 text-xs text-muted">{label}</div>
      <div className="h-2 overflow-hidden rounded-pill bg-surface2" aria-hidden="true">
        <div
          className="h-full rounded-pill bg-accent transition-[width] duration-100"
          style={{ width: `${Math.round(level * 100)}%` }}
        />
      </div>
    </div>
  );
}

function meter(
  stream: MediaStream,
  context: AudioContext,
  setLevel: (value: number) => void,
): Cleanup {
  const source = context.createMediaStreamSource(stream);
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  source.connect(analyser);

  const data = new Float32Array(analyser.fftSize);
  const timer = window.setInterval(() => {
    analyser.getFloatTimeDomainData(data);
    let sum = 0;
    for (const value of data) sum += value * value;
    setLevel(Math.min(1, Math.sqrt(sum / data.length) * 4));
  }, 100);

  return () => {
    window.clearInterval(timer);
    source.disconnect();
  };
}
