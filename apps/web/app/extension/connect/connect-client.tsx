'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from '@vinxa/ui';
import { CheckCircle2, Loader2, RefreshCw } from 'lucide-react';
import { pingExtension, sendExternalMessage } from '@/lib/extension/bridge';

interface ConnectSession {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  user: {
    id: string;
    email?: string;
  };
}

interface ConnectClientProps {
  session: ConnectSession;
  extParam: string | null;
}

type ConnectState =
  | { status: 'connecting' }
  | { status: 'connected'; version: string; extensionId: string }
  | { status: 'error'; message: string };

export function ConnectClient({ session, extParam }: ConnectClientProps) {
  const [state, setState] = useState<ConnectState>({ status: 'connecting' });

  const connect = useCallback(async () => {
    setState({ status: 'connecting' });
    const detected = await pingExtension(extParam);
    if (!detected) {
      setState({
        status: 'error',
        message:
          'Could not detect the Vinxa Live extension. Make sure it is loaded in Chrome or Edge, then try again.',
      });
      return;
    }

    const res = await sendExternalMessage(detected.extensionId, {
      t: 'VINXA_AUTH',
      session,
    });
    if (!res.ok) {
      setState({
        status: 'error',
        message: res.error?.message ?? 'Extension rejected the session.',
      });
      return;
    }

    setState({
      status: 'connected',
      version: detected.version,
      extensionId: detected.extensionId,
    });
  }, [extParam, session]);

  useEffect(() => {
    void connect();
  }, [connect]);

  return (
    <Card className="mx-auto max-w-lg">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle>Connect Vinxa Live extension</CardTitle>
          {state.status === 'connected' ? <Badge variant="success">v{state.version}</Badge> : null}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {state.status === 'connecting' ? (
          <div className="flex items-center gap-3 text-sm text-muted">
            <Loader2 className="h-4 w-4 animate-spin text-accent" aria-hidden="true" />
            <span>Connecting your session to the browser extension…</span>
          </div>
        ) : null}

        {state.status === 'connected' ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-medium text-fg">
              <CheckCircle2 className="h-5 w-5 text-ok" aria-hidden="true" />
              <span>Extension connected ✓</span>
            </div>
            <p className="text-sm text-muted">
              Signed in as <span className="font-medium text-fg">{session.user.email ?? 'your account'}</span>.
              You can close this tab or open the dashboard.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <Link href="/app">Open dashboard</Link>
              </Button>
              <Button variant="secondary" asChild>
                <Link href="/app/settings">Hotkeys &amp; settings</Link>
              </Button>
            </div>
          </div>
        ) : null}

        {state.status === 'error' ? (
          <div className="space-y-4">
            <p className="text-sm text-danger">{state.message}</p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void connect()}>
                <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Retry connection
              </Button>
              <Button variant="secondary" asChild>
                <Link href="/extension">Install guide</Link>
              </Button>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
