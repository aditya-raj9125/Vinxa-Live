import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Keycap } from '@vinxa/ui';
import { SiteNav } from '@/components/landing/site-nav';
import { SiteFooter } from '@/components/landing/site-footer';

export const metadata: Metadata = { title: 'Install the extension' };

export default function ExtensionPage() {
  return (
    <>
      <SiteNav />
      <main id="main" className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6">
        <Badge variant="accent">MV3 Extension · v0.1.0</Badge>
        <h1 className="mt-4 font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Add Vinxa Live to Chrome or Edge
        </h1>
        <p className="mt-3 text-muted">
          Load the unpacked MV3 extension to capture Meet, Teams, and Zoom-web calls directly from
          your browser tab without a bot joining the room.
        </p>

        <Card className="mt-8">
          <CardHeader>
            <CardTitle>Load unpacked (demo build)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm leading-6 text-muted">
            <ol className="list-decimal space-y-3 pl-5">
              <li>Download the extension zip from this page once it is published.</li>
              <li>Unzip it to a folder you will keep for the demo.</li>
              <li>
                Open <code className="font-mono text-fg">chrome://extensions</code> or{' '}
                <code className="font-mono text-fg">edge://extensions</code> and enable Developer
                mode.
              </li>
              <li>Choose “Load unpacked” and select the unzipped folder.</li>
              <li>Sign in from the popup, then pin the extension to the toolbar.</li>
            </ol>
            <p>
              The manifest pins a stable public key, so the extension ID is identical in Chrome and
              Edge on every machine.
            </p>
          </CardContent>
        </Card>

        <div className="mt-8 flex flex-wrap items-center gap-2 text-sm text-muted">
          <span>Recording hotkey</span>
          <Keycap>Alt</Keycap>
          <Keycap>Shift</Keycap>
          <Keycap>R</Keycap>
        </div>

        <div className="mt-10 flex flex-wrap gap-3">
          <Button asChild>
            <Link href="/extension/connect">Connect extension</Link>
          </Button>
          <Button variant="secondary" asChild>
            <Link href="/app">Open the dashboard</Link>
          </Button>
          <Button variant="ghost" asChild>
            <Link href="/">Back home</Link>
          </Button>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
