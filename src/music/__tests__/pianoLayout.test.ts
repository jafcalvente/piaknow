import { describe, expect, it } from 'vitest';
import {
  computePianoLayout,
  computeSongKeyRange,
  PIANO_MAX_MIDI,
  PIANO_MIN_MIDI,
} from '../pianoLayout';

describe('pianoLayout', () => {
  it('computes exact 88 keys (52 white + 36 black) for a standard 88-key piano', () => {
    const layout = computePianoLayout(PIANO_MIN_MIDI, PIANO_MAX_MIDI);
    expect(layout.keys).toHaveLength(88);
    expect(layout.whiteCount).toBe(52);
    expect(layout.blackCount).toBe(36);
    expect(layout.minMidi).toBe(21);
    expect(layout.maxMidi).toBe(108);
  });

  it('has strictly monotonic white-key positions spanning [0, 1]', () => {
    const layout = computePianoLayout();
    expect(layout.whiteKeys[0].x).toBeCloseTo(0, 6);
    const last = layout.whiteKeys[layout.whiteKeys.length - 1];
    expect(last.x + last.width).toBeCloseTo(1, 6);

    for (let i = 1; i < layout.whiteKeys.length; i += 1) {
      expect(layout.whiteKeys[i].x).toBeGreaterThan(layout.whiteKeys[i - 1].x);
    }
    for (const bk of layout.blackKeys) {
      expect(bk.x).toBeGreaterThan(0);
      expect(bk.x + bk.width).toBeLessThan(1);
    }
  });

  it('expands song range cleanly to white-key bounds within [21, 108]', () => {
    const range = computeSongKeyRange(61, 73, 2);
    expect(range.minMidi).toBeGreaterThanOrEqual(PIANO_MIN_MIDI);
    expect(range.maxMidi).toBeLessThanOrEqual(PIANO_MAX_MIDI);
    expect(range.maxMidi - range.minMidi).toBeGreaterThanOrEqual(24);
  });
});
