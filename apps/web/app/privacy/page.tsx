import type { Metadata } from 'next';
import Link from 'next/link';
import { Button, Card, CardContent, CardHeader, CardTitle } from '@vinxa/ui';
import { SiteNav } from '@/components/landing/site-nav';
import { SiteFooter } from '@/components/landing/site-footer';
import { CONSENT_ANNOUNCEMENT } from '@vinxa/shared';

export const metadata: Metadata = { title: 'Privacy & consent' };

export default function PrivacyPage() {
  return (
    <>
      <SiteNav />
      <main id="main" className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Privacy &amp; consent
        </h1>
        <p className="mt-3 text-muted">
          Plain-language summary of what Vinxa Live does with your meeting audio. Review each
          provider’s current retention and training terms before relying on this for legal
          compliance.
        </p>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>What is captured</CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-6 text-muted">
              The meeting tab’s audio and your microphone — only after an explicit consent action,
              and only while the REC indicator is visible. Nothing is captured in the background.
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Where it goes</CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-6 text-muted">
              Audio is streamed to Deepgram for transcription, summaries are generated with Gemini
              (Groq fallback), and transcripts/notes/audio are stored in Supabase under your
              account.
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Who can see it</CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-6 text-muted">
              Only you, by default. Row-level security protects every row. Share links are opt-in,
              read-only, and can be revoked at any time.
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>How long</CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-6 text-muted">
              Until you delete it. We do not train models on your meeting data.
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>How to delete</CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-6 text-muted">
              One click removes audio objects, transcript rows and notes, and returns a receipt with
              exactly what was deleted. Deletion is permanent.
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Informing participants</CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-6 text-muted">
              You confirm you have the right to record and will tell everyone. The app gives you
              this announcement to share:
              <span className="mt-2 block rounded border border-line bg-surface2 p-3 text-fg">
                “{CONSENT_ANNOUNCEMENT}”
              </span>
            </CardContent>
          </Card>
        </div>

        <h2 className="mt-10 font-display text-xl font-bold">Limits</h2>
        <p className="mt-2 text-sm leading-6 text-muted">
          Recording laws differ by jurisdiction. Vinxa Live cannot guarantee legal compliance
          everywhere; you are responsible for following local rules and obtaining consent.
        </p>

        <div className="mt-8 flex gap-3">
          <Button asChild>
            <Link href="/login?next=/app">Open the dashboard</Link>
          </Button>
          <Button variant="secondary" asChild>
            <Link href="/">Back home</Link>
          </Button>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
