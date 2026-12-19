import { describe, expect, it } from 'vitest';
import { BUILT_IN_SCORES } from '../../samples/builtInScores';
import { parseMusicXml } from '../musicXmlParser';

describe('musicXmlParser', () => {
  it('parses all 4 built-in piano scores cleanly with notes and measures', () => {
    for (const meta of BUILT_IN_SCORES) {
      const score = parseMusicXml(meta.musicXml, { id: meta.id });
      expect(score.notes.length).toBeGreaterThan(10);
      expect(score.measures.length).toBeGreaterThan(4);
      expect(score.duration).toBeGreaterThan(0);
      expect(score.strippedNonPianoParts).toBe(false);
    }
  });

  it('parses the Eb minor study with 6 flats (-6)', () => {
    const ebMeta = BUILT_IN_SCORES.find((s) => s.id === 'eb-minor-study')!;
    const score = parseMusicXml(ebMeta.musicXml, { id: ebMeta.id });
    expect(score.keyFifths).toBe(-6);
    expect(score.tempoBpm).toBe(100);
    // First chord should contain simultaneous Gb4 (66), Bb4 (70), Eb5 (75)
    const rhChord = score.notes.filter((n) => n.hand === 'right' && n.startTime === 0);
    expect(rhChord.map((n) => n.midi)).toEqual([66, 70, 75]);
  });

  it('merges tied notes into a single continuous PianoNote', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
      <score-partwise version="3.1">
        <part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
        <part id="P1">
          <measure number="1">
            <attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
            <sound tempo="60"/>
            <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><tie type="start"/><voice>1</voice><staff>1</staff></note>
          </measure>
          <measure number="2">
            <note><pitch><step>C</step><octave>4</octave></pitch><duration>2</duration><tie type="stop"/><voice>1</voice><staff>1</staff></note>
            <note><rest/><duration>2</duration><voice>1</voice><staff>1</staff></note>
          </measure>
        </part>
      </score-partwise>`;
    const score = parseMusicXml(xml);
    expect(score.notes).toHaveLength(1);
    expect(score.notes[0].midi).toBe(60);
    expect(score.notes[0].duration).toBeCloseTo(6, 2);
  });

  it('strips vocal/guitar non-piano parts and retains only Piano grand staff', () => {
    const pvgXml = `<?xml version="1.0" encoding="UTF-8"?>
      <score-partwise version="3.1">
        <part-list>
          <score-part id="P1"><part-name>Voice</part-name></score-part>
          <score-part id="P2"><part-name>Piano</part-name></score-part>
        </part-list>
        <part id="P1">
          <measure number="1">
            <attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
            <note><pitch><step>A</step><octave>5</octave></pitch><duration>4</duration><voice>1</voice></note>
          </measure>
        </part>
        <part id="P2">
          <measure number="1">
            <attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves></attributes>
            <sound tempo="100"/>
            <note><pitch><step>E</step><alter>-1</alter><octave>4</octave></pitch><duration>4</duration><voice>1</voice><staff>1</staff></note>
            <backup><duration>4</duration></backup>
            <note><pitch><step>E</step><alter>-1</alter><octave>3</octave></pitch><duration>4</duration><voice>2</voice><staff>2</staff></note>
          </measure>
        </part>
      </score-partwise>`;
    const score = parseMusicXml(pvgXml);
    expect(score.strippedNonPianoParts).toBe(true);
    expect(score.notes.some((n) => n.midi === 81)).toBe(false); // Vocal A5 excluded
    expect(score.notes.map((n) => n.midi)).toEqual([51, 63]); // Piano Eb3 + Eb4 retained
    expect(score.musicXml).not.toContain('Voice');
  });

  it('strips staff 1 (vocal) from single-part 3-staff PVG MusicXML and renumbers piano staves 2+3 to 1+2', () => {
    const threeStaffXml = `<?xml version="1.0" encoding="UTF-8"?>
      <score-partwise version="3.1">
        <part-list>
          <score-part id="P1"><part-name>Piano-Vocal</part-name></score-part>
        </part-list>
        <part id="P1">
          <measure number="1">
            <attributes>
              <divisions>1</divisions>
              <key><fifths>-6</fifths></key>
              <time><beats>4</beats><beat-type>4</beat-type></time>
              <staves>3</staves>
              <clef number="1"><sign>G</sign><line>2</line></clef>
              <clef number="2"><sign>G</sign><line>2</line></clef>
              <clef number="3"><sign>F</sign><line>4</line></clef>
            </attributes>
            <sound tempo="100"/>
            <harmony><root><root-step>E</root-step><root-alter>-1</root-alter></root></harmony>
            <note><pitch><step>B</step><alter>-1</alter><octave>5</octave></pitch><duration>4</duration><voice>1</voice><staff>1</staff></note>
            <backup><duration>4</duration></backup>
            <note><pitch><step>G</step><alter>-1</alter><octave>4</octave></pitch><duration>4</duration><voice>2</voice><staff>2</staff></note>
            <backup><duration>4</duration></backup>
            <note><pitch><step>E</step><alter>-1</alter><octave>3</octave></pitch><duration>4</duration><voice>3</voice><staff>3</staff></note>
          </measure>
        </part>
      </score-partwise>`;
    const score = parseMusicXml(threeStaffXml);
    expect(score.strippedNonPianoParts).toBe(true);
    expect(score.notes.some((n) => n.midi === 82)).toBe(false); // Vocal Bb5 removed
    expect(score.notes.map((n) => ({ midi: n.midi, hand: n.hand }))).toEqual([
      { midi: 51, hand: 'left' },
      { midi: 66, hand: 'right' },
    ]);
    expect(score.musicXml).toContain('<staves>2</staves>');
    expect(score.musicXml).not.toContain('<harmony>');
  });
});
