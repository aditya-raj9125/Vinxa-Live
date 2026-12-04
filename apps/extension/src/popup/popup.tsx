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
        padding: '2px 7px',
        borderRadius: '7px',
        border: '1px solid var(--border)',
        background: 'var(--surface-2)',
        color: 'var(--fg)',
        fontSize: '11px',
        fontWeight: 600,
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      }}
    >
      {label}
    </kbd>
  );
}

const cardStyle = {
  padding: '14px',
  borderRadius: '16px',
  border: '1px solid var(--border)',
  background: 'var(--surface)',
  display: 'flex',
  flexDirection: 'column' as const,
  gap: '12px',
  boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
};

const primaryBtnStyle = (disabled = false) => ({
  padding: '10px 14px',
  borderRadius: '12px',
  border: 'none',
  background: 'var(--accent)',
  color: 'var(--accent-ink)',
  fontWeight: 700,
  fontSize: '13px',
  cursor: disabled ? 'not-allowed' : 'pointer',
  opacity: disabled ? 0.5 : 1,
  transition: 'transform 120ms ease, opacity 120ms ease',
});

const secondaryBtnStyle = (disabled = false) => ({
  padding: '9px 12px',
  borderRadius: '12px',
  border: '1px solid var(--border)',
  background: 'var(--surface)',
  color: 'var(--fg)',
  fontWeight: 600,
  fontSize: '13px',
  cursor: disabled ? 'not-allowed' : 'pointer',
  opacity: disabled ? 0.5 : 1,
});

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

  const openDashboard = () => {
    const { webOrigin } = getBuildConfig();
    void chrome.tabs.create({ url: `${webOrigin}/app` });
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
  const isRecording = phase === 'recording' || phase === 'starting';
  const isPaused = phase === 'paused';

  return (
    <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <header
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingBottom: '4px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div
            style={{
              width: '26px',
              height: '26px',
              borderRadius: '8px',
              background: 'var(--accent)',
              color: 'var(--accent-ink)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              fontSize: '14px',
            }}
          >
            ⚡
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
            <strong style={{ fontSize: '15px', letterSpacing: '-0.02em' }}>Vinxa</strong>
            <span style={{ fontSize: '13px', fontStyle: 'italic', color: 'var(--warn)', fontWeight: 600 }}>
              Live
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {isRecording || isPaused ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '3px 9px',
                borderRadius: '999px',
                fontSize: '11px',
                fontWeight: 700,
                background: isPaused ? 'var(--warn-bg)' : 'var(--danger-bg)',
                color: isPaused ? 'var(--warn)' : 'var(--danger)',
                border: `1px solid ${isPaused ? 'var(--warn)' : 'var(--danger)'}`,
              }}
            >
              <span
                className={isPaused ? '' : 'pulse-dot'}
                style={{
                  width: '7px',
                  height: '7px',
                  borderRadius: '999px',
                  background: 'currentColor',
                }}
              />
              {isPaused ? 'Paused' : 'Live'}
            </span>
          ) : email ? (
            <button
              type="button"
              onClick={openDashboard}
              style={{
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
                borderRadius: '999px',
                padding: '4px 10px',
                color: 'var(--fg)',
                cursor: 'pointer',
                fontSize: '11px',
                fontWeight: 600,
              }}
            >
              Dashboard ↗
            </button>
          ) : null}

          {email ? (
            <button
              type="button"
              onClick={() => void sendCmd({ t: 'SIGN_OUT' })}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--muted)',
                cursor: 'pointer',
                fontSize: '11px',
                padding: '4px',
              }}
            >
              Sign out
            </button>
          ) : null}
        </div>
      </header>

      {errorMsg ? (
        <div
          style={{
            padding: '10px 12px',
            borderRadius: '12px',
            border: '1px solid var(--danger)',
            background: 'var(--danger-bg)',
            color: 'var(--danger)',
            fontSize: '12px',
            fontWeight: 500,
          }}
        >
          {errorMsg}
        </div>
      ) : null}

      {email === undefined ? (
        <div style={cardStyle}>
          <p style={{ margin: 0, color: 'var(--muted)' }}>Loading workspace…</p>
        </div>
      ) : email === null ? (
        <div style={cardStyle}>
          <strong style={{ fontSize: '15px' }}>Connect your account</strong>
          <p style={{ margin: 0, color: 'var(--muted)' }}>
            Sign in on the web dashboard once to sync meetings, live transcripts, and AI notes.
          </p>
          <button type="button" onClick={openConnect} style={primaryBtnStyle(false)}>
            Sign in to Vinxa Live
          </button>
        </div>
      ) : phase === 'recording' || phase === 'paused' || phase === 'starting' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div
            style={{
              padding: '12px 14px',
              borderRadius: '14px',
              border: '1px solid var(--border)',
              background: 'var(--surface)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                fontWeight: 700,
                fontSize: '14px',
                color: phase === 'paused' ? 'var(--warn)' : 'var(--danger)',
              }}
            >
              <span
                className={phase === 'paused' ? '' : 'pulse-dot'}
                style={{
                  width: '9px',
                  height: '9px',
                  borderRadius: '999px',
                  background: 'currentColor',
                }}
              />
              {phase === 'paused' ? 'PAUSED' : 'REC'}{' '}
              {formatMs(
                phase === 'recording' && snapshot?.recorder.startedAtWall
                  ? now - snapshot.recorder.startedAtWall
                  : (snapshot?.recorder.elapsedMs ?? 0),
              )}
            </span>
            {snapshot && snapshot.recorder.unsynced > 0 ? (
              <span
                style={{
                  fontSize: '11px',
                  padding: '2px 8px',
                  borderRadius: '999px',
                  background: 'var(--warn-bg)',
                  color: 'var(--warn)',
                  fontWeight: 600,
                }}
              >
                {snapshot.recorder.unsynced} syncing
              </span>
            ) : (
              <span
                style={{
                  fontSize: '11px',
                  padding: '2px 8px',
                  borderRadius: '999px',
                  background: 'var(--success-bg)',
                  color: 'var(--success)',
                  fontWeight: 600,
                }}
              >
                Synced
              </span>
            )}
          </div>

          <div
            style={{
              ...cardStyle,
              padding: '10px 12px',
              gap: '8px',
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
            }}
          >
            <div style={{ fontSize: '11px', color: 'var(--muted)', fontWeight: 600 }}>
              Mic
              <div
                style={{
                  height: '6px',
                  background: 'var(--surface-2)',
                  borderRadius: '999px',
                  marginTop: '5px',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    height: '100%',
                    width: `${Math.min(100, Math.round((snapshot?.levels.mic ?? 0) * 100))}%`,
                    background: 'var(--accent)',
                    borderRadius: '999px',
                    transition: 'width 120ms linear',
                  }}
                />
              </div>
            </div>
            <div style={{ fontSize: '11px', color: 'var(--muted)', fontWeight: 600 }}>
              Tab Audio
              <div
                style={{
                  height: '6px',
                  background: 'var(--surface-2)',
                  borderRadius: '999px',
                  marginTop: '5px',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    height: '100%',
                    width: `${Math.min(100, Math.round((snapshot?.levels.tab ?? 0) * 100))}%`,
                    background: 'var(--success)',
                    borderRadius: '999px',
                    transition: 'width 120ms linear',
                  }}
                />
              </div>
            </div>
          </div>

          <div
            style={{
              ...cardStyle,
              minHeight: '110px',
              maxHeight: '140px',
              overflowY: 'auto',
              padding: '12px',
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
              style={{ ...secondaryBtnStyle(busy), flex: 1 }}
            >
              {phase === 'paused' ? 'Resume' : 'Pause'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void sendCmd({ t: 'MARK' })}
              style={secondaryBtnStyle(busy)}
            >
              Mark
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void sendCmd({ t: 'STOP' })}
              style={{
                flex: 1,
                padding: '9px 12px',
                borderRadius: '12px',
                border: 'none',
                background: 'var(--danger)',
                color: '#fff',
                fontWeight: 700,
                cursor: busy ? 'not-allowed' : 'pointer',
              }}
            >
              Stop
            </button>
          </div>

          <button
            type="button"
            onClick={() => void sendCmd({ t: 'OPEN_LIVE_VIEW' })}
            style={secondaryBtnStyle(false)}
          >
            Open live view ↗
          </button>
        </div>
      ) : phase === 'stopped' && snapshot?.recorder.meetingId ? (
        <div style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span
              style={{
                width: '10px',
                height: '10px',
                borderRadius: '999px',
                background: 'var(--success)',
              }}
            />
            <strong style={{ fontSize: '15px' }}>Recording saved</strong>
          </div>
          <p style={{ margin: 0, color: 'var(--muted)' }}>
            Audio and transcript are synced. Open the meeting to view live-updating AI notes, or start
            a new recording.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void sendCmd({ t: 'OPEN_LIVE_VIEW' })}
            style={primaryBtnStyle(busy)}
          >
            Open meeting ↗
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setStep('ready');
              setConsentChecked(false);
              setAnnounceCopied(false);
              void sendCmd({ t: 'RESET_IDLE' });
            }}
            style={secondaryBtnStyle(busy)}
          >
            Start new meeting
          </button>
        </div>
      ) : step === 'consent' ? (
        <div style={cardStyle}>
          <strong style={{ fontSize: '15px' }}>Participant consent</strong>
          <label
            style={{
              display: 'flex',
              gap: '10px',
              alignItems: 'flex-start',
              cursor: 'pointer',
              padding: '10px',
              borderRadius: '12px',
              background: 'var(--surface-2)',
            }}
          >
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked((e.target as HTMLInputElement).checked)}
              style={{ marginTop: '2px', accentColor: 'var(--accent)' }}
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
            style={secondaryBtnStyle(false)}
          >
            {announceCopied ? 'Announcement copied ✓' : 'Copy announcement'}
          </button>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setStep('ready')}
              style={{ ...secondaryBtnStyle(false), flex: 1 }}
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
              style={{ ...primaryBtnStyle(!consentChecked || busy), flex: 1 }}
            >
              Start capture
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '8px 12px',
              borderRadius: '12px',
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              fontSize: '12px',
            }}
          >
            <span style={{ color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {email}
            </span>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                color: 'var(--success)',
                fontWeight: 600,
                flexShrink: 0,
              }}
            >
              <span
                style={{
                  width: '7px',
                  height: '7px',
                  borderRadius: '999px',
                  background: 'currentColor',
                }}
              />
              Ready
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setMode('tab_mic')}
              style={{
                padding: '12px',
                borderRadius: '14px',
                border: mode === 'tab_mic' ? '2px solid var(--accent)' : '1px solid var(--border)',
                background: 'var(--surface)',
                color: 'var(--fg)',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <strong style={{ display: 'block', fontSize: '13px' }}>Tab + Mic</strong>
              <div style={{ fontSize: '11px', color: 'var(--muted)', marginTop: '2px' }}>
                Meet / Teams / Zoom
              </div>
            </button>
            <button
              type="button"
              onClick={() => setMode('mic')}
              style={{
                padding: '12px',
                borderRadius: '14px',
                border: mode === 'mic' ? '2px solid var(--accent)' : '1px solid var(--border)',
                background: 'var(--surface)',
                color: 'var(--fg)',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <strong style={{ display: 'block', fontSize: '13px' }}>Mic only</strong>
              <div style={{ fontSize: '11px', color: 'var(--muted)', marginTop: '2px' }}>
                In-person / voice
              </div>
            </button>
          </div>

          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              cursor: 'pointer',
              padding: '9px 12px',
              borderRadius: '12px',
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              fontSize: '12px',
            }}
          >
            <input
              type="checkbox"
              checked={roomMode}
              onChange={(e) => setRoomMode((e.target as HTMLInputElement).checked)}
              style={{ accentColor: 'var(--accent)' }}
            />
            <span>Multiple people on my mic</span>
          </label>

          <button type="button" onClick={() => setStep('consent')} style={primaryBtnStyle(false)}>
            Start recording
          </button>

          <div
            style={{
              ...cardStyle,
              padding: '10px 12px',
              gap: '6px',
              fontSize: '11px',
              color: 'var(--muted)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>Start / Stop</span>
              <Keycap label="Alt+Shift+V" />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>Pause / Resume</span>
              <Keycap label="Alt+Shift+P" />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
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
