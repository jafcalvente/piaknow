import type { Hand, MeasureInfo, PianoNote, WaitModeState } from '../types/music';

/** Notes starting within this window (seconds) are grouped into one Wait Mode chord step */
export const WAIT_CHORD_WINDOW_SEC = 0.045;

export function isHandEnabled(
  hand: Hand,
  rightHandEnabled: boolean,
  leftHandEnabled: boolean,
): boolean {
  return hand === 'right' ? rightHandEnabled : leftHandEnabled;
}

export function getMeasureBounds(
  measures: MeasureInfo[],
  startMeasure: number,
  endMeasure: number,
): { startTime: number; endTime: number; clampedStart: number; clampedEnd: number } {
  if (measures.length === 0) {
    return { startTime: 0, endTime: 0, clampedStart: 1, clampedEnd: 1 };
  }
  const clampedStart = Math.max(1, Math.min(measures.length, Math.min(startMeasure, endMeasure)));
  const clampedEnd = Math.max(clampedStart, Math.min(measures.length, Math.max(startMeasure, endMeasure)));
  return {
    startTime: measures[clampedStart - 1].startTime,
    endTime: measures[clampedEnd - 1].endTime,
    clampedStart,
    clampedEnd,
  };
}

export function getMeasureAtTime(measures: MeasureInfo[], timeSec: number): MeasureInfo | null {
  if (measures.length === 0) return null;
  for (let i = 0; i < measures.length; i += 1) {
    const m = measures[i];
    if (timeSec < m.endTime || i === measures.length - 1) {
      return m;
    }
  }
  return measures[measures.length - 1];
}

export function getBeatIndexAtTime(
  measure: MeasureInfo,
  timeSec: number,
): { beatIndex: number; isAccent: boolean } {
  const dur = Math.max(0.05, measure.endTime - measure.startTime);
  const progress = Math.max(0, Math.min(0.9999, (timeSec - measure.startTime) / dur));
  const beatIndex = Math.floor(progress * measure.timeSignatureNumerator);
  return {
    beatIndex,
    isAccent: beatIndex === 0,
  };
}

export function getActiveNotesAtTime(notes: PianoNote[], timeSec: number): PianoNote[] {
  const active: PianoNote[] = [];
  for (const n of notes) {
    if (n.startTime > timeSec) break;
    if (timeSec >= n.startTime && timeSec < n.startTime + n.duration) {
      active.push(n);
    }
  }
  return active;
}

export interface ActiveKeyState {
  hand: Hand;
  noteId: string;
  isRepeat: boolean;
}

/**
 * Computes active piano-key visual state at `timeSec` with a crisp micro-release gap
 * before back-to-back repeated notes on the exact same pitch, so the key visibly lifts
 * and re-strikes instead of staying solidly lit.
 */
export function getActiveKeyStatesAtTime(
  notes: PianoNote[],
  timeSec: number,
  rightHandEnabled: boolean,
  leftHandEnabled: boolean,
): Map<number, ActiveKeyState> {
  const result = new Map<number, ActiveKeyState>();
  const latestStartByMidi = new Map<number, number>();

  for (let i = 0; i < notes.length; i += 1) {
    const n = notes[i];
    if (n.startTime > timeSec) break;
    if (!isHandEnabled(n.hand, rightHandEnabled, leftHandEnabled)) continue;

    const noteEnd = n.startTime + n.duration;
    if (timeSec < n.startTime || timeSec >= noteEnd) continue;

    // Look ahead for an imminent repeat on the same MIDI pitch
    let nextSameStart: number | null = null;
    for (let j = i + 1; j < notes.length; j += 1) {
      const next = notes[j];
      if (next.startTime > noteEnd + 0.065) break;
      if (
        next.midi === n.midi &&
        isHandEnabled(next.hand, rightHandEnabled, leftHandEnabled) &&
        next.startTime > n.startTime + 0.005
      ) {
        nextSameStart = next.startTime;
        break;
      }
    }

    // Apply brief visual lift (40ms, capped at 35% of note duration) right before repeat
    let effectiveEnd = noteEnd;
    if (nextSameStart !== null && n.duration >= 0.08 && nextSameStart - noteEnd <= 0.06) {
      const gap = Math.min(0.04, n.duration * 0.35);
      effectiveEnd = Math.min(effectiveEnd, nextSameStart - gap);
    }

    if (timeSec >= effectiveEnd) continue;

    // Check if this note closely follows a previous enabled note on the same pitch
    let isRepeat = false;
    for (let p = i - 1; p >= 0; p -= 1) {
      const prev = notes[p];
      if (n.startTime - (prev.startTime + prev.duration) > 0.25) {
        if (n.startTime - prev.startTime > 4) break;
        continue;
      }
      if (
        prev.midi === n.midi &&
        isHandEnabled(prev.hand, rightHandEnabled, leftHandEnabled) &&
        prev.startTime + prev.duration >= n.startTime - 0.25
      ) {
        isRepeat = true;
        break;
      }
    }

    // Keep the newest overlapping onset on the same pitch
    const existingStart = latestStartByMidi.get(n.midi) ?? -Infinity;
    if (n.startTime >= existingStart) {
      latestStartByMidi.set(n.midi, n.startTime);
      result.set(n.midi, { hand: n.hand, noteId: n.id, isRepeat });
    }
  }

  return result;
}

export interface WaitTargetGroup {
  targetTime: number;
  requiredPitches: number[];
  firstNoteIndex: number;
  nextNoteIndex: number;
}

/**
 * Finds the next Wait Mode target chord starting at or after `startIndex`
 * for the currently enabled hand(s). Notes within `WAIT_CHORD_WINDOW_SEC`
 * are grouped together as a simultaneous chord.
 */
export function getWaitTargetsAt(
  notes: PianoNote[],
  startIndex: number,
  rightHandEnabled: boolean,
  leftHandEnabled: boolean,
  maxTimeLimit?: number,
): WaitTargetGroup | null {
  let i = Math.max(0, startIndex);
  while (i < notes.length) {
    const note = notes[i];
    if (maxTimeLimit !== undefined && note.startTime >= maxTimeLimit - 0.001) {
      return null;
    }
    if (isHandEnabled(note.hand, rightHandEnabled, leftHandEnabled)) {
      break;
    }
    i += 1;
  }

  if (i >= notes.length) return null;

  const targetTime = notes[i].startTime;
  const pitches = new Set<number>();
  let j = i;

  while (j < notes.length && notes[j].startTime - targetTime <= WAIT_CHORD_WINDOW_SEC) {
    const candidate = notes[j];
    if (
      (maxTimeLimit === undefined || candidate.startTime < maxTimeLimit - 0.001) &&
      isHandEnabled(candidate.hand, rightHandEnabled, leftHandEnabled)
    ) {
      pitches.add(candidate.midi);
    }
    j += 1;
  }

  return {
    targetTime,
    requiredPitches: Array.from(pitches).sort((a, b) => a - b),
    firstNoteIndex: i,
    nextNoteIndex: j,
  };
}

/**
 * Finds the index of the first note whose startTime >= timeSec - tolerance.
 */
export function findNoteIndexAtTime(
  notes: PianoNote[],
  timeSec: number,
  tolerance: number = 0.015,
): number {
  let idx = 0;
  while (idx < notes.length && notes[idx].startTime < timeSec - tolerance) {
    idx += 1;
  }
  return idx;
}

export function createIdleWaitState(nextNoteIndex = 0): WaitModeState {
  return {
    active: false,
    nextNoteIndex,
    requiredPitches: [],
    satisfiedPitches: [],
    targetTime: null,
  };
}

/**
 * Applies a user note press (from Kawai KDP 120 MIDI or clicking the on-screen keyboard)
 * against the active Wait Mode chord. Supports forgiving arpeggiated chord rolls:
 * each required pitch is marked satisfied once hit.
 */
export function applyWaitModeNoteHit(
  state: WaitModeState,
  midi: number,
): { state: WaitModeState; matched: boolean; completedChord: boolean } {
  if (!state.active || state.requiredPitches.length === 0) {
    return { state, matched: false, completedChord: false };
  }
  if (!state.requiredPitches.includes(midi)) {
    return { state, matched: false, completedChord: false };
  }

  const satisfiedSet = new Set(state.satisfiedPitches);
  satisfiedSet.add(midi);
  const completedChord = state.requiredPitches.every((p) => satisfiedSet.has(p));

  if (completedChord) {
    return {
      state: {
        active: false,
        nextNoteIndex: state.nextNoteIndex,
        requiredPitches: [],
        satisfiedPitches: [],
        targetTime: null,
      },
      matched: true,
      completedChord: true,
    };
  }

  return {
    state: {
      ...state,
      satisfiedPitches: Array.from(satisfiedSet).sort((a, b) => a - b),
    },
    matched: true,
    completedChord: false,
  };
}

/**
 * Computes the next playback time accounting for A–B looping.
 */
export function advanceLoopTime(
  nextTime: number,
  loopEnabled: boolean,
  loopStartTime: number,
  loopEndTime: number,
): { time: number; looped: boolean } {
  if (loopEnabled && loopEndTime > loopStartTime && nextTime >= loopEndTime) {
    return { time: loopStartTime, looped: true };
  }
  return { time: nextTime, looped: false };
}
