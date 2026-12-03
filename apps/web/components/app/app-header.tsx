'use client';

import Link from 'next/link';
import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CommandPalette, Keycap, Logo, RecPill, ThemeToggle } from '@vinxa/ui';
import { useRecorderStore } from '@/lib/stores/useRecorderStore';
import { AvatarMenu } from './avatar-menu';
import { ExtensionStatusChip } from './extension-status-chip';

export function AppHeader({ email }: { email: string }) {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const phase = useRecorderStore((state) => state.phase);
  const elapsedMs = useRecorderStore((state) => state.elapsedMs);
  const recording = phase === 'recording' || phase === 'paused';

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-[color-mix(in_srgb,var(--bg)_88%,transparent)] backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/app" aria-label="Vinxa Live dashboard">
          <Logo />
        </Link>

        <div className="flex items-center gap-2">
          {recording ? (
            <RecPill className="hidden sm:inline-flex" elapsedMs={elapsedMs} paused={phase === 'paused'} />
          ) : null}
          <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className="inline-flex h-9 items-center gap-2 rounded-pill border border-line bg-surface2 px-3 text-sm text-muted transition-colors hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
          aria-label="Open search and command palette"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Search</span>
          <span className="hidden md:inline-flex">
            <Keycap>⌘K</Keycap>
          </span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <ExtensionStatusChip />
          <ThemeToggle />
          <AvatarMenu email={email} />
        </div>
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen}>
        <div className="space-y-1 p-1 text-sm">
          <Link
            href="/app/search"
            onClick={() => setPaletteOpen(false)}
            className="flex items-center justify-between rounded px-3 py-2 text-fg hover:bg-surface2"
          >
            <span>Search all meeting transcripts &amp; notes</span>
            <span className="font-mono text-xs text-muted">/app/search</span>
          </Link>
          <Link
            href="/app/record"
            onClick={() => setPaletteOpen(false)}
            className="flex items-center justify-between rounded px-3 py-2 text-fg hover:bg-surface2"
          >
            <span>Start new recording</span>
            <span className="font-mono text-xs text-muted">/app/record</span>
          </Link>
          <Link
            href="/app/settings"
            onClick={() => setPaletteOpen(false)}
            className="flex items-center justify-between rounded px-3 py-2 text-fg hover:bg-surface2"
          >
            <span>Settings &amp; hotkeys</span>
            <span className="font-mono text-xs text-muted">/app/settings</span>
          </Link>
        </div>
      </CommandPalette>
    </header>
  );
}
