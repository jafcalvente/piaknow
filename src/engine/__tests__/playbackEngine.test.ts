import { describe, expect, it } from 'vitest';
import type { PianoNote } from '../../types/music';
import {
  advanceLoopTime,
  applyWaitModeNoteHit,
  getWaitTargetsAt,
} from '../playbackEngine';

const sampleNotes: PianoNote[] = [
  { id: '1', midi: 48, startTime: 0.0, duration: 1, velocity: 80, hand: 'left', measureNumber: 1 },
  { id: '2', midi: 60, startTime: 0.01, duration: 1, velocity: 80, hand: 'right', measureNumber: 1 },
  { id: '3', midi: 64, startTime: 0.02, duration: 1, velocity: 80, hand: 'right', measureNumber: 1 },
  { id: '4', midi: 67, startTime: 1.0, duration: 1, velocity: 80, hand: 'right', measureNumber: 1 },
];

describe('playbackEngine', () => {
  it('groups simultaneous chord notes within window for enabled hands', () => {
    const bothHands = getWaitTargetsAt(sampleNotes, 0, true, true);
    expect(bothHands?.requiredPitches).toEqual([48, 60, 64]);
    expect(bothHands?.nextNoteIndex).toBe(3);

    const rhOnly = getWaitTargetsAt(sampleNotes, 0, true, false);
    expect(rhOnly?.requiredPitches).toEqual([60, 64]);
    expect(rhOnly?.nextNoteIndex).toBe(3);
  });

  it('tracks forgiving arpeggiated chord satisfaction in Wait Mode', () => {
    const waitGroup = getWaitTargetsAt(sampleNotes, 0, true, false)!;
    const initial = {
      active: true,
      nextNoteIndex: waitGroup.nextNoteIndex,
      requiredPitches: waitGroup.requiredPitches,
      satisfiedPitches: [],
      targetTime: waitGroup.targetTime,
    };

    const wrong = applyWaitModeNoteHit(initial, 61);
    expect(wrong.matched).toBe(false);
    expect(wrong.completedChord).toBe(false);

    const hit1 = applyWaitModeNoteHit(initial, 60);
    expect(hit1.matched).toBe(true);
    expect(hit1.completedChord).toBe(false);
    expect(hit1.state.satisfiedPitches).toEqual([60]);

    const hit2 = applyWaitModeNoteHit(hit1.state, 64);
    expect(hit2.matched).toBe(true);
    expect(hit2.completedChord).toBe(true);
    expect(hit2.state.active).toBe(false);
  });

  it('wraps around cleanly when A–B loop boundary is reached', () => {
    expect(advanceLoopTime(3.9, true, 2.0, 4.0)).toEqual({ time: 3.9, looped: false });
    expect(advanceLoopTime(4.02, true, 2.0, 4.0)).toEqual({ time: 2.0, looped: true });
    expect(advanceLoopTime(5.0, false, 2.0, 4.0)).toEqual({ time: 5.0, looped: false });
  });
});
