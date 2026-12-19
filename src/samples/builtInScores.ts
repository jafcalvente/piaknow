import type { BuiltInScoreMeta } from '../types/music';

/**
 * Helper to concisely build valid 2-staff Piano Grand Staff MusicXML measure blocks
 * without hand-writing repetitive boilerplate.
 */
interface XmlNoteSpec {
  step?: string;
  alter?: number;
  octave?: number;
  dur: number;
  type: string;
  dot?: boolean;
  chord?: boolean;
  rest?: boolean;
  staff: 1 | 2;
  voice: 1 | 2;
  tieStart?: boolean;
  tieStop?: boolean;
}

function nXml(s: XmlNoteSpec): string {
  const chord = s.chord ? '<chord/>' : '';
  const content = s.rest
    ? '<rest/>'
    : `<pitch><step>${s.step}</step>${s.alter ? `<alter>${s.alter}</alter>` : ''}<octave>${s.octave}</octave></pitch>`;
  const tieTags = `${s.tieStop ? '<tie type="stop"/>' : ''}${s.tieStart ? '<tie type="start"/>' : ''}`;
  const dot = s.dot ? '<dot/>' : '';
  const notations =
    s.tieStart || s.tieStop
      ? `<notations>${s.tieStop ? '<tied type="stop"/>' : ''}${s.tieStart ? '<tied type="start"/>' : ''}</notations>`
      : '';
  return `<note>${chord}${content}<duration>${s.dur}</duration>${tieTags}<voice>${s.voice}</voice><type>${s.type}</type>${dot}<staff>${s.staff}</staff>${notations}</note>`;
}

function wrapScore(title: string, composer: string, measuresXml: string[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="3.1">
  <work><work-title>${title}</work-title></work>
  <identification><creator type="composer">${composer}</creator></identification>
  <part-list>
    <score-part id="P1"><part-name>Piano</part-name></score-part>
  </part-list>
  <part id="P1">
    ${measuresXml.join('\n    ')}
  </part>
</score-partwise>`;
}

function note(
  step: string,
  octave: number,
  dur: number,
  type: string,
  staff: 1 | 2,
  opts: Partial<Pick<XmlNoteSpec, 'alter' | 'dot' | 'chord' | 'tieStart' | 'tieStop' | 'voice'>> = {},
): string {
  return nXml({
    step,
    octave,
    dur,
    type,
    staff,
    voice: opts.voice ?? (staff === 1 ? 1 : 2),
    alter: opts.alter,
    dot: opts.dot,
    chord: opts.chord,
    tieStart: opts.tieStart,
    tieStop: opts.tieStop,
  });
}

function rest(dur: number, type: string, staff: 1 | 2, dot = false): string {
  return nXml({ rest: true, dur, type, staff, voice: staff === 1 ? 1 : 2, dot });
}

function attrsFirst(divisions: number, fifths: number, beats: number, beatType: number, bpm: number): string {
  return `<attributes><divisions>${divisions}</divisions><key><fifths>${fifths}</fifths></key><time><beats>${beats}</beats><beat-type>${beatType}</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${bpm}</per-minute></metronome></direction-type><sound tempo="${bpm}"/></direction>`;
}

// =====================================================================
// 1. Para Elisa (Für Elise) — L. van Beethoven (A minor, 3/8, 17 measures w/ pickup)
// divisions=2 => 16th=1, 8th=2, quarter=4, measure(3/8)=6
// =====================================================================
function buildFurElise(): string {
  const m = (num: number, rh: string[], lh: string[], measureDur = 6, first = false) =>
    `<measure number="${num}">${first ? attrsFirst(2, 0, 3, 8, 66) : ''}${rh.join('')}<backup><duration>${measureDur}</duration></backup>${lh.join('')}</measure>`;

  const e = (s: string, o: number, alt = 0) => note(s, o, 1, '16th', 1, { alter: alt });
  const lh8 = (s: string, o: number, alt = 0) => note(s, o, 1, '16th', 2, { alter: alt });

  // Measure 0 (anacrusis / pickup of 2 16ths = 1 eighth)
  const m1 = m(1, [e('E', 5), e('D', 5, 1)], [rest(2, 'eighth', 2)], 2, true);
  // m2: E5 D#5 E5 B4 D5 C5 | rest
  const m2 = m(2, [e('E', 5), e('D', 5, 1), e('E', 5), e('B', 4), e('D', 5), e('C', 5)], [rest(4, 'quarter', 2), rest(2, 'eighth', 2)]);
  // m3: A4(8th) rest(16th) C4 E4 A4 | A2 E3 A3 rest
  const m3 = m(3, [note('A', 4, 2, 'eighth', 1), rest(1, '16th', 1), e('C', 4), e('E', 4), e('A', 4)], [lh8('A', 2), lh8('E', 3), lh8('A', 3), rest(3, 'eighth', 2, true)]);
  // m4: B4(8th) rest(16th) E4 G#4 B4 | E2 E3 G#3 rest
  const m4 = m(4, [note('B', 4, 2, 'eighth', 1), rest(1, '16th', 1), e('E', 4), e('G', 4, 1), e('B', 4)], [lh8('E', 2), lh8('E', 3), lh8('G', 3, 1), rest(3, 'eighth', 2, true)]);
  // m5: C5(8th) rest(16th) E4 E5 D#5 | A2 E3 A3 rest
  const m5 = m(5, [note('C', 5, 2, 'eighth', 1), rest(1, '16th', 1), e('E', 4), e('E', 5), e('D', 5, 1)], [lh8('A', 2), lh8('E', 3), lh8('A', 3), rest(3, 'eighth', 2, true)]);
  // m6: E5 D#5 E5 B4 D5 C5
  const m6 = m(6, [e('E', 5), e('D', 5, 1), e('E', 5), e('B', 4), e('D', 5), e('C', 5)], [rest(4, 'quarter', 2), rest(2, 'eighth', 2)]);
  // m7: A4(8th) rest C4 E4 A4 | A2 E3 A3
  const m7 = m(7, [note('A', 4, 2, 'eighth', 1), rest(1, '16th', 1), e('C', 4), e('E', 4), e('A', 4)], [lh8('A', 2), lh8('E', 3), lh8('A', 3), rest(3, 'eighth', 2, true)]);
  // m8: B4(8th) rest E4 C5 B4 | E2 E3 G#3
  const m8 = m(8, [note('B', 4, 2, 'eighth', 1), rest(1, '16th', 1), e('E', 4), e('C', 5), e('B', 4)], [lh8('E', 2), lh8('E', 3), lh8('G', 3, 1), rest(3, 'eighth', 2, true)]);
  // m9: A4(quarter) B4 C5 D5 | A2 E3 A3 rest
  const m9 = m(9, [note('A', 4, 2, 'eighth', 1), rest(1, '16th', 1), e('B', 4), e('C', 5), e('D', 5)], [lh8('A', 2), lh8('E', 3), lh8('A', 3), rest(3, 'eighth', 2, true)]);
  // m10: E5(8th.) G4 F5 E5 | C3 G3 C4
  const m10 = m(10, [note('E', 5, 3, 'eighth', 1, { dot: true }), e('G', 4), e('F', 5), e('E', 5)], [lh8('C', 3), lh8('G', 3), lh8('C', 4), rest(3, 'eighth', 2, true)]);
  // m11: D5(8th.) F4 E5 D5 | G2 G3 B3
  const m11 = m(11, [note('D', 5, 3, 'eighth', 1, { dot: true }), e('F', 4), e('E', 5), e('D', 5)], [lh8('G', 2), lh8('G', 3), lh8('B', 3), rest(3, 'eighth', 2, true)]);
  // m12: C5(8th.) E4 D5 C5 | A2 E3 A3
  const m12 = m(12, [note('C', 5, 3, 'eighth', 1, { dot: true }), e('E', 4), e('D', 5), e('C', 5)], [lh8('A', 2), lh8('E', 3), lh8('A', 3), rest(3, 'eighth', 2, true)]);
  // m13: B4(8th) rest(16th) E4 E5 D#5 | E2 E3 E4
  const m13 = m(13, [note('B', 4, 2, 'eighth', 1), rest(1, '16th', 1), e('E', 4), e('E', 5), e('D', 5, 1)], [lh8('E', 2), lh8('E', 3), lh8('E', 4), rest(3, 'eighth', 2, true)]);
  // m14: E5 D#5 E5 B4 D5 C5
  const m14 = m(14, [e('E', 5), e('D', 5, 1), e('E', 5), e('B', 4), e('D', 5), e('C', 5)], [rest(4, 'quarter', 2), rest(2, 'eighth', 2)]);
  // m15: A4(8th) rest C4 E4 A4
  const m15 = m(15, [note('A', 4, 2, 'eighth', 1), rest(1, '16th', 1), e('C', 4), e('E', 4), e('A', 4)], [lh8('A', 2), lh8('E', 3), lh8('A', 3), rest(3, 'eighth', 2, true)]);
  // m16: B4(8th) rest E4 C5 B4
  const m16 = m(16, [note('B', 4, 2, 'eighth', 1), rest(1, '16th', 1), e('E', 4), e('C', 5), e('B', 4)], [lh8('E', 2), lh8('E', 3), lh8('G', 3, 1), rest(3, 'eighth', 2, true)]);
  // m17: A4 dotted quarter | A2 + E3 + A3
  const m17 = m(
    17,
    [note('A', 4, 6, 'quarter', 1, { dot: true })],
    [note('A', 2, 6, 'quarter', 2, { dot: true }), note('E', 3, 6, 'quarter', 2, { dot: true, chord: true }), note('A', 3, 6, 'quarter', 2, { dot: true, chord: true })],
  );

  return wrapScore('Para Elisa (Für Elise)', 'L. van Beethoven', [
    m1, m2, m3, m4, m5, m6, m7, m8, m9, m10, m11, m12, m13, m14, m15, m16, m17,
  ]);
}

// =====================================================================
// 2. Preludio en Do Mayor (BWV 846) — J. S. Bach (12 measures, 4/4, C major)
// divisions=4 => 16th=1, half=8, whole=16
// =====================================================================
function buildBachPreludeC(): string {
  const arpeggioBar = (
    num: number,
    bass1: [string, number],
    bass2: [string, number],
    rh: Array<[string, number]>,
    first = false,
  ) => {
    const rhPattern = [
      rest(2, 'eighth', 1),
      note(rh[0][0], rh[0][1], 1, '16th', 1),
      note(rh[1][0], rh[1][1], 1, '16th', 1),
      note(rh[2][0], rh[2][1], 1, '16th', 1),
      note(rh[0][0], rh[0][1], 1, '16th', 1),
      note(rh[1][0], rh[1][1], 1, '16th', 1),
      note(rh[2][0], rh[2][1], 1, '16th', 1),
      rest(2, 'eighth', 1),
      note(rh[0][0], rh[0][1], 1, '16th', 1),
      note(rh[1][0], rh[1][1], 1, '16th', 1),
      note(rh[2][0], rh[2][1], 1, '16th', 1),
      note(rh[0][0], rh[0][1], 1, '16th', 1),
      note(rh[1][0], rh[1][1], 1, '16th', 1),
      note(rh[2][0], rh[2][1], 1, '16th', 1),
    ];
    const lhSustained = [
      note(bass1[0], bass1[1], 8, 'half', 2),
      note(bass2[0], bass2[1], 8, 'half', 2, { chord: true }),
      note(bass1[0], bass1[1], 8, 'half', 2),
      note(bass2[0], bass2[1], 8, 'half', 2, { chord: true }),
    ];
    return `<measure number="${num}">${first ? attrsFirst(4, 0, 4, 4, 72) : ''}${rhPattern.join('')}<backup><duration>16</duration></backup>${lhSustained.join('')}</measure>`;
  };

  return wrapScore('Preludio en Do Mayor (BWV 846)', 'J. S. Bach', [
    arpeggioBar(1, ['C', 4], ['E', 4], [['G', 4], ['C', 5], ['E', 5]], true),
    arpeggioBar(2, ['C', 4], ['D', 4], [['A', 4], ['D', 5], ['F', 5]]),
    arpeggioBar(3, ['B', 3], ['D', 4], [['G', 4], ['D', 5], ['F', 5]]),
    arpeggioBar(4, ['C', 4], ['E', 4], [['G', 4], ['C', 5], ['E', 5]]),
    arpeggioBar(5, ['C', 4], ['E', 4], [['A', 4], ['E', 5], ['A', 5]]),
    arpeggioBar(6, ['C', 4], ['D', 4], [['F', 4], ['A', 4], ['D', 5]]),
    arpeggioBar(7, ['B', 3], ['D', 4], [['G', 4], ['D', 5], ['G', 5]]),
    arpeggioBar(8, ['B', 3], ['C', 4], [['E', 4], ['G', 4], ['C', 5]]),
    arpeggioBar(9, ['A', 3], ['C', 4], [['E', 4], ['G', 4], ['C', 5]]),
    arpeggioBar(10, ['D', 3], ['A', 3], [['D', 4], ['F', 4], ['C', 5]]),
    arpeggioBar(11, ['G', 3], ['B', 3], [['D', 4], ['G', 4], ['B', 4]]),
    `<measure number="12">${[
      note('E', 4, 16, 'whole', 1),
      note('G', 4, 16, 'whole', 1, { chord: true }),
      note('C', 5, 16, 'whole', 1, { chord: true }),
    ].join('')}<backup><duration>16</duration></backup>${[
      note('C', 3, 16, 'whole', 2),
      note('G', 3, 16, 'whole', 2, { chord: true }),
    ].join('')}</measure>`,
  ]);
}

// =====================================================================
// 3. Minueto en Sol Mayor (BWV Anh. 114) — C. Petzold / J. S. Bach (16m, 3/4, G major)
// divisions=2 => 8th=1, quarter=2, half=4, dotted half=6
// =====================================================================
function buildMinuetG(): string {
  const m = (num: number, rh: string[], lh: string[], first = false) =>
    `<measure number="${num}">${first ? attrsFirst(2, 1, 3, 4, 112) : ''}${rh.join('')}<backup><duration>6</duration></backup>${lh.join('')}</measure>`;

  const q1 = (s: string, o: number, alt = 0) => note(s, o, 2, 'quarter', 1, { alter: alt });
  const e1 = (s: string, o: number, alt = 0) => note(s, o, 1, 'eighth', 1, { alter: alt });
  const h1 = (s: string, o: number, alt = 0) => note(s, o, 4, 'half', 1, { alter: alt });
  const dh1 = (s: string, o: number, alt = 0) => note(s, o, 6, 'half', 1, { alter: alt, dot: true });

  const q2 = (s: string, o: number, alt = 0) => note(s, o, 2, 'quarter', 2, { alter: alt });
  const e2 = (s: string, o: number, alt = 0) => note(s, o, 1, 'eighth', 2, { alter: alt });
  const h2 = (s: string, o: number, alt = 0) => note(s, o, 4, 'half', 2, { alter: alt });
  const dh2 = (s: string, o: number, alt = 0) => note(s, o, 6, 'half', 2, { alter: alt, dot: true });

  return wrapScore('Minueto en Sol Mayor (BWV Anh. 114)', 'C. Petzold / J. S. Bach', [
    m(1, [q1('D', 5), e1('G', 4), e1('A', 4), e1('B', 4), e1('C', 5)], [h2('G', 3), q2('A', 3)], true),
    m(2, [q1('D', 5), q1('G', 4), q1('G', 4)], [dh2('B', 3)]),
    m(3, [q1('E', 5), e1('C', 5), e1('D', 5), e1('E', 5), e1('F', 5, 1)], [dh2('C', 4)]),
    m(4, [q1('G', 5), q1('G', 4), q1('G', 4)], [dh2('B', 3)]),
    m(5, [q1('C', 5), e1('D', 5), e1('C', 5), e1('B', 4), e1('A', 4)], [dh2('A', 3)]),
    m(6, [q1('B', 4), e1('C', 5), e1('B', 4), e1('A', 4), e1('G', 4)], [dh2('G', 3)]),
    m(7, [q1('F', 4, 1), e1('G', 4), e1('A', 4), e1('B', 4), e1('G', 4)], [q2('D', 3), q2('B', 2), q2('G', 2)]),
    m(8, [dh1('A', 4)], [q2('D', 3), e2('D', 4), e2('C', 4), e2('B', 3), e2('A', 3)]),
    m(9, [q1('D', 5), e1('G', 4), e1('A', 4), e1('B', 4), e1('C', 5)], [dh2('B', 3)]),
    m(10, [q1('D', 5), q1('G', 4), q1('G', 4)], [q2('B', 3), q2('A', 3), q2('G', 3)]),
    m(11, [q1('E', 5), e1('C', 5), e1('D', 5), e1('E', 5), e1('F', 5, 1)], [dh2('C', 4)]),
    m(12, [q1('G', 5), q1('G', 4), q1('G', 4)], [dh2('B', 3)]),
    m(13, [q1('C', 5), e1('D', 5), e1('C', 5), e1('B', 4), e1('A', 4)], [q2('A', 3), q2('F', 3, 1), q2('D', 3)]),
    m(14, [q1('B', 4), e1('C', 5), e1('B', 4), e1('A', 4), e1('G', 4)], [q2('G', 3), q2('D', 3), q2('B', 2)]),
    m(15, [q1('A', 4), e1('B', 4), e1('A', 4), e1('G', 4), e1('F', 4, 1)], [q2('C', 3), h2('D', 3)]),
    m(16, [h1('G', 4), q1('G', 4)], [dh2('G', 2)]),
  ]);
}

// =====================================================================
// 4. Estudio en Mib Menor (6 bemoles) — PiaKnow Estudio (8m, 4/4, 100 BPM)
// Demonstrates flat naming (Mib / Solb / Lab / Sib / Reb / Dob) & Latin rhythm chords
// divisions=2 => 8th=1, quarter=2, half=4, whole=8
// =====================================================================
function buildEbMinorStudy(): string {
  const m = (num: number, rh: string[], lh: string[], first = false) =>
    `<measure number="${num}">${first ? attrsFirst(2, -6, 4, 4, 100) : ''}${rh.join('')}<backup><duration>8</duration></backup>${lh.join('')}</measure>`;

  const chord = (
    pitches: Array<[string, number, number]>,
    dur: number,
    type: string,
    staff: 1 | 2,
    dot = false,
  ) =>
    pitches
      .map(([s, o, alt], idx) => note(s, o, dur, type, staff, { alter: alt, dot, chord: idx > 0 }))
      .join('');

  // Ebm = Eb Gb Bb | Abm = Ab Cb Eb | Cbmaj7 = Cb Eb Gb Bb | Bb7 = Bb D F Ab
  return wrapScore('Estudio en Mib Menor (Balada de Acordes)', 'PiaKnow Estudio', [
    m(
      1,
      [chord([['G', 4, -1], ['B', 4, -1], ['E', 5, -1]], 8, 'whole', 1)],
      [note('E', 3, 4, 'half', 2, { alter: -1 }), note('B', 3, 2, 'quarter', 2, { alter: -1 }), note('E', 3, 2, 'quarter', 2, { alter: -1 })],
      true,
    ),
    m(
      2,
      [chord([['A', 4, -1], ['C', 5, -1], ['E', 5, -1]], 8, 'whole', 1)],
      [note('A', 2, 4, 'half', 2, { alter: -1 }), note('E', 3, 2, 'quarter', 2, { alter: -1 }), note('A', 2, 2, 'quarter', 2, { alter: -1 })],
    ),
    m(
      3,
      [
        chord([['G', 4, -1], ['B', 4, -1], ['E', 5, -1]], 3, 'quarter', 1, true),
        chord([['G', 4, -1], ['B', 4, -1], ['D', 5, -1]], 3, 'quarter', 1, true),
        chord([['G', 4, -1], ['B', 4, -1], ['E', 5, -1]], 2, 'quarter', 1),
      ],
      [note('E', 3, 3, 'quarter', 2, { alter: -1, dot: true }), note('E', 3, 1, 'eighth', 2, { alter: -1 }), note('B', 2, 2, 'quarter', 2, { alter: -1 }), note('D', 3, 2, 'quarter', 2, { alter: -1 })],
    ),
    m(
      4,
      [
        chord([['A', 4, -1], ['C', 5, -1], ['E', 5, -1]], 4, 'half', 1),
        chord([['A', 4, -1], ['B', 4, -1], ['D', 5, 0]], 4, 'half', 1),
      ],
      [note('A', 2, 4, 'half', 2, { alter: -1 }), note('B', 2, 4, 'half', 2, { alter: -1 })],
    ),
    m(
      5,
      [
        chord([['B', 4, -1], ['D', 5, -1], ['G', 5, -1]], 4, 'half', 1),
        note('E', 5, 2, 'quarter', 1, { alter: -1 }),
        note('D', 5, 2, 'quarter', 1, { alter: -1 }),
      ],
      [note('C', 3, 4, 'half', 2, { alter: -1 }), note('G', 3, 2, 'quarter', 2, { alter: -1 }), note('C', 3, 2, 'quarter', 2, { alter: -1 })],
    ),
    m(
      6,
      [
        chord([['A', 4, -1], ['B', 4, -1], ['D', 5, 0], ['F', 5, 0]], 4, 'half', 1),
        chord([['A', 4, -1], ['B', 4, -1], ['D', 5, 0]], 2, 'quarter', 1),
        note('B', 4, 2, 'quarter', 1, { alter: -1 }),
      ],
      [note('B', 2, 4, 'half', 2, { alter: -1 }), note('F', 3, 2, 'quarter', 2), note('B', 2, 2, 'quarter', 2, { alter: -1 })],
    ),
    m(
      7,
      [
        chord([['G', 4, -1], ['B', 4, -1], ['E', 5, -1]], 3, 'quarter', 1, true),
        note('F', 5, 1, 'eighth', 1),
        note('G', 5, 2, 'quarter', 1, { alter: -1 }),
        note('F', 5, 2, 'quarter', 1),
      ],
      [note('E', 3, 2, 'quarter', 2, { alter: -1 }), note('B', 2, 2, 'quarter', 2, { alter: -1 }), note('A', 2, 2, 'quarter', 2, { alter: -1 }), note('B', 2, 2, 'quarter', 2, { alter: -1 })],
    ),
    m(
      8,
      [chord([['G', 4, -1], ['B', 4, -1], ['E', 5, -1]], 8, 'whole', 1)],
      [note('E', 2, 8, 'whole', 2, { alter: -1 }), note('B', 2, 8, 'whole', 2, { alter: -1, chord: true }), note('E', 3, 8, 'whole', 2, { alter: -1, chord: true })],
    ),
  ]);
}

export const BUILT_IN_SCORES: BuiltInScoreMeta[] = [
  {
    id: 'fur-elise',
    title: 'Para Elisa (Für Elise)',
    composer: 'L. van Beethoven',
    subtitle: 'Tema principal · La menor · 3/8',
    difficulty: 'Fácil',
    musicXml: buildFurElise(),
  },
  {
    id: 'bach-prelude-c',
    title: 'Preludio en Do Mayor',
    composer: 'J. S. Bach (BWV 846)',
    subtitle: 'Arpegios en 4/4 · Do Mayor',
    difficulty: 'Fácil',
    musicXml: buildBachPreludeC(),
  },
  {
    id: 'minuet-g',
    title: 'Minueto en Sol Mayor',
    composer: 'C. Petzold / J. S. Bach',
    subtitle: 'Contrapunto clásico · 3/4 · 1 sostenido',
    difficulty: 'Intermedio',
    musicXml: buildMinuetG(),
  },
  {
    id: 'eb-minor-study',
    title: 'Estudio en Mib Menor',
    composer: 'PiaKnow Estudio',
    subtitle: 'Acordes y bemoles · 4/4 · 6 bemoles (♩=100)',
    difficulty: 'Intermedio',
    musicXml: buildEbMinorStudy(),
  },
];
