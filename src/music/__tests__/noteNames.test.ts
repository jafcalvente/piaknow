import { describe, expect, it } from 'vitest';
import { formatNoteName, isBlackKey, midiToOctave } from '../noteNames';

describe('noteNames', () => {
  it('formats natural notes in Do-Re-Mi (solfege) and C-D-E (letter)', () => {
    expect(formatNoteName(60, 'solfege', { includeOctave: true })).toBe('Do4');
    expect(formatNoteName(60, 'letter', { includeOctave: true })).toBe('C4');
    expect(formatNoteName(62, 'solfege')).toBe('Re');
    expect(formatNoteName(64, 'solfege')).toBe('Mi');
    expect(formatNoteName(71, 'solfege')).toBe('Si');
    expect(formatNoteName(71, 'letter')).toBe('B');
    expect(formatNoteName(60, 'none')).toBe('');
  });

  it('supports sharps and flats based on preferFlats', () => {
    expect(formatNoteName(63, 'solfege', { preferFlats: false })).toBe('Re#');
    expect(formatNoteName(63, 'solfege', { preferFlats: true })).toBe('Mib');
    expect(formatNoteName(63, 'letter', { preferFlats: true })).toBe('Eb');
    expect(formatNoteName(66, 'solfege', { preferFlats: true })).toBe('Solb');
    expect(formatNoteName(70, 'solfege', { preferFlats: true })).toBe('Sib');
  });

  it('correctly classifies standard 88-key bounds A0 (21) and C8 (108)', () => {
    expect(formatNoteName(21, 'solfege', { includeOctave: true })).toBe('La0');
    expect(formatNoteName(21, 'letter', { includeOctave: true })).toBe('A0');
    expect(formatNoteName(108, 'solfege', { includeOctave: true })).toBe('Do8');
    expect(formatNoteName(108, 'letter', { includeOctave: true })).toBe('C8');
    expect(midiToOctave(60)).toBe(4);
    expect(isBlackKey(61)).toBe(true);
    expect(isBlackKey(60)).toBe(false);
  });
});
