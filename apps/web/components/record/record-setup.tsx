'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Mic, MonitorSpeaker } from 'lucide-react';
import { LANGUAGE_LABELS, LanguageSchema, type Language } from '@vinxa/shared';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Label,
  Switch,
} from '@vinxa/ui';
import { startRecording } from '@/lib/recording/recording-controller';
import { ConsentStep } from './consent-step';
import { DeviceMeter } from './device-meter';
import { SimulatorButton } from './simulator-button';

export interface RecordSetupProps {
  defaultLanguage: Language;
  keyterms: string[];
  simulatorEnabled: boolean;
}

export function RecordSetup({ defaultLanguage, keyterms, simulatorEnabled }: RecordSetupProps) {
  const router = useRouter();
  const [mode, setMode] = useState<'mic' | 'tab_mic'>('tab_mic');
  const [roomMode, setRoomMode] = useState(false);
  const [language, setLanguage] = useState<Language>(defaultLanguage);
  const [deviceId, setDeviceId] = useState('');
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [consent, setConsent] = useState(false);
  const [announceCopied, setAnnounceCopied] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void navigator.mediaDevices
      .enumerateDevices()
      .then((list) => setDevices(list.filter((device) => device.kind === 'audioinput')))
      .catch((caught: unknown) => {
        setError(caught instanceof Error ? caught.message : 'Could not list microphones');
      });
  }, []);

  async function handleStart(): Promise<void> {
    if (!consent) {
      setError('Confirm the consent checkbox before starting.');
      return;
    }

    setPending(true);
    setError(null);

    const result = await startRecording({
      mode,
      roomMode,
      language,
      keyterms,
      announceCopied,
      ...(deviceId.length === 0 ? {} : { deviceId }),
    });

    setPending(false);
    if (!result.ok) {
      setError(result.message ?? 'Recording could not start.');
      return;
    }
    if (result.meetingId !== undefined) {
      router.push(`/app/meetings/${result.meetingId}/live`);
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">What should Vinxa listen to?</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <ModeCard
            active={mode === 'mic'}
            icon={<Mic className="h-4 w-4" aria-hidden="true" />}
            title="Microphone only"
            body="Best for in-person conversations."
            onClick={() => setMode('mic')}
          />
          <ModeCard
            active={mode === 'tab_mic'}
            icon={<MonitorSpeaker className="h-4 w-4" aria-hidden="true" />}
            title="Browser tab + microphone"
            body="Recommended for Meet, Teams and Zoom web."
            onClick={() => setMode('tab_mic')}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Options</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Multiple people on my microphone</p>
              <p className="text-xs text-muted">
                Enables diarization on the mic stream for shared-room recordings.
              </p>
            </div>
            <Switch
              checked={roomMode}
              onCheckedChange={setRoomMode}
              aria-label="Multiple people on my microphone"
            />
          </div>

          <div className="max-w-xs space-y-1.5">
            <Label htmlFor="record-language">Language</Label>
            <select
              id="record-language"
              value={language}
              onChange={(event) => {
                const parsed = LanguageSchema.safeParse(event.target.value);
                if (parsed.success) setLanguage(parsed.data);
              }}
              className="h-10 w-full rounded border border-line bg-surface px-3 text-sm text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {Object.entries(LANGUAGE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          {devices.length > 0 ? (
            <div className="max-w-xs space-y-1.5">
              <Label htmlFor="record-device">Microphone</Label>
              <select
                id="record-device"
                value={deviceId}
                onChange={(event) => setDeviceId(event.target.value)}
                className="h-10 w-full rounded border border-line bg-surface px-3 text-sm text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <option value="">System default</option>
                {devices.map((device, index) => (
                  <option key={device.deviceId} value={device.deviceId}>
                    {device.label.length > 0 ? device.label : `Microphone ${index + 1}`}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <DeviceMeter deviceId={deviceId} />
          <p className="text-xs text-muted">
            Use headphones for the cleanest transcript; speakers can make the mic echo the call.
          </p>
        </CardContent>
      </Card>

      <ConsentStep
        checked={consent}
        onCheckedChange={setConsent}
        announceCopied={announceCopied}
        onCopied={() => setAnnounceCopied(true)}
      />

      <div aria-live="polite" className="min-h-5">
        {error ? (
          <p role="alert" className="text-sm text-rec">
            {error}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button size="lg" onClick={() => void handleStart()} loading={pending} disabled={!consent}>
          Start recording
        </Button>
        {simulatorEnabled ? <SimulatorButton /> : null}
      </div>
    </div>
  );
}

function ModeCard({
  active,
  icon,
  title,
  body,
  onClick,
}: {
  active: boolean;
  icon: ReactNode;
  title: string;
  body: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-lg border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
        active ? 'border-accent bg-surface2' : 'border-line bg-surface hover:bg-surface2'
      }`}
    >
      <span className="flex items-center gap-2 text-sm font-semibold">
        {icon}
        {title}
      </span>
      <span className="mt-1 block text-xs text-muted">{body}</span>
    </button>
  );
}
