import type { Source } from '@vinxa/shared';

export function LevelMeters({ levels }: { levels: Record<Source, number> }) {
  return (
    <div className="flex items-center gap-3">
      <Meter label="Mic" value={levels.mic} />
      <Meter label="Tab" value={levels.tab} />
    </div>
  );
}

function Meter({ label, value }: { label: string; value: number }) {
  return (
    <span className="flex items-center gap-1.5" title={`${label} level`}>
      <span className="text-[10px] uppercase tracking-wide text-muted">{label}</span>
      <span className="h-1.5 w-12 overflow-hidden rounded-pill bg-surface2" aria-hidden="true">
        <span
          className="block h-full rounded-pill bg-accent transition-[width] duration-100"
          style={{ width: `${Math.round(Math.min(1, value) * 100)}%` }}
        />
      </span>
    </span>
  );
}
