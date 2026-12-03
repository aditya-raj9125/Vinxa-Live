'use client';

import { useEffect, useRef, useState } from 'react';
import { toAppError } from '@vinxa/shared';
import { getMicStream } from '@vinxa/capture-core';
import { Button } from '@vinxa/ui';

export function DeviceMeter({ deviceId }: { deviceId: string }) {
  const [level, setLevel] = useState(0);
  const [active, setActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cleanup = useRef<(() => void) | null>(null);

  useEffect(
    () => () => {
      cleanup.current?.();
    },
    [],
  );

  async function testMicrophone(): Promise<void> {
    setError(null);
    cleanup.current?.();

    try {
      const stream = await getMicStream(deviceId.length > 0 ? { deviceId } : {});
      const context = new AudioContext();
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

      cleanup.current = () => {
        window.clearInterval(timer);
        for (const track of stream.getTracks()) track.stop();
        source.disconnect();
        void context.close();
        setActive(false);
      };
      setActive(true);
    } catch (caught) {
      setError(toAppError(caught).userMessage);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        <Button type="button" variant="secondary" size="sm" onClick={() => void testMicrophone()}>
          {active ? 'Restart mic test' : 'Test microphone'}
        </Button>
        <div className="h-2 flex-1 overflow-hidden rounded-pill bg-surface2" aria-hidden="true">
          <div
            className="h-full rounded-pill bg-accent transition-[width] duration-100"
            style={{ width: `${Math.round(level * 100)}%` }}
          />
        </div>
      </div>
      {error ? (
        <p role="alert" className="text-xs text-rec">
          {error}
        </p>
      ) : null}
    </div>
  );
}
