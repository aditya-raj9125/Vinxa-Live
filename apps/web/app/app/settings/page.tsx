import type { Metadata } from 'next';
import { ErrorState } from '@vinxa/ui';
import { getSettings } from '@/lib/repos/settings';
import { LanguageSchema, type Language } from '@vinxa/shared';
import { SettingsForm } from './settings-form';

export const metadata: Metadata = { title: 'Settings' };
export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const result = await getSettings();

  if (!result.ok) {
    return <ErrorState title="Could not load settings" message={result.error.userMessage} />;
  }

  const settings = result.value;
  const parsedLanguage = LanguageSchema.safeParse(settings?.language ?? 'en-IN');
  const language: Language = parsedLanguage.success ? parsedLanguage.data : 'en-IN';

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header>
        <h1 className="font-display text-3xl font-bold tracking-tight">Settings</h1>
        <p className="mt-2 text-muted">
          Preferences are saved to your account and applied to new meetings.
        </p>
      </header>

      <SettingsForm
        initial={{
          language,
          keyterms: settings?.keyterms ?? [],
          quickStart: settings?.quick_start ?? false,
        }}
      />
    </div>
  );
}
