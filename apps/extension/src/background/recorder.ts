import { createClient } from '@supabase/supabase-js';
import {
  AppError,
  CONSENT_VERSION,
  LanguageSchema,
  createLogger,
  toAppError,
  type Database,
  type Language,
  type Platform,
  type SessionConfig,
  type Source,
} from '@vinxa/shared';
import { getBuildConfig } from '../config';
import type { OffToBg, UiToBg } from '../shared/messages';
import { getAccessToken } from './auth';
import {
  createIdleRecorderState,
  createInitialSessionState,
  loadSessionState,
  saveSessionState,
  updateSessionState,
} from './state';

const log = createLogger('ext:recorder');

export function detectPlatform(url?: string): Platform {
  if (!url) return 'other';
  if (url.includes('meet.google.com')) return 'google_meet';
  if (url.includes('teams.microsoft.com') || url.includes('teams.live.com')) return 'teams';
  if (url.includes('zoom.us')) return 'zoom';
  return 'other';
}

export async function ensureOffscreenDocument(): Promise<void> {
  const contexts = await chrome.runtime.getContexts({
    contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
  });
  if (contexts.length > 0) return;

  await chrome.offscreen.createDocument({
    url: chrome.runtime.getURL('offscreen.html'),
    reasons: [chrome.offscreen.Reason.USER_MEDIA, chrome.offscreen.Reason.AUDIO_PLAYBACK],
    justification: 'Capture tab and microphone audio and stream PCM16 frames for transcription.',
  });
}

export function getTabStreamId(targetTabId: number): Promise<string> {
  return new Promise((resolve, reject) => {
    chrome.tabCapture.getMediaStreamId({ targetTabId }, (streamId) => {
      const err = chrome.runtime.lastError;
      if (err || !streamId) {
        reject(
          new AppError(
            'CAPTURE_FAILED',
            err?.message ?? 'Could not obtain tab media stream ID (activeTab required).',
          ),
        );
        return;
      }
      resolve(streamId);
    });
  });
}

export interface StartFromUiPayload {
  mode: 'tab_mic' | 'mic';
  roomMode: boolean;
  consent: { method: 'modal' | 'hotkey_countdown'; announceCopied: boolean };
}

export async function startRecording(
  payload: StartFromUiPayload,
  targetTab?: chrome.tabs.Tab,
): Promise<{ meetingId: string }> {
  const current = await loadSessionState();
  const activePhases = new Set(['starting', 'recording', 'paused', 'stopping']);
  if (activePhases.has(current.recorder.phase)) {
    throw new AppError('CONFLICT', 'A recording is already active.');
  }

  const accessToken = await getAccessToken();
  if (!accessToken) {
    throw new AppError('UNAUTHENTICATED', 'Sign in to Vinxa Live before recording.');
  }

  const { apiBase, supabaseUrl, supabaseAnonKey } = getBuildConfig();
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new AppError('INTERNAL', 'Extension Supabase config is missing.');
  }

  const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });

  const { data: userData } = await supabase.auth.getUser(accessToken);
  const userId = userData.user?.id;
  if (!userId) {
    throw new AppError('UNAUTHENTICATED', 'Session expired. Sign in again.');
  }

  let language: Language = 'en-IN';
  let keyterms: string[] = [];
  const settingsRes = await supabase
    .from('user_settings')
    .select('language, keyterms')
    .eq('user_id', userId)
    .maybeSingle();
  if (settingsRes.data) {
    const parsedLang = LanguageSchema.safeParse(settingsRes.data.language);
    if (parsedLang.success) language = parsedLang.data;
    keyterms = Array.isArray(settingsRes.data.keyterms) ? settingsRes.data.keyterms : [];
  }

  const tabUrl = targetTab?.url;
  const sourceHost = tabUrl ? new URL(tabUrl).host : null;
  const meetingRes = await supabase.rpc('create_meeting', {
    p_title: '',
    p_surface: 'extension',
    p_platform: detectPlatform(tabUrl),
    p_language: language,
    p_room_mode: payload.roomMode,
    p_source_host: sourceHost,
    p_consent_version: CONSENT_VERSION,
    p_consent_method: payload.consent.method,
    p_announce_copied: payload.consent.announceCopied,
    p_user_agent: navigator.userAgent.slice(0, 300),
  });

  if (meetingRes.error !== null || !meetingRes.data) {
    throw toAppError(meetingRes.error, 'DB_ERROR');
  }

  const meetingId = meetingRes.data.id;
  const selfSpeakerRes = await supabase.rpc('ensure_speaker', {
    p_meeting_id: meetingId,
    p_source: 'mic',
    p_diar_index: 0,
  });
  if (selfSpeakerRes.error !== null || !selfSpeakerRes.data) {
    throw toAppError(selfSpeakerRes.error, 'DB_ERROR');
  }
  const selfSpeakerId = selfSpeakerRes.data.id;
  const tabId = targetTab?.id ?? null;

  let streamId: string | undefined;
  if (payload.mode === 'tab_mic') {
    if (tabId === null) {
      throw new AppError('NO_TAB_AUDIO', 'No active tab to capture.');
    }
    streamId = await getTabStreamId(tabId);
  }

  await ensureOffscreenDocument();

  const sources: Source[] = payload.mode === 'mic' ? ['mic'] : ['mic', 'tab'];
  const config: SessionConfig = {
    meetingId,
    language,
    roomMode: payload.roomMode,
    sources,
    keyterms,
    selfSpeakerId,
    apiBase,
    supabaseUrl,
    supabaseAnonKey,
  };

  await updateSessionState((prev) => ({
    ...prev,
    activeTabId: tabId,
    lastError: null,
    previewLines: [],
    recorder: {
      ...createIdleRecorderState(),
      phase: 'starting',
      meetingId,
      startedAtWall: Date.now(),
    },
  }));

  await chrome.runtime.sendMessage({
    target: 'offscreen',
    t: 'START',
    config,
    ...(streamId ? { streamId } : {}),
  });

  return { meetingId };
}

export async function stopRecording(): Promise<void> {
  const current = await loadSessionState();
  if (current.recorder.phase === 'idle' || current.recorder.phase === 'stopped') return;
  await chrome.runtime.sendMessage({ target: 'offscreen', t: 'STOP' });
}

export async function pauseRecording(): Promise<void> {
  await chrome.runtime.sendMessage({ target: 'offscreen', t: 'PAUSE' });
}

export async function resumeRecording(): Promise<void> {
  await chrome.runtime.sendMessage({ target: 'offscreen', t: 'RESUME' });
}

export async function markMoment(note?: string): Promise<void> {
  const current = await loadSessionState();
  const meetingId = current.recorder.meetingId;
  if (!meetingId) throw new AppError('CONFLICT', 'No active meeting to bookmark.');

  const accessToken = await getAccessToken();
  if (!accessToken) throw new AppError('UNAUTHENTICATED', 'Sign in first.');
  const { supabaseUrl, supabaseAnonKey } = getBuildConfig();
  const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });

  const elapsedMs = current.recorder.startedAtWall
    ? Math.max(0, Date.now() - current.recorder.startedAtWall)
    : current.recorder.elapsedMs;

  const { error } = await supabase.from('bookmarks').insert({
    meeting_id: meetingId,
    at_ms: elapsedMs,
    ...(note ? { note } : {}),
  });
  if (error !== null) throw toAppError(error, 'DB_ERROR');
}

export async function handleOffscreenBroadcast(
  msg: OffToBg,
  onStateChange?: () => Promise<void> | void,
): Promise<void> {
  if (msg.t === 'NEED_TOKEN') {
    const token = await getAccessToken();
    await chrome.runtime.sendMessage({
      target: 'offscreen',
      t: 'TOKEN',
      reqId: msg.reqId,
      token,
    });
    return;
  }

  if (msg.t === 'STATE') {
    await updateSessionState((prev) => ({ ...prev, recorder: msg.state }));
    await onStateChange?.();
    return;
  }

  if (msg.t === 'LEVELS') {
    await updateSessionState((prev) => ({ ...prev, levels: { mic: msg.mic, tab: msg.tab } }));
    return;
  }

  if (msg.t === 'PREVIEW') {
    await updateSessionState((prev) => ({ ...prev, previewLines: msg.lines }));
    return;
  }

  if (msg.t === 'ERROR') {
    await updateSessionState((prev) => ({ ...prev, lastError: msg.error }));
    if (msg.error.code === 'MIC_DENIED') {
      await chrome.tabs.create({ url: chrome.runtime.getURL('permissions.html') });
    }
    await onStateChange?.();
    return;
  }

  if (msg.t === 'STOPPED') {
    const prev = await loadSessionState();
    await saveSessionState({
      ...prev,
      activeTabId: null,
      levels: { mic: 0, tab: 0 },
      recorder: {
        ...prev.recorder,
        phase: 'stopped',
        meetingId: msg.meetingId,
        unsynced: msg.unsynced,
      },
    });
    await onStateChange?.();
  }
}

export async function handleCapturedTabEnded(tabId: number, reason: string): Promise<void> {
  const state = await loadSessionState();
  if (state.activeTabId !== tabId) return;
  const activePhases = new Set(['starting', 'recording', 'paused']);
  if (!activePhases.has(state.recorder.phase)) return;

  log.info('captured tab ended, stopping gracefully', { reason });
  await stopRecording().catch(() => {});
  chrome.notifications.create({
    type: 'basic',
    iconUrl: chrome.runtime.getURL('icons/48.png'),
    title: 'Vinxa Live',
    message: `Recording stopped because the meeting tab ${reason}. Notes are being saved.`,
  });
}

export async function handleUiCommand(
  msg: UiToBg,
  activeTab?: chrome.tabs.Tab,
): Promise<Record<string, unknown>> {
  switch (msg.t) {
    case 'GET_STATE': {
      const state = await loadSessionState();
      return { state };
    }
    case 'START':
      return await startRecording(msg, activeTab);
    case 'STOP':
      await stopRecording();
      return {};
    case 'PAUSE':
      await pauseRecording();
      return {};
    case 'RESUME':
      await resumeRecording();
      return {};
    case 'MARK':
      await markMoment(msg.note);
      return {};
    case 'OPEN_LIVE_VIEW': {
      const state = await loadSessionState();
      const { webOrigin } = getBuildConfig();
      const isStopped = state.recorder.phase === 'stopped';
      const url = state.recorder.meetingId
        ? isStopped
          ? `${webOrigin}/app/meetings/${state.recorder.meetingId}`
          : `${webOrigin}/app/meetings/${state.recorder.meetingId}/live`
        : `${webOrigin}/app`;
      await chrome.tabs.create({ url });
      if (isStopped) {
        await saveSessionState(createInitialSessionState());
      }
      return {};
    }
    case 'RESET_IDLE': {
      await saveSessionState(createInitialSessionState());
      return {};
    }
    case 'SIGN_OUT':
      return {};
  }
}
