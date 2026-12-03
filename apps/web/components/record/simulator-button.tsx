'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@vinxa/ui';
import { startSimulator } from '@/lib/simulator/simulator';

export function SimulatorButton() {
  const [pending, setPending] = useState(false);
  const router = useRouter();

  async function play(): Promise<void> {
    setPending(true);
    const result = await startSimulator(2);
    setPending(false);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    toast.success(result.message);
    router.push('/app');
  }

  return (
    <Button variant="outline" onClick={() => void play()} loading={pending}>
      Play sample meeting
    </Button>
  );
}
