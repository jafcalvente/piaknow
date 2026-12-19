import type { NoteNamingMode } from '../types/music';

const SOLFEGE_SHARPS = [
  'Do',
  'Do#',
  'Re',
  'Re#',
  'Mi',
  'Fa',
  'Fa#',
  'Sol',
  'Sol#',
  'La',
  'La#',
  'Si',
] as const;

const SOLFEGE_FLATS = [
  'Do',
  'Reb',
  'Re',
  'Mib',
  'Mi',
  'Fa',
  'Solb',
  'Sol',
  'Lab',
  'La',
  'Sib',
  'Si',
] as const;

const LETTER_SHARPS = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
] as const;

const LETTER_FLATS = [
  'C',
  'Db',
  'D',
  'Eb',
  'E',
  'F',
  'Gb',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
] as const;

const BLACK_KEY_PITCH_CLASSES = new Set([1, 3, 6, 8, 10]);

export function isBlackKey(midi: number): boolean {
  const pitchClass = ((midi % 12) + 12) % 12;
  return BLACK_KEY_PITCH_CLASSES.has(pitchClass);
}

export function midiToOctave(midi: number): number {
  return Math.floor(midi / 12) - 1;
}

export interface FormatNoteOptions {
  includeOctave?: boolean;
  preferFlats?: boolean;
}

export function formatNoteName(
  midi: number,
  mode: NoteNamingMode,
  options: FormatNoteOptions = {},
): string {
  if (mode === 'none') return '';
  const { includeOctave = false, preferFlats = false } = options;
  const pitchClass = ((midi % 12) + 12) % 12;

  const table =
    mode === 'solfege'
      ? preferFlats
        ? SOLFEGE_FLATS
        : SOLFEGE_SHARPS
      : preferFlats
        ? LETTER_FLATS
        : LETTER_SHARPS;

  const base = table[pitchClass];
  return includeOctave ? `${base}${midiToOctave(midi)}` : base;
}

export function formatKeySignatureLabel(fifths: number, mode: NoteNamingMode): string {
  if (fifths === 0) return mode === 'solfege' ? 'Do M / La m' : 'C / Am';
  if (fifths > 0) {
    const label = `${fifths} ${fifths === 1 ? 'sostenido' : 'sostenidos'}`;
    return label;
  }
  const abs = Math.abs(fifths);
  return `${abs} ${abs === 1 ? 'bemol' : 'bemoles'}`;
}

export function formatTimeSeconds(seconds: number): string {
  const clamped = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
