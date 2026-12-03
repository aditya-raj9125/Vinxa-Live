/** Consent copy shown in the web recorder and extension (docs/06 §9). */
export const CONSENT_VERSION = '2026-12-v1';

export const CONSENT_ANNOUNCEMENT =
  "Heads-up: I'm using Vinxa Live to transcribe and summarise this meeting. Audio is processed to produce notes and you can ask me to delete it at any time.";

export const CONSENT_CHECKBOX =
  "I will let everyone in this meeting know it's being recorded, and I have the right to record it.";

export const HOTKEYS = {
  toggleRecording: 'Alt+Shift+R',
  togglePause: 'Alt+Shift+P',
  markMoment: 'Alt+Shift+M',
} as const;

export const LIMITS = {
  keytermsMax: 50,
  keytermLengthMax: 60,
  titleMax: 200,
  segmentTextMax: 5000,
  clientErrorMessageMax: 500,
  clientErrorMetaMaxBytes: 2048,
  meetingListMax: 50,
  speakerColors: 12,
} as const;

export const LANGUAGE_LABELS = {
  'en-IN': 'English (India)',
  'en-US': 'English (US)',
  'en-GB': 'English (UK)',
  multi: 'Hinglish / multilingual',
} as const;

export type LanguageCode = keyof typeof LANGUAGE_LABELS;
