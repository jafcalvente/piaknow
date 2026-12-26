import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ParsedScore } from '../../types/music';
import {
  clearLibrary,
  deleteScoreFromLibrary,
  loadSavedScores,
  loadUiPrefs,
  saveScoreToLibrary,
  saveUiPrefs,
} from '../libraryStore';

function makeScore(id: string, title: string): ParsedScore {
  return {
    id,
    title,
    composer: 'Test Composer',
    musicXml: '<score-partwise version="3.1"/>',
    isGeneratedSheetFromMidi: false,
    strippedNonPianoParts: false,
    sourceFormat: 'musicxml',
    notes: [],
    measures: [],
    duration: 10,
    tempoBpm: 100,
    keyFifths: 0,
    minMidi: 48,
    maxMidi: 72,
  };
}

describe('libraryStore (localStorage fallback in jsdom)', () => {
  beforeEach(async () => {
    await clearLibrary();
    localStorage.clear();
  });

  it('saves, orders newest-first, deduplicates by id, and deletes scores', async () => {
    const spy = vi.spyOn(Date, 'now');
    spy.mockReturnValue(1000);
    await saveScoreToLibrary(makeScore('s1', 'Primera'));

    spy.mockReturnValue(2000);
    await saveScoreToLibrary(makeScore('s2', 'Segunda'));

    let loaded = await loadSavedScores();
    expect(loaded.map((s) => s.id)).toEqual(['s2', 's1']);

    // Overwrite s1 with newer timestamp
    spy.mockReturnValue(3000);
    await saveScoreToLibrary(makeScore('s1', 'Primera Actualizada'));
    loaded = await loadSavedScores();
    expect(loaded.map((s) => s.id)).toEqual(['s1', 's2']);
    expect(loaded[0].title).toBe('Primera Actualizada');

    await deleteScoreFromLibrary('s1');
    loaded = await loadSavedScores();
    expect(loaded.map((s) => s.id)).toEqual(['s2']);

    spy.mockRestore();
  });

  it('persists UI preferences safely', () => {
    saveUiPrefs({
      language: 'en',
      noteNamingMode: 'letter',
      keyboardViewMode: 'songRange',
      showSheetMusic: false,
    });
    expect(loadUiPrefs()).toEqual({
      language: 'en',
      noteNamingMode: 'letter',
      keyboardViewMode: 'songRange',
      showSheetMusic: false,
    });
  });
});
