import type { Hand, MeasureInfo, ParsedScore, PianoNote } from '../types/music';
import { KAWAI_MAX_MIDI, KAWAI_MIN_MIDI } from './pianoLayout';

const STEP_TO_SEMITONE: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

const PIANO_NAME_REGEX = /\b(piano|klavier|pno|keyboard|grand|upright|teclado)\b/i;

function getChildText(parent: Element, tagName: string): string | null {
  for (const child of Array.from(parent.children)) {
    if (child.tagName === tagName) {
      return child.textContent?.trim() ?? null;
    }
  }
  return null;
}

function getDirectChild(parent: Element, tagName: string): Element | null {
  for (const child of Array.from(parent.children)) {
    if (child.tagName === tagName) return child;
  }
  return null;
}

function getDirectChildren(parent: Element, tagName: string): Element[] {
  return Array.from(parent.children).filter((child) => child.tagName === tagName);
}

/**
 * Handles the common Audiveris PVG export case where a single `<part>` contains
 * 3 staves: staff 1 = Vocal melody, staff 2 = Piano right hand (G clef),
 * staff 3 = Piano left hand (F clef). Strips staff 1 and renumbers staves 2→1, 3→2
 * so OSMD and the parser treat the score strictly as a 2-staff Piano Grand Staff.
 */
function stripVocalStaffFromThreeStaffPart(doc: Document, partId: string): {
  doc: Document;
  stripped: boolean;
} {
  const part = Array.from(doc.querySelectorAll('score-partwise > part')).find(
    (p) => (p.getAttribute('id') ?? 'P1') === partId,
  );
  if (!part) return { doc, stripped: false };

  const stavesEl = part.querySelector('attributes > staves');
  const stavesCount = stavesEl?.textContent ? Number.parseInt(stavesEl.textContent.trim(), 10) : 1;
  if (stavesCount !== 3) return { doc, stripped: false };

  // Check clef signs for staves 2 and 3 (expect G + F, or fallback to removing staff 1 anyway)
  const clef2 = part.querySelector('attributes > clef[number="2"] > sign')?.textContent?.trim().toUpperCase();
  const clef3 = part.querySelector('attributes > clef[number="3"] > sign')?.textContent?.trim().toUpperCase();
  if (clef2 && clef3 && !(clef2 === 'G' && clef3 === 'F')) {
    return { doc, stripped: false };
  }

  const clone = doc.cloneNode(true) as Document;
  const clonePart = Array.from(clone.querySelectorAll('score-partwise > part')).find(
    (p) => (p.getAttribute('id') ?? 'P1') === partId,
  );
  if (!clonePart) return { doc, stripped: false };

  const measures = getDirectChildren(clonePart, 'measure');
  let divisions = 1;

  for (const measure of measures) {
    // 1. Update attributes: staves 3 -> 2, remove clef 1, renumber clef 2 -> 1 and 3 -> 2
    for (const attrs of getDirectChildren(measure, 'attributes')) {
      const sEl = getDirectChild(attrs, 'staves');
      if (sEl && sEl.textContent?.trim() === '3') {
        sEl.textContent = '2';
      }
      const divEl = getDirectChild(attrs, 'divisions');
      if (divEl?.textContent) {
        const parsed = Number.parseFloat(divEl.textContent.trim());
        if (Number.isFinite(parsed) && parsed > 0) divisions = parsed;
      }
      for (const clef of getDirectChildren(attrs, 'clef')) {
        const num = clef.getAttribute('number');
        if (num === '1') {
          clef.remove();
        } else if (num === '2') {
          clef.setAttribute('number', '1');
        } else if (num === '3') {
          clef.setAttribute('number', '2');
        }
      }
    }

    // 2. Replace staff-1 notes with equivalent <forward> (or drop chords) and renumber staff 2->1, 3->2
    // This preserves exact <backup>/<forward> timing across voices in OSMD and our parser.
    const children = Array.from(measure.children);
    let lastWasRemovedChordBase = false;
    for (const child of children) {
      if (child.tagName === 'note') {
        const staffEl = getDirectChild(child, 'staff');
        const staffNum = staffEl?.textContent?.trim();
        const isChord = getDirectChild(child, 'chord') !== null;

        if (staffNum === '1') {
          if (isChord || getDirectChild(child, 'grace') !== null) {
            child.remove();
          } else {
            const durText = getChildText(child, 'duration') ?? '0';
            const durVal = Number.parseFloat(durText) || 0;
            const forwardEl = clone.createElement('forward');
            const dEl = clone.createElement('duration');
            dEl.textContent = String(durVal > 0 ? durVal : 0);
            forwardEl.appendChild(dEl);
            child.replaceWith(forwardEl);
            lastWasRemovedChordBase = true;
          }
          continue;
        }
        if (staffNum === '2') {
          staffEl!.textContent = '1';
          lastWasRemovedChordBase = false;
        } else if (staffNum === '3') {
          staffEl!.textContent = '2';
          lastWasRemovedChordBase = false;
        } else {
          lastWasRemovedChordBase = false;
        }
      } else if (child.tagName === 'direction') {
        // Drop vocal directions/lyrics attached strictly to staff 1
        const staffEl = getDirectChild(child, 'staff');
        const staffNum = staffEl?.textContent?.trim();
        if (staffNum === '1') {
          child.remove();
        } else if (staffNum === '2') {
          staffEl!.textContent = '1';
        } else if (staffNum === '3') {
          staffEl!.textContent = '2';
        }
      } else if (child.tagName === 'harmony') {
        // Drop guitar chord diagrams/harmony symbols
        child.remove();
      }
      void lastWasRemovedChordBase;
      void divisions;
    }
  }

  return { doc: clone, stripped: true };
}

/**
 * Selects the best piano `<part>` ID(s) from a MusicXML document and strips
 * non-piano parts (such as Voice or Guitar chord staves) so both the note list
 * and the rendered OSMD sheet music remain focused exclusively on piano.
 */
function filterToPianoPart(doc: Document): {
  partElement: Element;
  partId: string;
  strippedNonPianoParts: boolean;
  cleanedXml: string;
} {
  const parts = Array.from(doc.querySelectorAll('score-partwise > part'));
  if (parts.length === 0) {
    throw new Error('El archivo MusicXML no contiene ningún pentagrama válido (<part>).');
  }

  const scoreParts = Array.from(doc.querySelectorAll('part-list > score-part'));
  const scorePartMeta = new Map<string, { name: string; instrument: string; midiProgram: number | null }>();
  for (const sp of scoreParts) {
    const id = sp.getAttribute('id') ?? '';
    const name = getChildText(sp, 'part-name') ?? '';
    const instrEl = sp.querySelector('score-instrument > instrument-name');
    const instrument = instrEl?.textContent?.trim() ?? '';
    const programText = sp.querySelector('midi-instrument > midi-program')?.textContent?.trim();
    const midiProgram = programText ? Number.parseInt(programText, 10) : null;
    scorePartMeta.set(id, { name, instrument, midiProgram: Number.isFinite(midiProgram) ? midiProgram : null });
  }

  let bestPart: Element = parts[0];
  let bestScore = -Infinity;

  for (const part of parts) {
    const id = part.getAttribute('id') ?? '';
    const meta = scorePartMeta.get(id);
    const stavesText = part.querySelector('attributes > staves')?.textContent?.trim();
    const stavesCount = stavesText ? Number.parseInt(stavesText, 10) : 1;
    let score = 0;

    if (meta) {
      if (PIANO_NAME_REGEX.test(meta.name) || PIANO_NAME_REGEX.test(meta.instrument)) {
        score += 100;
      }
      if (meta.midiProgram !== null && meta.midiProgram >= 1 && meta.midiProgram <= 8) {
        score += 40;
      }
      if (/\b(voice|vocal|voz|soprano|alto|tenor|bass|guitar|guitarra|lyric)\b/i.test(meta.name)) {
        score -= 40;
      }
    }
    if (stavesCount >= 2) {
      score += 80;
    }
    // Prefer parts that actually have notes
    const noteCount = part.querySelectorAll('note:not(:has(rest))').length;
    if (noteCount > 0) score += 10;

    if (score > bestScore) {
      bestScore = score;
      bestPart = part;
    }
  }

  const chosenId = bestPart.getAttribute('id') ?? 'P1';
  let strippedNonPianoParts = parts.length > 1;
  let workingDoc: Document = strippedNonPianoParts ? (doc.cloneNode(true) as Document) : doc;

  if (strippedNonPianoParts) {
    for (const part of Array.from(workingDoc.querySelectorAll('score-partwise > part'))) {
      if (part.getAttribute('id') !== chosenId) {
        part.remove();
      }
    }
    for (const sp of Array.from(workingDoc.querySelectorAll('part-list > score-part'))) {
      if (sp.getAttribute('id') !== chosenId) {
        sp.remove();
      }
    }
    // Clean empty part-groups left behind
    for (const pg of Array.from(workingDoc.querySelectorAll('part-list > part-group'))) {
      pg.remove();
    }
  }

  // Handle single-part 3-staff PVG scores (e.g. Audiveris output for Whatever Happens)
  const threeStaffResult = stripVocalStaffFromThreeStaffPart(workingDoc, chosenId);
  if (threeStaffResult.stripped) {
    workingDoc = threeStaffResult.doc;
    strippedNonPianoParts = true;
  }

  const finalPart =
    Array.from(workingDoc.querySelectorAll('score-partwise > part')).find(
      (p) => (p.getAttribute('id') ?? 'P1') === chosenId,
    ) ?? bestPart;

  const serializer = new XMLSerializer();
  return {
    partElement: finalPart,
    partId: chosenId,
    strippedNonPianoParts,
    cleanedXml: serializer.serializeToString(workingDoc),
  };
}

function extractTempoFromElement(el: Element): number | null {
  // Check <sound tempo="..."/> (on el itself or descendants)
  const soundEl =
    el.tagName === 'sound'
      ? el
      : getDirectChild(el, 'sound') ?? el.querySelector('sound[tempo]');
  const tempoAttr = soundEl?.getAttribute('tempo');
  if (tempoAttr) {
    const parsed = Number.parseFloat(tempoAttr);
    if (Number.isFinite(parsed) && parsed > 10 && parsed < 400) {
      return parsed;
    }
  }

  // Check <direction-type><metronome>
  const metronome = el.querySelector('metronome');
  if (metronome) {
    const beatUnit = getChildText(metronome, 'beat-unit');
    const perMinuteText = getChildText(metronome, 'per-minute');
    const hasDot = Boolean(getDirectChild(metronome, 'beat-unit-dot'));
    if (perMinuteText) {
      const perMin = Number.parseFloat(perMinuteText);
      if (Number.isFinite(perMin) && perMin > 10 && perMin < 400) {
        const unitToQuarters: Record<string, number> = {
          whole: 4,
          half: 2,
          quarter: 1,
          eighth: 0.5,
          '16th': 0.25,
          '32nd': 0.125,
        };
        let mult = unitToQuarters[beatUnit ?? 'quarter'] ?? 1;
        if (hasDot) mult *= 1.5;
        return perMin * mult;
      }
    }
  }

  return null;
}

function pitchToMidi(pitchEl: Element): { midi: number; preferFlat: boolean | undefined } | null {
  const step = getChildText(pitchEl, 'step')?.toUpperCase();
  const octaveText = getChildText(pitchEl, 'octave');
  if (!step || !octaveText || !(step in STEP_TO_SEMITONE)) return null;

  const octave = Number.parseInt(octaveText, 10);
  if (!Number.isFinite(octave)) return null;

  const alterText = getChildText(pitchEl, 'alter');
  const alter = alterText ? Number.parseFloat(alterText) : 0;

  const rawMidi = (octave + 1) * 12 + STEP_TO_SEMITONE[step] + Math.round(alter);
  const midi = Math.max(KAWAI_MIN_MIDI, Math.min(KAWAI_MAX_MIDI, rawMidi));
  const preferFlat = alter < 0 ? true : alter > 0 ? false : undefined;

  return { midi, preferFlat };
}

function dynamicToVelocity(el: Element): number | null {
  const map: Record<string, number> = {
    ppp: 32,
    pp: 44,
    p: 58,
    mp: 72,
    mf: 86,
    f: 100,
    ff: 112,
    fff: 122,
  };
  for (const tag of Object.keys(map)) {
    if (el.querySelector(`dynamics > ${tag}`)) {
      return map[tag];
    }
  }
  return null;
}

export function parseMusicXml(
  xmlString: string,
  options: { id?: string; fallbackTitle?: string } = {},
): ParsedScore {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlString, 'application/xml');

  const parserError = doc.querySelector('parsererror');
  if (parserError) {
    throw new Error('El archivo MusicXML no es válido o está dañado.');
  }

  const { partElement, strippedNonPianoParts, cleanedXml } = filterToPianoPart(doc);

  const title =
    doc.querySelector('work > work-title')?.textContent?.trim() ||
    doc.querySelector('movement-title')?.textContent?.trim() ||
    options.fallbackTitle ||
    'Partitura sin título';

  const composer =
    doc.querySelector('identification > creator[type="composer"]')?.textContent?.trim() ||
    doc.querySelector('identification > creator')?.textContent?.trim() ||
    'Desconocido';

  const measureElements = getDirectChildren(partElement, 'measure');
  if (measureElements.length === 0) {
    throw new Error('La partitura no contiene compases.');
  }

  let divisions = 1;
  let tempoBpm = 100;
  let timeNum = 4;
  let timeDen = 4;
  let keyFifths = 0;
  let currentVelocity = 82;
  let stavesCount = 1;
  let currentTime = 0;

  // Check if the document specifies an initial tempo anywhere in the first measure before first note
  const firstMeasureTempo = extractTempoFromElement(measureElements[0]);
  const initialTempoBpm = firstMeasureTempo ?? tempoBpm;

  const notes: PianoNote[] = [];
  const measures: MeasureInfo[] = [];

  // Map key: `${midi}:${hand}:${voice}` -> active tied PianoNote
  const openTies = new Map<string, PianoNote>();
  let noteCounter = 0;

  for (let mIdx = 0; mIdx < measureElements.length; mIdx += 1) {
    const measureEl = measureElements[mIdx];
    const measureNumber = mIdx + 1;
    const measureStartTime = currentTime;

    let cursorDiv = 0;
    let maxCursorDiv = 0;
    let lastNoteStartDiv = 0;
    let lastNoteDurDiv = 0;

    for (const child of Array.from(measureEl.children)) {
      const tag = child.tagName;

      if (tag === 'attributes') {
        const divText = getChildText(child, 'divisions');
        if (divText) {
          const parsedDiv = Number.parseFloat(divText);
          if (Number.isFinite(parsedDiv) && parsedDiv > 0) divisions = parsedDiv;
        }
        const stavesText = getChildText(child, 'staves');
        if (stavesText) {
          const parsedStaves = Number.parseInt(stavesText, 10);
          if (Number.isFinite(parsedStaves) && parsedStaves >= 1) stavesCount = parsedStaves;
        }
        const timeEl = getDirectChild(child, 'time');
        if (timeEl) {
          const beats = getChildText(timeEl, 'beats');
          const beatType = getChildText(timeEl, 'beat-type');
          if (beats) timeNum = Math.max(1, Number.parseInt(beats, 10) || 4);
          if (beatType) timeDen = Math.max(1, Number.parseInt(beatType, 10) || 4);
        }
        const keyEl = getDirectChild(child, 'key');
        if (keyEl) {
          const fifthsText = getChildText(keyEl, 'fifths');
          if (fifthsText !== null) {
            const parsedFifths = Number.parseInt(fifthsText, 10);
            if (Number.isFinite(parsedFifths)) keyFifths = parsedFifths;
          }
        }
      } else if (tag === 'direction' || tag === 'sound') {
        const newTempo = extractTempoFromElement(child);
        if (newTempo !== null) tempoBpm = newTempo;
        const newVel = dynamicToVelocity(child);
        if (newVel !== null) currentVelocity = newVel;
      } else if (tag === 'backup') {
        const durText = getChildText(child, 'duration');
        const dur = durText ? Number.parseFloat(durText) : 0;
        if (Number.isFinite(dur)) {
          cursorDiv = Math.max(0, cursorDiv - dur);
        }
      } else if (tag === 'forward') {
        const durText = getChildText(child, 'duration');
        const dur = durText ? Number.parseFloat(durText) : 0;
        if (Number.isFinite(dur)) {
          cursorDiv += dur;
          if (cursorDiv > maxCursorDiv) maxCursorDiv = cursorDiv;
        }
      } else if (tag === 'note') {
        const isGrace = getDirectChild(child, 'grace') !== null;
        if (isGrace) continue;

        const isChord = getDirectChild(child, 'chord') !== null;
        const isRest = getDirectChild(child, 'rest') !== null;

        const durText = getChildText(child, 'duration');
        const durDiv = durText ? Number.parseFloat(durText) : 0;
        const noteStartDiv = isChord ? lastNoteStartDiv : cursorDiv;

        if (!isChord) {
          lastNoteStartDiv = noteStartDiv;
          lastNoteDurDiv = durDiv;
        }

        const secondsPerQuarter = 60 / tempoBpm;
        const noteStartSec = measureStartTime + (noteStartDiv / divisions) * secondsPerQuarter;
        const noteDurSec = Math.max(0.05, (durDiv / divisions) * secondsPerQuarter);

        if (!isRest) {
          const pitchEl = getDirectChild(child, 'pitch');
          const pitchInfo = pitchEl ? pitchToMidi(pitchEl) : null;
          if (pitchInfo) {
            const staffText = getChildText(child, 'staff');
            const staffNum = staffText ? Number.parseInt(staffText, 10) : null;
            const voiceText = getChildText(child, 'voice');
            const voiceNum = voiceText ? Number.parseInt(voiceText, 10) : 1;

            let hand: Hand;
            if (stavesCount >= 2 && staffNum === 2) {
              hand = 'left';
            } else if (stavesCount >= 2 && staffNum === 1) {
              hand = 'right';
            } else if (staffNum === 2) {
              hand = 'left';
            } else {
              hand = pitchInfo.midi >= 60 ? 'right' : 'left';
            }

            const tieElements = getDirectChildren(child, 'tie');
            const hasTieStop = tieElements.some((t) => t.getAttribute('type') === 'stop');
            const hasTieStart = tieElements.some((t) => t.getAttribute('type') === 'start');
            const tieKey = `${pitchInfo.midi}:${hand}:${voiceNum}`;
            const tieKeyLoose = `${pitchInfo.midi}:${hand}`;

            // Also honor key signature flats if note has no explicit accidental preference
            const preferFlat = pitchInfo.preferFlat ?? (keyFifths < 0 ? true : false);

            if (hasTieStop) {
              const existing = openTies.get(tieKey) ?? openTies.get(tieKeyLoose);
              if (existing) {
                existing.duration = Math.max(
                  existing.duration,
                  noteStartSec + noteDurSec - existing.startTime,
                );
                if (!hasTieStart) {
                  openTies.delete(tieKey);
                  openTies.delete(tieKeyLoose);
                }
              } else {
                const newNote: PianoNote = {
                  id: `n-${noteCounter++}`,
                  midi: pitchInfo.midi,
                  startTime: noteStartSec,
                  duration: noteDurSec,
                  velocity: currentVelocity,
                  hand,
                  measureNumber,
                  voice: voiceNum,
                  preferFlat,
                };
                notes.push(newNote);
                if (hasTieStart) {
                  openTies.set(tieKey, newNote);
                }
              }
            } else {
              const newNote: PianoNote = {
                id: `n-${noteCounter++}`,
                midi: pitchInfo.midi,
                startTime: noteStartSec,
                duration: noteDurSec,
                velocity: currentVelocity,
                hand,
                measureNumber,
                voice: voiceNum,
                preferFlat,
              };
              notes.push(newNote);
              if (hasTieStart) {
                openTies.set(tieKey, newNote);
              }
            }
          }
        }

        if (!isChord) {
          cursorDiv += durDiv;
        } else {
          cursorDiv = Math.max(cursorDiv, lastNoteStartDiv + lastNoteDurDiv);
        }
        if (cursorDiv > maxCursorDiv) maxCursorDiv = cursorDiv;
      }
    }

    const secondsPerQuarter = 60 / tempoBpm;
    const expectedMeasureDiv = timeNum * (4 / timeDen) * divisions;
    const isFirstPickup = mIdx === 0 && maxCursorDiv > 0 && maxCursorDiv < expectedMeasureDiv * 0.99;
    const effectiveMeasureDiv = isFirstPickup
      ? maxCursorDiv
      : Math.max(maxCursorDiv, expectedMeasureDiv);

    const measureEndTime = measureStartTime + (effectiveMeasureDiv / divisions) * secondsPerQuarter;

    measures.push({
      number: measureNumber,
      startTime: measureStartTime,
      endTime: measureEndTime,
      timeSignatureNumerator: timeNum,
      timeSignatureDenominator: timeDen,
      tempoBpm,
      keyFifths,
    });

    currentTime = measureEndTime;
  }

  notes.sort((a, b) => {
    if (Math.abs(a.startTime - b.startTime) > 0.0005) {
      return a.startTime - b.startTime;
    }
    if (a.hand !== b.hand) return a.hand === 'left' ? -1 : 1;
    return a.midi - b.midi;
  });

  const minMidi = notes.length > 0 ? Math.min(...notes.map((n) => n.midi)) : 48;
  const maxMidi = notes.length > 0 ? Math.max(...notes.map((n) => n.midi)) : 72;
  const lastNoteEnd =
    notes.length > 0 ? Math.max(...notes.map((n) => n.startTime + n.duration)) : 0;
  const duration = Math.max(currentTime, lastNoteEnd);

  return {
    id: options.id ?? `xml-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title,
    composer,
    musicXml: cleanedXml,
    isGeneratedSheetFromMidi: false,
    strippedNonPianoParts,
    notes,
    measures,
    duration,
    tempoBpm: initialTempoBpm,
    keyFifths: measures[0]?.keyFifths ?? 0,
    minMidi,
    maxMidi,
  };
}
