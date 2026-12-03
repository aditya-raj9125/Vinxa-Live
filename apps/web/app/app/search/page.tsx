'use client';

import { useState } from 'react';
import Link from 'next/link';
import { formatTimestamp } from '@vinxa/shared';
import { Button, Input } from '@vinxa/ui';

interface SearchResultItem {
  meeting_id: string;
  meeting_title: string;
  segment_id: string;
  speaker_name: string | null;
  start_ms: number;
  snippet: string;
}

export default function SearchPage() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  async function runSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setLoading(true);
    setSearched(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
      if (res.ok) {
        const data = (await res.json()) as { results?: SearchResultItem[] };
        setResults(data.results ?? []);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="font-display text-3xl font-bold tracking-tight">Search notes</h1>
        <p className="mt-1 text-sm text-muted">
          Full-text search across all your meeting transcripts and summaries.
        </p>
      </header>

      <form onSubmit={(e) => void runSearch(e)} className="flex gap-2">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search decisions, topics, or spoken words…"
          aria-label="Search meetings"
        />
        <Button type="submit" loading={loading}>
          Search
        </Button>
      </form>

      {searched && !loading && results.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line bg-surface px-4 py-10 text-center text-sm text-muted">
          No matching segments found for &ldquo;{query}&rdquo;.
        </p>
      ) : null}

      <ul className="space-y-3">
        {results.map((item) => (
          <li key={item.segment_id}>
            <Link
              href={`/app/meetings/${item.meeting_id}?t=${item.start_ms}`}
              className="block rounded-lg border border-line bg-surface p-4 transition-colors hover:border-accent"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                <span className="font-medium text-fg">{item.meeting_title}</span>
                <span className="font-mono">
                  {item.speaker_name ?? 'Speaker'} · {formatTimestamp(item.start_ms)}
                </span>
              </div>
              <p
                className="mt-1.5 text-sm text-muted [&_mark]:rounded [&_mark]:bg-accent [&_mark]:px-1 [&_mark]:text-white"
                dangerouslySetInnerHTML={{ __html: item.snippet }}
              />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
