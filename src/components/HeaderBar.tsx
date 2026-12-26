import {
  FileMusic,
  Piano,
  Upload,
  Usb,
} from 'lucide-react';
import { TRANSLATIONS, type Language } from '../i18n/translations';
import type {
  KeyboardViewMode,
  NoteNamingMode,
  ParsedScore,
} from '../types/music';

interface ScoreEntry {
  id: string;
  title: string;
  composer: string;
}

interface HeaderBarProps {
  builtInScores: ScoreEntry[];
  savedScores: ScoreEntry[];
  activeScore: ParsedScore;
  onSelectScore: (id: string) => void;
  onOpenImport: () => void;
  onOpenMidi: () => void;
  midiConnected: boolean;
  midiDeviceName: string | null;
  noteNamingMode: NoteNamingMode;
  onChangeNoteNamingMode: (mode: NoteNamingMode) => void;
  keyboardViewMode: KeyboardViewMode;
  onChangeKeyboardViewMode: (mode: KeyboardViewMode) => void;
  showSheetMusic: boolean;
  sheetAvailable: boolean;
  onToggleSheetMusic: () => void;
  language: Language;
  onChangeLanguage: (lang: Language) => void;
}

export function HeaderBar({
  builtInScores,
  savedScores,
  activeScore,
  onSelectScore,
  onOpenImport,
  onOpenMidi,
  midiConnected,
  midiDeviceName,
  noteNamingMode,
  onChangeNoteNamingMode,
  keyboardViewMode,
  onChangeKeyboardViewMode,
  showSheetMusic,
  sheetAvailable,
  onToggleSheetMusic,
  language,
  onChangeLanguage,
}: HeaderBarProps) {
  const t = TRANSLATIONS[language].header;

  return (
    <header className="header-bar">
      <div className="header-left">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <Piano size={18} color="#38bdf8" />
          </div>
          <div>
            <div className="brand-name">
              Pia<span>Know</span>
            </div>
            <div className="brand-sub">{t.subtitle88Keys}</div>
          </div>
        </div>

        <label className="sr-only" htmlFor="score-picker">
          {t.selectPieceAria}
        </label>
        <select
          id="score-picker"
          className="score-select"
          value={activeScore.id}
          onChange={(e) => onSelectScore(e.target.value)}
        >
          {savedScores.length > 0 && (
            <optgroup label={t.savedGroupLabel}>
              {savedScores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} — {s.composer}
                </option>
              ))}
            </optgroup>
          )}
          <optgroup label={t.builtInGroupLabel}>
            {builtInScores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title} — {s.composer}
              </option>
            ))}
          </optgroup>
        </select>

        <button
          type="button"
          className="btn"
          onClick={onOpenImport}
          title={t.importTitle}
        >
          <Upload size={14} aria-hidden="true" />
          {t.importBtn}
        </button>
      </div>

      <div className="header-center">
        <div
          className="segmented"
          role="group"
          aria-label={t.namingAria}
        >
          <button
            type="button"
            aria-pressed={noteNamingMode === 'solfege'}
            onClick={() => onChangeNoteNamingMode('solfege')}
          >
            Do-Re-Mi
          </button>
          <button
            type="button"
            aria-pressed={noteNamingMode === 'letter'}
            onClick={() => onChangeNoteNamingMode('letter')}
          >
            C-D-E
          </button>
          <button
            type="button"
            aria-pressed={noteNamingMode === 'none'}
            onClick={() => onChangeNoteNamingMode('none')}
          >
            {t.namingHidden}
          </button>
        </div>

        <div
          className="segmented"
          role="group"
          aria-label={t.keyboardViewAria}
        >
          <button
            type="button"
            aria-pressed={keyboardViewMode === 'full88'}
            onClick={() => onChangeKeyboardViewMode('full88')}
            title={t.full88Title}
          >
            {t.full88}
          </button>
          <button
            type="button"
            aria-pressed={keyboardViewMode === 'songRange'}
            onClick={() => onChangeKeyboardViewMode('songRange')}
            title={t.songRangeTitle}
          >
            {t.songRange}
          </button>
        </div>
      </div>

      <div className="header-right">
        <div
          className="segmented"
          role="group"
          aria-label={t.languageAria}
        >
          <button
            type="button"
            aria-pressed={language === 'es'}
            onClick={() => onChangeLanguage('es')}
            title="Español"
          >
            ES
          </button>
          <button
            type="button"
            aria-pressed={language === 'en'}
            onClick={() => onChangeLanguage('en')}
            title="English"
          >
            EN
          </button>
        </div>

        <button
          type="button"
          className={`btn ${sheetAvailable && showSheetMusic ? 'btn-active-rh' : ''}`}
          aria-pressed={sheetAvailable && showSheetMusic}
          disabled={!sheetAvailable}
          onClick={onToggleSheetMusic}
          title={sheetAvailable ? t.sheetTitleToggle : t.sheetUnavailableTitle}
        >
          <FileMusic size={14} aria-hidden="true" />
          {t.sheetBtn}
        </button>

        <button
          type="button"
          className={`btn ${midiConnected ? 'btn-active-midi' : ''}`}
          onClick={onOpenMidi}
          title={
            midiConnected
              ? t.midiConnectedTitle(midiDeviceName ?? t.midiBtn)
              : t.midiDisconnectedTitle
          }
        >
          <span
            className={`dot-indicator ${midiConnected ? 'connected' : ''}`}
            aria-hidden="true"
          />
          <Usb size={14} aria-hidden="true" />
          {midiConnected ? (midiDeviceName?.slice(0, 14) || t.midiActiveFallback) : t.midiBtn}
        </button>
      </div>
    </header>
  );
}
