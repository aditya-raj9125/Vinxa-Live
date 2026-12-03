export interface DemoLine {
  source: 'mic' | 'tab';
  speaker: number;
  text: string;
  startMs: number;
  endMs: number;
}

/** docs/11 §3 demo conversation, split into the two capture sources. */
export const DEMO_LINES: DemoLine[] = [
  { source: 'mic', speaker: 0, text: 'Okay, quick sync on the Vinxa beta launch. Arjun, where are we on the landing page?', startMs: 0, endMs: 6200 },
  { source: 'tab', speaker: 0, text: 'The landing page is about eighty percent done. I need the pricing copy from marketing before I can finish it.', startMs: 6500, endMs: 13200 },
  { source: 'mic', speaker: 0, text: "Let's decide the launch date. I'm proposing the fifteenth of January.", startMs: 13600, endMs: 18800 },
  { source: 'tab', speaker: 0, text: 'Fifteenth works for me, as long as the security review wraps up by the tenth.', startMs: 19200, endMs: 25000 },
  { source: 'mic', speaker: 0, text: 'Agreed, we launch on the fifteenth. Arjun, please finalise the landing page by Friday.', startMs: 25400, endMs: 31200 },
  { source: 'tab', speaker: 0, text: "Sure, I'll finish it by Friday. Can you ask Meera to send the pricing copy today?", startMs: 31600, endMs: 37600 },
  { source: 'mic', speaker: 0, text: "I'll message Meera right after this call. Also, let's push the Azure DevOps integration to the next sprint.", startMs: 38000, endMs: 44600 },
  { source: 'tab', speaker: 0, text: "Fine, we'll plan the Azure DevOps integration for the next sprint.", startMs: 45000, endMs: 50200 },
  { source: 'mic', speaker: 0, text: 'Great. Budget for the launch event is fifty thousand rupees. I will confirm with finance tomorrow.', startMs: 50600, endMs: 57400 },
];

export const DEMO_DURATION_MS = 58_000;

export const DEMO_REFERENCE_TEXT =
  'Okay, quick sync on the Vinxa beta launch. Arjun, where are we on the landing page? ' +
  'The landing page is about eighty percent done. I need the pricing copy from marketing before I can finish it. ' +
  "Let's decide the launch date. I'm proposing the fifteenth of January. " +
  'Fifteenth works for me, as long as the security review wraps up by the tenth. ' +
  'Agreed, we launch on the fifteenth. Arjun, please finalise the landing page by Friday. ' +
  "Sure, I'll finish it by Friday. Can you ask Meera to send the pricing copy today? " +
  "I'll message Meera right after this call. Also, let's push the Azure DevOps integration to the next sprint. " +
  "Fine, we'll plan the Azure DevOps integration for the next sprint. " +
  'Great. Budget for the launch event is fifty thousand rupees. I will confirm with finance tomorrow.';
