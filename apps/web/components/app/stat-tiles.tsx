import { formatDuration } from '@vinxa/shared';

export interface StatTilesProps {
  meetings: number;
  totalMs: number;
  openActions: number;
}

const TILES = [
  { key: 'meetings', label: 'Meetings', hint: 'Across this workspace' },
  { key: 'hours', label: 'Recorded time', hint: 'All sessions' },
  { key: 'actions', label: 'Open actions', hint: 'From generated notes' },
] as const;

export function StatTiles({ meetings, totalMs, openActions }: StatTilesProps) {
  const values: Record<(typeof TILES)[number]['key'], string> = {
    meetings: String(meetings),
    hours: formatDuration(totalMs),
    actions: String(openActions),
  };

  return (
    <dl className="grid gap-3 sm:grid-cols-3">
      {TILES.map((tile) => (
        <div key={tile.key} className="rounded-lg border border-line bg-surface p-5">
          <dt className="text-sm text-muted">{tile.label}</dt>
          <dd className="mt-1 font-display text-2xl font-bold tracking-tight">{values[tile.key]}</dd>
          <p className="mt-1 text-xs text-muted">{tile.hint}</p>
        </div>
      ))}
    </dl>
  );
}
