'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@vinxa/ui';
import { seedDemoMeetingsAction } from '@/lib/actions/dev';

export function SeedClient() {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const router = useRouter();

  function seed(): void {
    setMessage(null);
    startTransition(async () => {
      const result = await seedDemoMeetingsAction();
      if (!result.ok) {
        setMessage(result.message);
        toast.error(result.message);
        return;
      }
      toast.success('Sample meetings created');
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      <Button onClick={seed} loading={pending}>
        Create 3 sample meetings
      </Button>
      <div aria-live="polite">
        {message ? (
          <p role="alert" className="text-sm text-rec">
            {message}
          </p>
        ) : null}
      </div>
    </div>
  );
}
