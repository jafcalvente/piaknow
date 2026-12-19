import { Midi } from '@tonejs/midi';
import { describe, expect, it } from 'vitest';
import { parseMidiFile } from '../midiParser';
import { parseMusicXml } from '../musicXmlParser';

describe('midiParser', () => {
  it('parses a synthetic two-track piano MIDI and generates valid MusicXML', () => {
    const midi = new Midi();
    midi.header.setTempo(120);
    midi.header.timeSignatures.push({ ticks: 0, timeSignature: [4, 4] });

    const rh = midi.addTrack();
    rh.name = 'Right Hand';
    rh.addNote({ midi: 64, time: 0, duration: 0.5, velocity: 0.8 });
    rh.addNote({ midi: 67, time: 0.5, duration: 0.5, velocity: 0.8 });

    const lh = midi.addTrack();
    lh.name = 'Left Hand';
    lh.addNote({ midi: 48, time: 0, duration: 1.0, velocity: 0.7 });

    const bytes = midi.toArray();
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const buffer: ArrayBuffer = copy.buffer;

    const parsed = parseMidiFile(buffer, { fallbackTitle: 'Test MIDI' });
    expect(parsed.isGeneratedSheetFromMidi).toBe(true);
    expect(parsed.notes).toHaveLength(3);
    expect(parsed.notes.filter((n) => n.hand === 'right')).toHaveLength(2);
    expect(parsed.notes.filter((n) => n.hand === 'left')).toHaveLength(1);

    // Ensure generated MusicXML itself re-parses cleanly
    const reparsed = parseMusicXml(parsed.musicXml);
    expect(reparsed.notes.length).toBeGreaterThanOrEqual(3);
  });
});
