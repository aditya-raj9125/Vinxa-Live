'use client';

import { useState, useTransition, type KeyboardEvent } from 'react';
import { toast } from 'sonner';
import {
  LANGUAGE_LABELS,
  LanguageSchema,
  LIMITS,
  type Language,
} from '@vinxa/shared';
import { Button, Input, Keycap, Label, Switch, ThemeToggle } from '@vinxa/ui';
import { updateSettingsAction } from '@/lib/actions/settings';

export interface SettingsFormProps {
  initial: {
    language: Language;
    keyterms: string[];
    quickStart: boolean;
  };
}

export function SettingsForm({ initial }: SettingsFormProps) {
  const [language, setLanguage] = useState<Language>(initial.language);
  const [keyterms, setKeyterms] = useState<string[]>(initial.keyterms);
  const [quickStart, setQuickStart] = useState(initial.quickStart);
  const [term, setTerm] = useState('');
  const [pending, startTransition] = useTransition();

  function addTerm(): void {
    const value = term.trim();
    if (value.length === 0) return;
    if (keyterms.includes(value)) {
      setTerm('');
      return;
    }
    if (keyterms.length >= LIMITS.keytermsMax) {
      toast.error(`Glossary is limited to ${LIMITS.keytermsMax} terms.`);
      return;
    }
    setKeyterms((current) => [...current, value]);
    setTerm('');
  }

  function onTermKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      addTerm();
    }
  }

  function save(): void {
    startTransition(async () => {
      const result = await updateSettingsAction({
        language,
        keyterms,
        quick_start: quickStart,
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success('Settings saved');
    });
  }

  return (
    <div className="space-y-4">
      <section className="rounded-lg border border-line bg-surface p-5">
        <h2 className="font-display text-lg font-bold">Language</h2>
        <p className="mt-1 text-sm text-muted">
          Used for live transcription and note generation. Hinglish lets the model switch between
          Hindi and English mid-sentence.
        </p>
        <div className="mt-3 max-w-xs">
          <Label htmlFor="language" className="sr-only">
            Language
          </Label>
          <select
            id="language"
            value={language}
            onChange={(event) => {
              const parsed = LanguageSchema.safeParse(event.target.value);
              if (parsed.success) setLanguage(parsed.data);
            }}
            className="h-10 w-full rounded border border-line bg-surface px-3 text-sm text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
          >
            {Object.entries(LANGUAGE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </section>

      <section className="rounded-lg border border-line bg-surface p-5">
        <h2 className="font-display text-lg font-bold">Glossary</h2>
        <p className="mt-1 text-sm text-muted">
          Names, products and acronyms the transcriber should recognise. {keyterms.length}/
          {LIMITS.keytermsMax} used.
        </p>

        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Glossary terms">
          {keyterms.map((value) => (
            <li
              key={value}
              className="inline-flex items-center gap-1.5 rounded-pill border border-line bg-surface2 px-2.5 py-1 text-xs text-fg"
            >
              {value}
              <button
                type="button"
                onClick={() => setKeyterms((current) => current.filter((item) => item !== value))}
                className="rounded-pill px-1 text-muted hover:text-rec focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                aria-label={`Remove ${value}`}
              >
                ×
              </button>
            </li>
          ))}
          {keyterms.length === 0 ? <li className="text-xs text-muted">No terms yet.</li> : null}
        </ul>

        <div className="mt-3 flex gap-2">
          <Input
            value={term}
            maxLength={LIMITS.keytermLengthMax}
            placeholder="e.g. Vinxa, Azure DevOps"
            aria-label="Add a glossary term"
            onChange={(event) => setTerm(event.target.value)}
            onKeyDown={onTermKeyDown}
            disabled={keyterms.length >= LIMITS.keytermsMax}
          />
          <Button type="button" variant="secondary" onClick={addTerm} disabled={term.trim().length === 0}>
            Add
          </Button>
        </div>
      </section>

      <section className="rounded-lg border border-line bg-surface p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold">Quick start</h2>
            <p className="mt-1 text-sm text-muted">
              Starts capture after a 3-second countdown when you press the hotkey. The REC pill and
              toolbar badge are still always visible; the full consent card is still required from
              the dashboard.
            </p>
          </div>
          <Switch
            checked={quickStart}
            onCheckedChange={setQuickStart}
            aria-label="Enable quick start"
          />
        </div>
      </section>

      <section className="rounded-lg border border-line bg-surface p-5">
        <h2 className="font-display text-lg font-bold">Extension hotkeys</h2>
        <p className="mt-1 text-sm text-muted">
          Shortcuts work whenever Chrome or Edge has focus. In Chrome, you can optionally set a
          binding to Global at <code className="font-mono text-fg">chrome://extensions/shortcuts</code>
          . Edge&apos;s shortcuts page (<code className="font-mono text-fg">edge://extensions/shortcuts</code>)
          may not offer OS-wide global scope.
        </p>
        <ul className="mt-3 space-y-2 text-sm">
          <li className="flex items-center justify-between gap-2">
            <span className="text-muted">Start / stop recording</span>
            <span className="flex items-center gap-1">
              <Keycap>Alt</Keycap>
              <Keycap>Shift</Keycap>
              <Keycap>R</Keycap>
            </span>
          </li>
          <li className="flex items-center justify-between gap-2">
            <span className="text-muted">Pause / resume</span>
            <span className="flex items-center gap-1">
              <Keycap>Alt</Keycap>
              <Keycap>Shift</Keycap>
              <Keycap>P</Keycap>
            </span>
          </li>
          <li className="flex items-center justify-between gap-2">
            <span className="text-muted">Mark a moment</span>
            <span className="flex items-center gap-1">
              <Keycap>Alt</Keycap>
              <Keycap>Shift</Keycap>
              <Keycap>M</Keycap>
            </span>
          </li>
        </ul>
      </section>

      <section className="flex items-center justify-between gap-4 rounded-lg border border-line bg-surface p-5">
        <div>
          <h2 className="font-display text-lg font-bold">Theme</h2>
          <p className="mt-1 text-sm text-muted">
            Applies immediately and persists on this device. Dark is the default.
          </p>
        </div>
        <ThemeToggle />
      </section>

      <div className="flex items-center gap-3">
        <Button onClick={save} loading={pending}>
          Save changes
        </Button>
        {pending ? <span className="text-sm text-muted">Saving…</span> : null}
      </div>
    </div>
  );
}
