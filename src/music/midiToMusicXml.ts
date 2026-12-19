import type { MeasureInfo, PianoNote } from '../types/music';

const MIDI_STEP_SHARPS: Array<{ step: string; alter: number }> = [
  { step: 'C', alter: 0 },
  { step: 'C', alter: 1 },
  { step: 'D', alter: 0 },
  { step: 'D', alter: 1 },
  { step: 'E', alter: 0 },
  { step: 'F', alter: 0 },
  { step: 'F', alter: 1 },
  { step: 'G', alter: 0 },
  { step: 'G', alter: 1 },
  { step: 'A', alter: 0 },
  { step: 'A', alter: 1 },
  { step: 'B', alter: 0 },
];

const MIDI_STEP_FLATS: Array<{ step: string; alter: number }> = [
  { step: 'C', alter: 0 },
  { step: 'D', alter: -1 },
  { step: 'D', alter: 0 },
  { step: 'E', alter: -1 },
  { step: 'E', alter: 0 },
  { step: 'F', alter: 0 },
  { step: 'G', alter: -1 },
  { step: 'G', alter: 0 },
  { step: 'A', alter: -1 },
  { step: 'A', alter: 0 },
  { step: 'B', alter: -1 },
  { step: 'B', alter: 0 },
];

const DIVISIONS = 4; // 16th-note resolution per quarter note

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function durationToType(durDiv: number): { type: string; dot: boolean } {
  if (durDiv >= 16) return { type: 'whole', dot: false };
  if (durDiv >= 12) return { type: 'half', dot: true };
  if (durDiv >= 8) return { type: 'half', dot: false };
  if (durDiv >= 6) return { type: 'quarter', dot: true };
  if (durDiv >= 4) return { type: 'quarter', dot: false };
  if (durDiv >= 3) return { type: 'eighth', dot: true };
  if (durDiv >= 2) return { type: 'eighth', dot: false };
  return { type: '16th', dot: false };
}

function splitDurationIntoChunks(totalDiv: number): number[] {
  const allowed = [16, 12, 8, 6, 4, 3, 2, 1];
  const chunks: number[] = [];
  let remaining = Math.max(1, Math.round(totalDiv));
  while (remaining > 0) {
    const pick = allowed.find((v) => v <= remaining) ?? 1;
    chunks.push(pick);
    remaining -= pick;
  }
  return chunks;
}

function buildNoteXml(
  note: PianoNote,
  durDiv: number,
  staff: 1 | 2,
  voice: 1 | 2,
  isChord: boolean,
  preferFlat: boolean,
  tieStart: boolean,
  tieStop: boolean,
): string {
  const pitchClass = ((note.midi % 12) + 12) % 12;
  const octave = Math.floor(note.midi / 12) - 1;
  const table = preferFlat ? MIDI_STEP_FLATS : MIDI_STEP_SHARPS;
  const { step, alter } = table[pitchClass];
  const { type, dot } = durationToType(durDiv);

  const tieTags = `${tieStop ? '<tie type="stop"/>' : ''}${tieStart ? '<tie type="start"/>' : ''}`;
  const notationTies =
    tieStart || tieStop
      ? `<notations>${tieStop ? '<tied type="stop"/>' : ''}${tieStart ? '<tied type="start"/>' : ''}</notations>`
      : '';

  return `<note>${isChord ? '<chord/>' : ''}<pitch><step>${step}</step>${alter !== 0 ? `<alter>${alter}</alter>` : ''}<octave>${octave}</octave></pitch><duration>${durDiv}</duration>${tieTags}<voice>${voice}</voice><type>${type}</type>${dot ? '<dot/>' : ''}<staff>${staff}</staff>${notationTies}</note>`;
}

function buildRestXml(durDiv: number, staff: 1 | 2, voice: 1 | 2): string {
  const chunks = splitDurationIntoChunks(durDiv);
  return chunks
    .map((chunk) => {
      const { type, dot } = durationToType(chunk);
      return `<note><rest/><duration>${chunk}</duration><voice>${voice}</voice><type>${type}</type>${dot ? '<dot/>' : ''}<staff>${staff}</staff></note>`;
    })
    .join('');
}

function renderStaffMeasure(
  staffNotes: PianoNote[],
  measureStart: number,
  measureDurSec: number,
  measureDivs: number,
  staff: 1 | 2,
  voice: 1 | 2,
  preferFlat: boolean,
): string {
  const quantSecToDiv = (sec: number) =>
    Math.max(0, Math.min(measureDivs, Math.round((sec / measureDurSec) * measureDivs)));

  // Group simultaneous quantized start positions
  const byStart = new Map<number, PianoNote[]>();
  for (const n of staffNotes) {
    const startDiv = quantSecToDiv(n.startTime - measureStart);
    if (startDiv >= measureDivs) continue;
    const list = byStart.get(startDiv) ?? [];
    list.push(n);
    byStart.set(startDiv, list);
  }

  const starts = Array.from(byStart.keys()).sort((a, b) => a - b);
  if (starts.length === 0) {
    return buildRestXml(measureDivs, staff, voice);
  }

  const parts: string[] = [];
  let cursor = 0;

  for (let i = 0; i < starts.length; i += 1) {
    const startDiv = starts[i];
    if (startDiv > cursor) {
      parts.push(buildRestXml(startDiv - cursor, staff, voice));
      cursor = startDiv;
    }

    const nextStartDiv = i + 1 < starts.length ? starts[i + 1] : measureDivs;
    const group = byStart.get(startDiv)!;
    group.sort((a, b) => a.midi - b.midi);

    // Limit chord display duration to gap until next onset so single-voice stays strictly aligned
    const rawGroupDurDiv = Math.max(
      1,
      Math.round(
        (Math.max(...group.map((g) => g.duration)) / measureDurSec) * measureDivs,
      ),
    );
    const maxSlotDur = Math.max(1, nextStartDiv - startDiv);
    const slotDur = Math.min(rawGroupDurDiv, maxSlotDur);

    const chunks = splitDurationIntoChunks(slotDur);
    for (let c = 0; c < chunks.length; c += 1) {
      const chunkDur = chunks[c];
      const tieStart = c < chunks.length - 1;
      const tieStop = c > 0;
      for (let g = 0; g < group.length; g += 1) {
        parts.push(
          buildNoteXml(group[g], chunkDur, staff, voice, g > 0, preferFlat, tieStart, tieStop),
        );
      }
    }
    cursor = startDiv + slotDur;

    if (cursor < nextStartDiv) {
      parts.push(buildRestXml(nextStartDiv - cursor, staff, voice));
      cursor = nextStartDiv;
    }
  }

  if (cursor < measureDivs) {
    parts.push(buildRestXml(measureDivs - cursor, staff, voice));
  }

  return parts.join('');
}

/**
 * Generates clean, valid 2-staff Piano Grand Staff MusicXML from parsed MIDI notes
 * so uploaded `.mid` files also render synchronized sheet music inside OSMD.
 */
export function midiToMusicXml(
  title: string,
  composer: string,
  notes: PianoNote[],
  measures: MeasureInfo[],
): string {
  const maxMeasures = Math.min(measures.length, 200);
  const measureXmls: string[] = [];

  for (let i = 0; i < maxMeasures; i += 1) {
    const m = measures[i];
    const prev = i > 0 ? measures[i - 1] : null;
    const measureDurSec = Math.max(0.1, m.endTime - m.startTime);
    const measureDivs = Math.max(1, Math.round(m.timeSignatureNumerator * (4 / m.timeSignatureDenominator) * DIVISIONS));
    const preferFlat = m.keyFifths < 0;

    const attributesNeeded =
      i === 0 ||
      prev!.timeSignatureNumerator !== m.timeSignatureNumerator ||
      prev!.timeSignatureDenominator !== m.timeSignatureDenominator ||
      prev!.keyFifths !== m.keyFifths;

    let attrs = '';
    if (attributesNeeded) {
      const firstOnly =
        i === 0
          ? `<divisions>${DIVISIONS}</divisions>`
          : '';
      const clefs =
        i === 0
          ? `<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>`
          : '';
      attrs = `<attributes>${firstOnly}<key><fifths>${m.keyFifths}</fifths></key><time><beats>${m.timeSignatureNumerator}</beats><beat-type>${m.timeSignatureDenominator}</beat-type></time>${clefs}</attributes>`;
    }

    const tempoDir =
      i === 0 || Math.abs(prev!.tempoBpm - m.tempoBpm) > 1
        ? `<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${Math.round(m.tempoBpm)}</per-minute></metronome></direction-type><sound tempo="${Math.round(m.tempoBpm)}"/></direction>`
        : '';

    const rhNotes = notes.filter(
      (n) => n.hand === 'right' && n.startTime >= m.startTime - 0.01 && n.startTime < m.endTime - 0.01,
    );
    const lhNotes = notes.filter(
      (n) => n.hand === 'left' && n.startTime >= m.startTime - 0.01 && n.startTime < m.endTime - 0.01,
    );

    const rhXml = renderStaffMeasure(rhNotes, m.startTime, measureDurSec, measureDivs, 1, 1, preferFlat);
    const lhXml = renderStaffMeasure(lhNotes, m.startTime, measureDurSec, measureDivs, 2, 2, preferFlat);

    measureXmls.push(
      `<measure number="${m.number}">${attrs}${tempoDir}${rhXml}<backup><duration>${measureDivs}</duration></backup>${lhXml}</measure>`,
    );
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="3.1">
  <work><work-title>${escapeXml(title)}</work-title></work>
  <identification><creator type="composer">${escapeXml(composer)}</creator></identification>
  <part-list>
    <score-part id="P1"><part-name>Piano</part-name></score-part>
  </part-list>
  <part id="P1">
    ${measureXmls.join('\n    ')}
  </part>
</score-partwise>`;
}
