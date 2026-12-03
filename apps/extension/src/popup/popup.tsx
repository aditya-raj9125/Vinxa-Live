import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { RecorderState } from '@vinxa/shared';
import { getBuildConfig } from '../config';

interface PreviewLine {
  speaker: string;
  text: string;
  partial: boolean;
}

interface SessionSnapshot {
  recorder: RecorderState;
  levels: { mic: number; tab: number };
  previewLines: PreviewLine[];
  lastError: { code: string; message: string; retryable: boolean } | null;
}

function formatMs(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = String(Math.floor(total / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function Keycap({ label }: { label: string }) {
  return (
    <kbd
      style={{
        padding: '2px 6px',
        borderRadius: '5px',
        border: '1px solid var(--border)',
        background: 'var(--surface)',
        fontSize: '11px',
        fontFamily: 'ui-monospace, monospace',
      }}
    >
      {label}
    </kbd>
  );
}

function PopupApp() {
  const [email, setEmail] = useState<string | null | undefined>(undefined);
  const [snapshot, setSnapshot] = useState<SessionSnapshot | null>(null);
  const [step, setStep] = useState<'ready' | 'consent'>('ready');
  const [mode, setMode] = useState<'tab_mic' | 'mic'>('tab_mic');
  const [roomMode, setRoomMode] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const [announceCopied, setAnnounceCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  const refresh = async () => {
    const authData = await chrome.storage.local.get('vinxa_auth_session');
    const session = authData.vinxa_auth_session as { user?: { email?: string } } | undefined;
    setEmail(session?.user ? (session.user.email ?? 'Signed in') : null);

    const res = (await chrome.runtime.sendMessage({ t: 'GET_STATE' }).catch(() => null)) as
      | { ok: boolean; state?: SessionSnapshot }
      | null;
    if (res?.ok && res.state) {
      setSnapshot(res.state);
    }
  };

  useEffect(() => {
    void refresh();
    const poll = window.setInterval(() => {
      setNow(Date.now());
      void refresh();
    }, 800);
    return () => window.clearInterval(poll);
  }, []);

  const openConnect = () => {
    const { webOrigin } = getBuildConfig();
    const url = `${webOrigin}/extension/connect?ext=${encodeURIComponent(chrome.runtime.id)}`;
    void chrome.tabs.create({ url });
  };

  const sendCmd = async (msg: Record<string, unknown>) => {
    setBusy(true);
    setLocalError(null);
    try {
      const res = await chrome.runtime.sendMessage<
        Record<string, unknown>,
        { ok: boolean; error?: { message?: string } } | undefined
      >(msg);
      if (res && !res.ok) {
        setLocalError(res.error?.message ?? 'Action failed');
      }
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const phase = snapshot?.recorder.phase ?? 'idle';
  const errorMsg = localError ?? snapshot?.lastError?.message ?? null;

  return (
    <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong style={{ fontSize: '15px' }}>Vinxa Live</strong>
        {email ? (
          <button
            type="button"
            onClick={() => void sendCmd({ t: 'SIGN_OUT' })}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--muted)',
              cursor: 'pointer',
              fontSize: '12px',
            }}
          >
            Sign out
          </button>
        ) : null}
      </header>

      {errorMsg ? (
        <div
          style={{
            padding: '10px',
            borderRadius: '8px',
            border: '1px solid var(--danger)',
            color: 'var(--danger)',
            fontSize: '12px',
          }}
        >
          {errorMsg}
        </div>
      ) : null}

      {email === undefined ? (
        <p style={{ color: 'var(--muted)' }}>Loading…</p>
      ) : email === null ? (
        <div
          style={{
            padding: '16px',
            borderRadius: '10px',
            border: '1px solid var(--border)',
            background: 'var(--surface)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <strong>Connect your account</strong>
          <p style={{ margin: 0, color: 'var(--muted)' }}>
            Sign in on the web dashboard once to sync meetings and live transcripts.
          </p>
          <button
            type="button"
            onClick={openConnect}
            style={{
              padding: '9px 12px',
              borderRadius: '8px',
              border: 'none',
              background: 'var(--accent)',
              color: '#fff',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Sign in to Vinxa Live
          </button>
        </div>
      ) : phase === 'recording' || phase === 'paused' || phase === 'starting' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div
            style={{
              padding: '10px 12px',
              borderRadius: '10px',
              border: '1px solid var(--border)',
              background: 'var(--surface)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span style={{ fontWeight: 700, color: phase === 'paused' ? 'var(--warn)' : 'var(--danger)' }}>
              ● {phase === 'paused' ? 'PAUSED' : 'REC'}{' '}
              {formatMs(
                phase === 'recording' && snapshot?.recorder.startedAtWall
                  ? now - snapshot.recorder.startedAtWall
                  : (snapshot?.recorder.elapsedMs ?? 0),
              )}
            </span>
            {snapshot && snapshot.recorder.unsynced > 0 ? (
              <span style={{ fontSize: '11px', color: 'var(--warn)' }}>
                unsynced {snapshot.recorder.unsynced}
              </span>
            ) : null}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <div style={{ fontSize: '11px', color: 'var(--muted)' }}>
              Mic
              <div style={{ height: '6px', background: 'var(--border)', borderRadius: '4px', marginTop: '4px' }}>
                <div
                  style={{
                    height: '100%',
                    width: `${Math.min(100, Math.round((snapshot?.levels.mic ?? 0) * 100))}%`,
                    background: 'var(--accent)',
                    borderRadius: '4px',
                  }}
                />
              </div>
            </div>
            <div style={{ fontSize: '11px', color: 'var(--muted)' }}>
              Tab
              <div style={{ height: '6px', background: 'var(--border)', borderRadius: '4px', marginTop: '4px' }}>
                <div
                  style={{
                    height: '100%',
                    width: `${Math.min(100, Math.round((snapshot?.levels.tab ?? 0) * 100))}%`,
                    background: 'var(--accent)',
                    borderRadius: '4px',
                  }}
                />
              </div>
            </div>
          </div>

          <div
            style={{
              minHeight: '110px',
              padding: '10px',
              borderRadius: '8px',
              border: '1px solid var(--border)',
              background: 'var(--surface)',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            {(snapshot?.previewLines.length ?? 0) === 0 ? (
              <span style={{ color: 'var(--muted)', fontSize: '12px' }}>Listening for speech…</span>
            ) : (
              snapshot?.previewLines.map((line, i) => (
                <div
                  key={`${line.speaker}-${i}`}
                  style={{
                    fontSize: '12px',
                    fontStyle: line.partial ? 'italic' : 'normal',
                    color: line.partial ? 'var(--muted)' : 'var(--fg)',
                  }}
                >
                  <strong>{line.speaker}:</strong> {line.text}
                </div>
              ))
            )}
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              disabled={busy}
              onClick={() => void sendCmd({ t: phase === 'paused' ? 'RESUME' : 'PAUSE' })}
              style={{
                flex: 1,
                padding: '8px',
                borderRadius: '8px',
                border: '1px solid var(--border)',
                background: 'var(--surface)',
                color: 'var(--fg)',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {phase === 'paused' ? 'Resume' : 'Pause'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void sendCmd({ t: 'MARK' })}
              style={{
                padding: '8px 10px',
                borderRadius: '8px',
                border: '1px solid var(--border)',
                background: 'var(--surface)',
                color: 'var(--fg)',
                cursor: 'pointer',
              }}
            >
              Mark
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void sendCmd({ t: 'STOP' })}
              style={{
                flex: 1,
                padding: '8px',
                borderRadius: '8px',
                border: 'none',
                background: 'var(--danger)',
                color: '#fff',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Stop
            </button>
          </div>

          <button
            type="button"
            onClick={() => void sendCmd({ t: 'OPEN_LIVE_VIEW' })}
            style={{
              padding: '8px',
              borderRadius: '8px',
              border: '1px solid var(--border)',
              background: 'transparent',
              color: 'var(--accent)',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Open live view ↗
          </button>
        </div>
      ) : phase === 'stopped' && snapshot?.recorder.meetingId ? (
        <div
          style={{
            padding: '14px',
            borderRadius: '10px',
            border: '1px solid var(--border)',
            background: 'var(--surface)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <strong>Recording saved</strong>
          <p style={{ margin: 0, color: 'var(--muted)' }}>
            Audio and transcript are synced. Open the meeting view to inspect notes.
          </p>
          <button
            type="button"
            onClick={() => void sendCmd({ t: 'OPEN_LIVE_VIEW' })}
            style={{
              padding: '9px 12px',
              borderRadius: '8px',
              border: 'none',
              background: 'var(--accent)',
              color: '#fff',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Open meeting
          </button>
        </div>
      ) : step === 'consent' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <strong>Participant consent</strong>
          <label style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked((e.target as HTMLInputElement).checked)}
            />
            <span>I will let everyone on this call know it is being transcribed.</span>
          </label>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(
                'Quick note: I am using Vinxa Live to transcribe this call for meeting notes.',
              );
              setAnnounceCopied(true);
            }}
            style={{
              padding: '7px 10px',
              borderRadius: '8px',
              border: '1px solid var(--border)',
              background: 'var(--surface)',
              color: 'var(--fg)',
              cursor: 'pointer',
            }}
          >
            {announceCopied ? 'Announcement copied ✓' : 'Copy announcement'}
          </button>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setStep('ready')}
              style={{
                flex: 1,
                padding: '9px',
                borderRadius: '8px',
                border: '1px solid var(--border)',
                background: 'var(--surface)',
                color: 'var(--fg)',
                cursor: 'pointer',
              }}
            >
              Back
            </button>
            <button
              type="button"
              disabled={!consentChecked || busy}
              onClick={() =>
                void sendCmd({
                  t: 'START',
                  mode,
                  roomMode,
                  consent: { method: 'modal', announceCopied },
                })
              }
              style={{
                flex: 1,
                padding: '9px',
                borderRadius: '8px',
                border: 'none',
                background: 'var(--accent)',
                color: '#fff',
                fontWeight: 600,
                opacity: consentChecked ? 1 : 0.45,
                cursor: consentChecked ? 'pointer' : 'not-allowed',
              }}
            >
              Start capture
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ fontSize: '12px', color: 'var(--muted)' }}>Signed in as {email}</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setMode('tab_mic')}
              style={{
                padding: '10px',
                borderRadius: '8px',
                border: mode === 'tab_mic' ? '2px solid var(--accent)' : '1px solid var(--border)',
                background: 'var(--surface)',
                color: 'var(--fg)',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <strong>Tab + Mic</strong>
              <div style={{ fontSize: '11px', color: 'var(--muted)' }}>Meet / Teams / Zoom</div>
            </button>
            <button
              type="button"
              onClick={() => setMode('mic')}
              style={{
                padding: '10px',
                borderRadius: '8px',
                border: mode === 'mic' ? '2px solid var(--accent)' : '1px solid var(--border)',
                background: 'var(--surface)',
                color: 'var(--fg)',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <strong>Mic only</strong>
              <div style={{ fontSize: '11px', color: 'var(--muted)' }}>In-person / voice</div>
            </button>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={roomMode}
              onChange={(e) => setRoomMode((e.target as HTMLInputElement).checked)}
            />
            <span>Multiple people on my mic</span>
          </label>

          <button
            type="button"
            onClick={() => setStep('consent')}
            style={{
              padding: '10px',
              borderRadius: '8px',
              border: 'none',
              background: 'var(--accent)',
              color: '#fff',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Start recording
          </button>

          <div
            style={{
              paddingTop: '8px',
              borderTop: '1px solid var(--border)',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              fontSize: '11px',
              color: 'var(--muted)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Start / Stop</span>
              <Keycap label="Alt+Shift+R" />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Pause / Resume</span>
              <Keycap label="Alt+Shift+P" />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Mark moment</span>
              <Keycap label="Alt+Shift+M" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const root = document.getElementById('root');
if (root) {
  render(<PopupApp />, root);
}
