import { notFound } from 'next/navigation';
import { AudioLabClient } from './audio-lab-client';

export default function AudioLabPage() {
  if (process.env.NODE_ENV === 'production') notFound();

  return (
    <main id="main" className="mx-auto w-full max-w-3xl space-y-6 px-4 py-12 sm:px-6">
      <header>
        <p className="font-mono text-xs text-muted">DEV ONLY · /dev/audio-lab</p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight">Audio lab</h1>
        <p className="mt-2 text-muted">
          Verifies microphone capture, the PCM16 worklet and shared-tab audio (including that the
          tab stays audible while captured). Close this page to release the devices.
        </p>
      </header>
      <AudioLabClient />
    </main>
  );
}
