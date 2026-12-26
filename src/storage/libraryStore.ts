import type { Language } from '../i18n/translations';
import type { KeyboardViewMode, NoteNamingMode, ParsedScore } from '../types/music';

const DB_NAME = 'piaknow-library-v1';
const DB_VERSION = 1;
const STORE_NAME = 'scores';
const FALLBACK_KEY = 'piaknow-library-fallback-v1';
const UI_PREFS_KEY = 'piaknow-ui-prefs-v1';

interface StoredScoreRecord {
  id: string;
  score: ParsedScore;
  savedAt: number;
}

export interface UiPrefs {
  language: Language;
  noteNamingMode: NoteNamingMode;
  keyboardViewMode: KeyboardViewMode;
  showSheetMusic: boolean;
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openLibraryDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('No se pudo abrir IndexedDB.'));
  });
}

function readFallbackRecords(): StoredScoreRecord[] {
  try {
    const raw = localStorage.getItem(FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as StoredScoreRecord[]) : [];
  } catch {
    return [];
  }
}

function writeFallbackRecords(records: StoredScoreRecord[]): void {
  try {
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(records));
  } catch {
    // Ignore quota or privacy-mode storage errors
  }
}

function sortByNewest(records: StoredScoreRecord[]): ParsedScore[] {
  return records
    .slice()
    .sort((a, b) => b.savedAt - a.savedAt)
    .map((r) => r.score);
}

export async function loadSavedScores(): Promise<ParsedScore[]> {
  if (hasIndexedDb()) {
    try {
      const db = await openLibraryDb();
      try {
        const records = await new Promise<StoredScoreRecord[]>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const store = tx.objectStore(STORE_NAME);
          const req = store.getAll();
          req.onsuccess = () => resolve((req.result as StoredScoreRecord[]) ?? []);
          req.onerror = () => reject(req.error);
        });
        return sortByNewest(records);
      } finally {
        db.close();
      }
    } catch {
      // Fall back to localStorage below
    }
  }
  return sortByNewest(readFallbackRecords());
}

export async function saveScoreToLibrary(score: ParsedScore): Promise<void> {
  const record: StoredScoreRecord = {
    id: score.id,
    score,
    savedAt: Date.now(),
  };

  if (hasIndexedDb()) {
    try {
      const db = await openLibraryDb();
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          const req = store.put(record);
          req.onsuccess = () => resolve();
          req.onerror = () => reject(req.error);
        });
        return;
      } finally {
        db.close();
      }
    } catch {
      // Fall back to localStorage below
    }
  }

  const existing = readFallbackRecords().filter((r) => r.id !== score.id);
  existing.push(record);
  writeFallbackRecords(existing);
}

export async function deleteScoreFromLibrary(id: string): Promise<void> {
  if (hasIndexedDb()) {
    try {
      const db = await openLibraryDb();
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          const req = store.delete(id);
          req.onsuccess = () => resolve();
          req.onerror = () => reject(req.error);
        });
        return;
      } finally {
        db.close();
      }
    } catch {
      // Fall back to localStorage below
    }
  }

  const remaining = readFallbackRecords().filter((r) => r.id !== id);
  writeFallbackRecords(remaining);
}

export async function clearLibrary(): Promise<void> {
  if (hasIndexedDb()) {
    try {
      const db = await openLibraryDb();
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          const req = store.clear();
          req.onsuccess = () => resolve();
          req.onerror = () => reject(req.error);
        });
      } finally {
        db.close();
      }
    } catch {
      // Ignore
    }
  }
  try {
    localStorage.removeItem(FALLBACK_KEY);
  } catch {
    // Ignore
  }
}

export function loadUiPrefs(): Partial<UiPrefs> {
  try {
    const raw = localStorage.getItem(UI_PREFS_KEY);
    if (!raw) return {};
    const data = JSON.parse(raw) as Partial<UiPrefs>;
    const prefs: Partial<UiPrefs> = {};
    if (data.language === 'es' || data.language === 'en') {
      prefs.language = data.language;
    }
    if (
      data.noteNamingMode === 'solfege' ||
      data.noteNamingMode === 'letter' ||
      data.noteNamingMode === 'none'
    ) {
      prefs.noteNamingMode = data.noteNamingMode;
    }
    if (data.keyboardViewMode === 'full88' || data.keyboardViewMode === 'songRange') {
      prefs.keyboardViewMode = data.keyboardViewMode;
    }
    if (typeof data.showSheetMusic === 'boolean') {
      prefs.showSheetMusic = data.showSheetMusic;
    }
    return prefs;
  } catch {
    return {};
  }
}

export function saveUiPrefs(prefs: UiPrefs): void {
  try {
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}
