import { describe, expect, it } from 'vitest';
import {
  PART_DURATION_MS,
  audioPartName,
  audioPartPath,
  samplesToMs,
  shouldRotatePart,
} from './partRotation';

describe('partRotation', () => {
  it('rotates at 5 minutes on the timeline', () => {
    expect(shouldRotatePart(0, PART_DURATION_MS - 1)).toBe(false);
    expect(shouldRotatePart(0, PART_DURATION_MS)).toBe(true);
    expect(shouldRotatePart(PART_DURATION_MS, PART_DURATION_MS * 2)).toBe(true);
  });

  it('converts sample counts to ms', () => {
    expect(samplesToMs(0)).toBe(0);
    expect(samplesToMs(16_000)).toBe(1000);
    expect(samplesToMs(16_050)).toBe(1003);
  });

  it('names parts with four digits', () => {
    expect(audioPartName('mic', 1)).toBe('mic-0001.webm');
    expect(audioPartName('tab', 42)).toBe('tab-0042.webm');
  });

  it('builds the owner-prefixed storage path', () => {
    expect(audioPartPath('owner', 'meeting', 'mic', 3)).toBe('owner/meeting/mic-0003.webm');
  });
});
