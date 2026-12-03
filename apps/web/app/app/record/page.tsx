import type { Metadata } from 'next';
import { getSettings } from '@/lib/repos/settings';
import { LanguageSchema, type Language } from '@vinxa/shared';
import { RecordSetup } from '@/components/record/record-setup';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Start recording' };

export default async function RecordPage() {
  const result = await getSettings();
  const parsed = LanguageSchema.safeParse(result.ok ? result.value?.language : 'en-IN');
  const language: Language = parsed.success ? parsed.data : 'en-IN';

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="font-display text-3xl font-bold tracking-tight">Start a recording</h1>
        <p className="mt-2 text-muted">
          Choose what to capture, confirm consent, then start. The REC pill stays visible the whole
          time.
        </p>
      </header>

      <RecordSetup
        defaultLanguage={language}
        keyterms={result.ok ? (result.value?.keyterms ?? []) : []}
        simulatorEnabled={process.env.NEXT_PUBLIC_ENABLE_SIMULATOR === '1'}
      />
    </div>
  );
}
