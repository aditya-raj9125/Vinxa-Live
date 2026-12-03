import { NextResponse } from 'next/server';
import { z } from 'zod';
import { toAppError } from '@vinxa/shared';
import { withApi } from '@/lib/api/withApi';
import { sanitizeSearchSnippet } from '@/lib/search/sanitize-snippet';

export const runtime = 'nodejs';

const SearchQuerySchema = z.object({
  q: z.string().trim().min(1).max(200),
});

export const GET = withApi({ auth: 'required', query: SearchQuerySchema }, async (_req, context) => {
  const { data, error } = await context.supabase.rpc('search_notes', {
    q: context.query.q,
    max_results: 30,
  });
  if (error !== null) throw toAppError(error, 'DB_ERROR');

  const results = (data ?? []).map((row) => ({
    ...row,
    snippet: sanitizeSearchSnippet(row.snippet),
  }));

  return NextResponse.json({ results });
});
