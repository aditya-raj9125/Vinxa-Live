'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@vinxa/ui';
import { deleteMeetingAction } from '@/lib/actions/meetings';

export interface DeleteMeetingDialogProps {
  meetingId: string;
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DeleteMeetingDialog({
  meetingId,
  title,
  open,
  onOpenChange,
}: DeleteMeetingDialogProps) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  function handleDelete(): void {
    setError(null);
    startTransition(async () => {
      const result = await deleteMeetingAction({ id: meetingId });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      toast.success('Meeting deleted');
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete this meeting?</DialogTitle>
          <DialogDescription>
            “{title}” and its transcript will be removed. In this build step the audio objects and
            deletion receipt arrive with the Phase 4 pipeline.
          </DialogDescription>
        </DialogHeader>

        {error ? (
          <p role="alert" className="mt-3 text-sm text-rec">
            {error}
          </p>
        ) : null}

        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={handleDelete} loading={pending}>
            Delete meeting
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
