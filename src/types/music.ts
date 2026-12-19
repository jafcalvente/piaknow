export type Hand = 'right' | 'left';

export type NoteNamingMode = 'solfege' | 'letter' | 'none';

export type KeyboardViewMode = 'full88' | 'songRange';

export type AudioStatus = 'idle' | 'loading' | 'ready' | 'fallback';

export interface PianoNote {
  /** Unique deterministic ID for this note event */
  id: string;
  /** MIDI pitch number (21 = A0 / La0, 60 = C4 / Do4, 108 = C8 / Do8) */
  midi: number;
  /** Start time in seconds at 100% playback speed */
  startTime: number;
  /** Duration in seconds at 100% playback speed */
  duration: number;
  /** MIDI velocity 0..127 */
  velocity: number;
  /** Assigned hand for visual coloring and separate-hand practice */
  hand: Hand;
  /** 1-based measure number */
  measureNumber: number;
  /** Voice number (optional metadata from MusicXML) */
  voice?: number;
  /** Explicit accidental preference derived from MusicXML alter (-1 flat, +1 sharp) */
  preferFlat?: boolean;
}

export interface MeasureInfo {
  /** 1-based measure number */
  number: number;
  /** Start time in seconds at 100% playback speed */
  startTime: number;
  /** End time in seconds at 100% playback speed */
  endTime: number;
  /** Beats per measure (numerator) */
  timeSignatureNumerator: number;
  /** Beat unit (denominator) */
  timeSignatureDenominator: number;
  /** Quarter-note BPM active in this measure */
  tempoBpm: number;
  /** Key signature fifths (-7..+7, negative = flats) */
  keyFifths: number;
}

export interface ParsedScore {
  id: string;
  title: string;
  composer: string;
  /** Cleaned piano-only MusicXML string for OSMD rendering */
  musicXml: string;
  /** True when the MusicXML was generated from an uploaded MIDI file */
  isGeneratedSheetFromMidi: boolean;
  /** True if the imported MusicXML had non-piano parts (e.g. vocals/guitar) that were stripped */
  strippedNonPianoParts: boolean;
  /** Origin format of this score */
  sourceFormat?: 'musicxml' | 'midi' | 'pdf';
  /** All parsed notes sorted by startTime, then midi ascending */
  notes: PianoNote[];
  /** Linear measure timeline */
  measures: MeasureInfo[];
  /** Total score duration in seconds */
  duration: number;
  /** Primary/initial tempo in BPM (quarter notes per minute) */
  tempoBpm: number;
  /** Key signature fifths of first measure (-6 for Eb minor / 6 flats) */
  keyFifths: number;
  /** Lowest MIDI pitch present in the score */
  minMidi: number;
  /** Highest MIDI pitch present in the score */
  maxMidi: number;
}

export interface BuiltInScoreMeta {
  id: string;
  title: string;
  composer: string;
  subtitle: string;
  difficulty: 'Fácil' | 'Intermedio';
  musicXml: string;
}

export interface MidiDeviceInfo {
  id: string;
  name: string;
  manufacturer: string;
  state: 'connected' | 'disconnected';
  isKawai: boolean;
}

export interface WaitModeState {
  active: boolean;
  /** Next index in score.notes waiting to be checked/satisfied */
  nextNoteIndex: number;
  /** MIDI pitches currently required to advance */
  requiredPitches: number[];
  /** MIDI pitches from the current chord already satisfied */
  satisfiedPitches: number[];
  /** Timestamp (seconds) where playback is paused waiting */
  targetTime: number | null;
}

export interface PlaybackState {
  isPlaying: boolean;
  currentTime: number;
  speed: number;
  rightHandEnabled: boolean;
  leftHandEnabled: boolean;
  loopEnabled: boolean;
  loopStartMeasure: number;
  loopEndMeasure: number;
  waitModeEnabled: boolean;
  metronomeEnabled: boolean;
  volume: number;
}
