'use client';

import { useCallback, useEffect, useState } from 'react';
import type { JobKind, JobRow } from '@vinxa/shared';
import { createClient } from '@/lib/supabase/browser';

const JOB_ORDER: JobKind[] = ['refine', 'summarize', 'title'];

export function useProcessingPipeline(meetingId: string, initialStatus: string) {
  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [running, setRunning] = useState(false);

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
      return res.ok;
    },
    [loadJobs, meetingId],
  );

  const runPipeline = useCallback(async () => {
    if (running) return;
    setRunning(true);
    try {
      const current = await loadJobs();
      for (const kind of JOB_ORDER) {
        const row = current.find((j) => j.kind === kind);
        if (row?.status === 'done') continue;
        const ok = await runJob(kind);
        if (!ok && kind === 'summarize') break;
      }
    } finally {
      setRunning(false);
    }
  }, [loadJobs, runJob, running]);

  useEffect(() => {
    void loadJobs();
    if (initialStatus === 'processing') {
      void runPipeline();
    }
  }, [initialStatus, loadJobs, runPipeline]);

  return { jobs, running, runPipeline, retryJob: runJob, refreshJobs: loadJobs };
}
