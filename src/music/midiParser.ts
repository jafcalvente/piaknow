import { Midi } from '@tonejs/midi';
import type { Hand, MeasureInfo, ParsedScore, PianoNote } from '../types/music';
import { midiToMusicXml } from './midiToMusicXml';
import { KAWAI_MAX_MIDI, KAWAI_MIN_MIDI } from './pianoLayout';

export function parseMidiFile(
  buffer: ArrayBuffer,
  options: { id?: string; fallbackTitle?: string } = {},
): ParsedScore {
  const midi = new Midi(buffer);

  const nonEmptyTracks = midi.tracks.filter(
    (track) => track.channel !== 9 && track.notes.length > 0,
  );

  if (nonEmptyTracks.length === 0) {
    throw new Error('El archivo MIDI no contiene notas de piano reproducibles.');
  }

  // Decide hand assignment: if exactly 2 melodic tracks, higher average pitch = right hand
  const trackAvgPitch = nonEmptyTracks.map((t) => {
    const sum = t.notes.reduce((acc, n) => acc + n.midi, 0);
    return sum / t.notes.length;
  });

  let rhTrackIdx = -1;
  let lhTrackIdx = -1;
  if (nonEmptyTracks.length === 2) {
    if (trackAvgPitch[0] >= trackAvgPitch[1]) {
      rhTrackIdx = 0;
      lhTrackIdx = 1;
    } else {
      rhTrackIdx = 1;
      lhTrackIdx = 0;
    }
  }

  const initialTempo = midi.header.tempos[0]?.bpm ?? 120;
  const tempoBpm = Math.max(20, Math.min(300, initialTempo));
  const firstTimeSig = midi.header.timeSignatures[0]?.timeSignature ?? [4, 4];
  const timeNum = firstTimeSig[0] || 4;
  const timeDen = firstTimeSig[1] || 4;
  const secondsPerQuarter = 60 / tempoBpm;
  const measureDuration = timeNum * (4 / timeDen) * secondsPerQuarter;

  const rawNotes: Array<{
    midi: number;
    startTime: number;
    duration: number;
    velocity: number;
    hand: Hand;
  }> = [];

  for (let tIdx = 0; tIdx < nonEmptyTracks.length; tIdx += 1) {
    const track = nonEmptyTracks[tIdx];
    const isLeftName = /\b(left|lh|bass|mano izquierda)\b/i.test(track.name);
    const isRightName = /\b(right|rh|treble|melody|mano derecha)\b/i.test(track.name);

    for (const n of track.notes) {
      const pitch = Math.max(KAWAI_MIN_MIDI, Math.min(KAWAI_MAX_MIDI, Math.round(n.midi)));
      let hand: Hand;
      if (isLeftName && !isRightName) {
        hand = 'left';
      } else if (isRightName && !isLeftName) {
        hand = 'right';
      } else if (tIdx === rhTrackIdx) {
        hand = 'right';
      } else if (tIdx === lhTrackIdx) {
        hand = 'left';
      } else {
        hand = pitch >= 60 ? 'right' : 'left';
      }

      rawNotes.push({
        midi: pitch,
        startTime: Math.max(0, n.time),
        duration: Math.max(0.05, n.duration),
        velocity: Math.max(1, Math.min(127, Math.round(n.velocity * 127))),
        hand,
      });
    }
  }

  rawNotes.sort((a, b) => {
    if (Math.abs(a.startTime - b.startTime) > 0.001) return a.startTime - b.startTime;
    if (a.hand !== b.hand) return a.hand === 'left' ? -1 : 1;
    return a.midi - b.midi;
  });

  const lastNoteEnd = Math.max(...rawNotes.map((n) => n.startTime + n.duration));
  const measureCount = Math.max(1, Math.ceil(lastNoteEnd / measureDuration));

  const measures: MeasureInfo[] = [];
  for (let m = 0; m < measureCount; m += 1) {
    measures.push({
      number: m + 1,
      startTime: m * measureDuration,
      endTime: (m + 1) * measureDuration,
      timeSignatureNumerator: timeNum,
      timeSignatureDenominator: timeDen,
      tempoBpm,
      keyFifths: 0,
    });
  }

  const notes: PianoNote[] = rawNotes.map((n, idx) => ({
    id: `m-${idx}`,
    midi: n.midi,
    startTime: n.startTime,
    duration: n.duration,
    velocity: n.velocity,
    hand: n.hand,
    measureNumber: Math.min(measureCount, Math.floor(n.startTime / measureDuration) + 1),
    preferFlat: false,
  }));

  const minMidi = Math.min(...notes.map((n) => n.midi));
  const maxMidi = Math.max(...notes.map((n) => n.midi));
  const title = midi.name?.trim() || options.fallbackTitle || 'Archivo MIDI';
  const composer = 'Importado desde MIDI';

  const musicXml = midiToMusicXml(title, composer, notes, measures);

  return {
    id: options.id ?? `midi-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title,
    composer,
    musicXml,
    isGeneratedSheetFromMidi: true,
    strippedNonPianoParts: false,
    notes,
    measures,
    duration: Math.max(measureCount * measureDuration, lastNoteEnd),
    tempoBpm,
    keyFifths: 0,
    minMidi,
    maxMidi,
  };
}
