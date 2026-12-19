import { isBlackKey } from './noteNames';

/** Standard 88-key Kawai KDP 120 range: A0 (21) to C8 (108) */
export const KAWAI_MIN_MIDI = 21;
export const KAWAI_MAX_MIDI = 108;
export const KAWAI_TOTAL_KEYS = KAWAI_MAX_MIDI - KAWAI_MIN_MIDI + 1; // 88

export interface KeyLayoutEntry {
  midi: number;
  isBlack: boolean;
  /** Normalized left edge in [0, 1] */
  x: number;
  /** Normalized width in (0, 1] */
  width: number;
  /** Normalized center X in [0, 1] */
  centerX: number;
  /** White-key index (0-based within layout) for white keys, -1 for black */
  whiteIndex: number;
}

export interface PianoLayout {
  minMidi: number;
  maxMidi: number;
  whiteCount: number;
  blackCount: number;
  whiteWidth: number;
  blackWidth: number;
  keys: KeyLayoutEntry[];
  whiteKeys: KeyLayoutEntry[];
  blackKeys: KeyLayoutEntry[];
  byMidi: Map<number, KeyLayoutEntry>;
}

/**
 * Authentic acoustic piano black-key center offsets relative to the boundary
 * between the preceding white key and the following white key, expressed as
 * a fraction of one white key width.
 * Negative shifts left; positive shifts right.
 */
const BLACK_KEY_BOUNDARY_OFFSETS: Record<number, number> = {
  1: -0.08, // C# / Db sits slightly left of C|D boundary
  3: 0.08,  // D# / Eb sits slightly right of D|E boundary
  6: -0.1,  // F# / Gb sits slightly left of F|G boundary
  8: 0,     // G# / Ab sits centered on G|A boundary
  10: 0.1,  // A# / Bb sits slightly right of A|B boundary
};

const BLACK_TO_WHITE_WIDTH_RATIO = 0.62;

/**
 * Computes normalized [0..1] geometry for all piano keys in [minMidi, maxMidi].
 * Shared between FallingNotesCanvas and PianoKeyboard to guarantee pixel-exact alignment.
 */
export function computePianoLayout(
  rawMinMidi: number = KAWAI_MIN_MIDI,
  rawMaxMidi: number = KAWAI_MAX_MIDI,
): PianoLayout {
  let minMidi = Math.max(KAWAI_MIN_MIDI, Math.min(KAWAI_MAX_MIDI, Math.floor(rawMinMidi)));
  let maxMidi = Math.max(minMidi, Math.min(KAWAI_MAX_MIDI, Math.floor(rawMaxMidi)));

  // Snap outer edges to white keys so the keyboard never clips a half black key
  if (isBlackKey(minMidi) && minMidi > KAWAI_MIN_MIDI) minMidi -= 1;
  if (isBlackKey(maxMidi) && maxMidi < KAWAI_MAX_MIDI) maxMidi += 1;

  const whiteMidis: number[] = [];
  for (let m = minMidi; m <= maxMidi; m += 1) {
    if (!isBlackKey(m)) whiteMidis.push(m);
  }

  const whiteCount = whiteMidis.length;
  const whiteWidth = 1 / whiteCount;
  const blackWidth = whiteWidth * BLACK_TO_WHITE_WIDTH_RATIO;

  const whiteKeys: KeyLayoutEntry[] = [];
  const blackKeys: KeyLayoutEntry[] = [];
  const keys: KeyLayoutEntry[] = [];
  const byMidi = new Map<number, KeyLayoutEntry>();

  let currentWhiteIdx = 0;

  for (let m = minMidi; m <= maxMidi; m += 1) {
    const black = isBlackKey(m);
    if (!black) {
      const x = currentWhiteIdx * whiteWidth;
      const entry: KeyLayoutEntry = {
        midi: m,
        isBlack: false,
        x,
        width: whiteWidth,
        centerX: x + whiteWidth / 2,
        whiteIndex: currentWhiteIdx,
      };
      whiteKeys.push(entry);
      keys.push(entry);
      byMidi.set(m, entry);
      currentWhiteIdx += 1;
    } else {
      const pitchClass = ((m % 12) + 12) % 12;
      const offsetRatio = BLACK_KEY_BOUNDARY_OFFSETS[pitchClass] ?? 0;
      const boundaryX = currentWhiteIdx * whiteWidth;
      const centerX = boundaryX + offsetRatio * whiteWidth;
      const x = centerX - blackWidth / 2;
      const entry: KeyLayoutEntry = {
        midi: m,
        isBlack: true,
        x,
        width: blackWidth,
        centerX,
        whiteIndex: -1,
      };
      blackKeys.push(entry);
      keys.push(entry);
      byMidi.set(m, entry);
    }
  }

  return {
    minMidi,
    maxMidi,
    whiteCount,
    blackCount: blackKeys.length,
    whiteWidth,
    blackWidth,
    keys,
    whiteKeys,
    blackKeys,
    byMidi,
  };
}

/**
 * Expands a song's [minNoteMidi, maxNoteMidi] range outward by 2 white keys
 * on each side (at least ~2 octaves wide) while clamped to the Kawai KDP 120 88 keys.
 */
export function computeSongKeyRange(
  minNoteMidi: number,
  maxNoteMidi: number,
  whitePadding: number = 2,
): { minMidi: number; maxMidi: number } {
  let lo = Math.max(KAWAI_MIN_MIDI, Math.min(KAWAI_MAX_MIDI, Math.floor(minNoteMidi)));
  let hi = Math.max(lo, Math.min(KAWAI_MAX_MIDI, Math.floor(maxNoteMidi)));

  // Pad outward by white keys on the left
  let addedLeft = 0;
  while (lo > KAWAI_MIN_MIDI && addedLeft < whitePadding) {
    lo -= 1;
    if (!isBlackKey(lo)) addedLeft += 1;
  }
  while (lo > KAWAI_MIN_MIDI && isBlackKey(lo)) lo -= 1;

  // Pad outward by white keys on the right
  let addedRight = 0;
  while (hi < KAWAI_MAX_MIDI && addedRight < whitePadding) {
    hi += 1;
    if (!isBlackKey(hi)) addedRight += 1;
  }
  while (hi < KAWAI_MAX_MIDI && isBlackKey(hi)) hi += 1;

  // Ensure a reasonable minimum span of ~2 octaves (24 semitones)
  while (hi - lo < 24 && (lo > KAWAI_MIN_MIDI || hi < KAWAI_MAX_MIDI)) {
    if (lo > KAWAI_MIN_MIDI) {
      lo -= 1;
      while (lo > KAWAI_MIN_MIDI && isBlackKey(lo)) lo -= 1;
    }
    if (hi - lo < 24 && hi < KAWAI_MAX_MIDI) {
      hi += 1;
      while (hi < KAWAI_MAX_MIDI && isBlackKey(hi)) hi += 1;
    }
  }

  return { minMidi: lo, maxMidi: hi };
}
