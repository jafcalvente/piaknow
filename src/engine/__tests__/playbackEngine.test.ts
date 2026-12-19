import { describe, expect, it } from 'vitest';
import type { PianoNote } from '../../types/music';
import {
  advanceLoopTime,
  applyWaitModeNoteHit,
  getActiveKeyStatesAtTime,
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

  it('adds a visual micro-release gap and sets isRepeat on back-to-back identical notes', () => {
    const repeated: PianoNote[] = [
      { id: 'r1', midi: 64, startTime: 0.0, duration: 0.5, velocity: 80, hand: 'right', measureNumber: 1 },
      { id: 'r2', midi: 64, startTime: 0.5, duration: 0.5, velocity: 80, hand: 'right', measureNumber: 1 },
    ];

    // Mid first note: active with noteId r1, not a repeat
    const first = getActiveKeyStatesAtTime(repeated, 0.2, true, true);
    expect(first.get(64)).toEqual({ hand: 'right', noteId: 'r1', isRepeat: false });

    // Right before second note (within 40ms micro-gap): visibly released
    const gap = getActiveKeyStatesAtTime(repeated, 0.48, true, true);
    expect(gap.has(64)).toBe(false);

    // At second note onset: active with new noteId r2 and isRepeat=true
    const second = getActiveKeyStatesAtTime(repeated, 0.51, true, true);
    expect(second.get(64)).toEqual({ hand: 'right', noteId: 'r2', isRepeat: true });
  });
});
