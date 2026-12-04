'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { JobKind, JobRow } from '@vinxa/shared';
import { createClient } from '@/lib/supabase/browser';

const JOB_ORDER: JobKind[] = ['refine', 'summarize', 'title'];

export function useProcessingPipeline(
  meetingId: string,
  initialStatus: string,
  onJobComplete?: (kind: JobKind) => void | Promise<void>,
) {
  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [running, setRunning] = useState(false);
  const runningRef = useRef(false);
  const autoStartedRef = useRef(false);
  const onJobCompleteRef = useRef(onJobComplete);
  onJobCompleteRef.current = onJobComplete;

  const loadJobs = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from('jobs')
      .select('*')
      .eq('meeting_id', meetingId)
      .order('created_at', { ascending: true });
    if (data) setJobs(data);
    return data ?? [];
  }, [meetingId]);

  const runJob = useCallback(
    async (kind: JobKind) => {
      const res = await fetch(`/api/meetings/${meetingId}/jobs/${kind}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      });
      await loadJobs();
      if (res.ok) {
        await onJobCompleteRef.current?.(kind);
      }
      return res.ok;
    },
    [loadJobs, meetingId],
  );

  const runPipeline = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    setRunning(true);
    try {
      const current = await loadJobs();
      for (const kind of JOB_ORDER) {
        const row = current.find((j) => j.kind === kind);
        if (row?.status === 'done' || row?.status === 'skipped') continue;
        const ok = await runJob(kind);
        if (!ok && kind === 'summarize') break;
      }
    } finally {
      runningRef.current = false;
      setRunning(false);
    }
  }, [loadJobs, runJob]);

  useEffect(() => {
    void loadJobs();
    if (initialStatus === 'processing' && !autoStartedRef.current) {
      autoStartedRef.current = true;
      void runPipeline();
    }
  }, [initialStatus, loadJobs, runPipeline]);

  return { jobs, running, runPipeline, retryJob: runJob, refreshJobs: loadJobs };
}
