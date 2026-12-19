import {
  FileMusic,
  Piano,
  Upload,
  Usb,
} from 'lucide-react';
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
  onToggleSheetMusic: () => void;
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
  onToggleSheetMusic,
}: HeaderBarProps) {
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
            <div className="brand-sub">Kawai KDP 120 · 88 teclas</div>
          </div>
        </div>

        <label className="sr-only" htmlFor="score-picker">
          Seleccionar pieza
        </label>
        <select
          id="score-picker"
          className="score-select"
          value={activeScore.id}
          onChange={(e) => onSelectScore(e.target.value)}
        >
          {savedScores.length > 0 && (
            <optgroup label="Mi biblioteca (este dispositivo)">
              {savedScores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} — {s.composer}
                </option>
              ))}
            </optgroup>
          )}
          <optgroup label="Biblioteca integrada">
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
          title="Importar MusicXML (.xml, .musicxml, .mxl) o MIDI (.mid)"
        >
          <Upload size={14} aria-hidden="true" />
          Importar
        </button>
      </div>

      <div className="header-center">
        <div
          className="segmented"
          role="group"
          aria-label="Nomenclatura de las notas"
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
            Oculto
          </button>
        </div>

        <div
          className="segmented"
          role="group"
          aria-label="Vista del teclado"
        >
          <button
            type="button"
            aria-pressed={keyboardViewMode === 'full88'}
            onClick={() => onChangeKeyboardViewMode('full88')}
            title="Mostrar las 88 teclas completas (La0 - Do8)"
          >
            88 teclas
          </button>
          <button
            type="button"
            aria-pressed={keyboardViewMode === 'songRange'}
            onClick={() => onChangeKeyboardViewMode('songRange')}
            title="Hacer zoom al rango de teclas usado por la pieza"
          >
            Zoom canción
          </button>
        </div>
      </div>

      <div className="header-right">
        <button
          type="button"
          className={`btn ${showSheetMusic ? 'btn-active-rh' : ''}`}
          aria-pressed={showSheetMusic}
          onClick={onToggleSheetMusic}
          title="Mostrar u ocultar la partitura superior"
        >
          <FileMusic size={14} aria-hidden="true" />
          Partitura
        </button>

        <button
          type="button"
          className={`btn ${midiConnected ? 'btn-active-midi' : ''}`}
          onClick={onOpenMidi}
          title={
            midiConnected
              ? `MIDI conectado: ${midiDeviceName ?? 'Dispositivo'}`
              : 'Conectar teclado USB-MIDI (Kawai KDP 120)'
          }
        >
          <span
            className={`dot-indicator ${midiConnected ? 'connected' : ''}`}
            aria-hidden="true"
          />
          <Usb size={14} aria-hidden="true" />
          {midiConnected ? (midiDeviceName?.slice(0, 14) || 'MIDI activo') : 'MIDI'}
        </button>
      </div>
    </header>
  );
}
