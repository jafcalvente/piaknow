import { useCallback, useRef } from 'react';
import type { ActiveKeyState } from '../engine/playbackEngine';
import { TRANSLATIONS, type Language } from '../i18n/translations';
import { formatNoteName } from '../music/noteNames';
import type { PianoLayout } from '../music/pianoLayout';
import type { NoteNamingMode } from '../types/music';

interface PianoKeyboardProps {
  layout: PianoLayout;
  language: Language;
  noteNamingMode: NoteNamingMode;
  preferFlats: boolean;
  /** Notes currently active in the song: midi -> ActiveKeyState */
  activeSongNotes: Map<number, ActiveKeyState>;
  /** Notes currently held by user (via MIDI input or mouse/touch) */
  userPressedNotes: Set<number>;
  /** Monotonic counter per MIDI pitch incremented on each user note-on to retrigger flash */
  userStrikeTokens: Map<number, number>;
  /** Notes required right now in Wait Mode */
  waitTargetNotes: Set<number>;
  /** Notes briefly flashed when wrong key hit in Wait Mode */
  wrongHitNotes: Set<number>;
  onKeyDown: (midi: number) => void;
  onKeyUp: (midi: number) => void;
}

export function PianoKeyboard({
  layout,
  language,
  noteNamingMode,
  preferFlats,
  activeSongNotes,
  userPressedNotes,
  userStrikeTokens,
  waitTargetNotes,
  wrongHitNotes,
  onKeyDown,
  onKeyUp,
}: PianoKeyboardProps) {
  const t = TRANSLATIONS[language].stage;
  const pointerNotesRef = useRef<Map<number, number>>(new Map());

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>, midi: number) => {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture unsupported
      }
      pointerNotesRef.current.set(e.pointerId, midi);
      onKeyDown(midi);
    },
    [onKeyDown],
  );

  const handlePointerRelease = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const midi = pointerNotesRef.current.get(e.pointerId);
      if (midi !== undefined) {
        pointerNotesRef.current.delete(e.pointerId);
        onKeyUp(midi);
      }
    },
    [onKeyUp],
  );

  const isCompact = layout.whiteCount > 36;
  const isWideBlack = layout.whiteCount <= 26;

  const getKeyClassName = (midi: number, isBlack: boolean): string => {
    const classes = ['piano-key', isBlack ? 'black' : 'white'];
    if (midi === 60 && !isBlack) classes.push('middle-c');

    if (wrongHitNotes.has(midi)) {
      classes.push('wrong-hit');
    } else if (userPressedNotes.has(midi)) {
      classes.push('user-pressed');
    } else if (waitTargetNotes.has(midi)) {
      classes.push('wait-target');
    } else {
      const songState = activeSongNotes.get(midi);
      if (songState?.hand === 'right') classes.push('active-rh');
      if (songState?.hand === 'left') classes.push('active-lh');
    }
    return classes.join(' ');
  };

  const renderKey = (keyEntry: PianoLayout['keys'][number]) => {
    const { midi, isBlack, x, width } = keyEntry;
    const isC = midi % 12 === 0;
    const isMiddleC = midi === 60;
    const activeSong = activeSongNotes.get(midi);
    const isUserPressed = userPressedNotes.has(midi);
    const isWaitTarget = waitTargetNotes.has(midi);
    const label = formatNoteName(midi, noteNamingMode, {
      includeOctave: isC,
      preferFlats,
    });
    const ariaName = formatNoteName(midi, noteNamingMode === 'none' ? 'solfege' : noteNamingMode, {
      includeOctave: true,
      preferFlats,
    });

    const showLabel =
      noteNamingMode !== 'none' && (!isBlack || !isCompact || Boolean(activeSong) || isWaitTarget || isUserPressed);

    return (
      <button
        key={midi}
        type="button"
        className={getKeyClassName(midi, isBlack)}
        data-midi={midi}
        aria-label={ariaName}
        style={{
          left: `${x * 100}%`,
          width: `${width * 100}%`,
        }}
        onPointerDown={(e) => handlePointerDown(e, midi)}
        onPointerUp={handlePointerRelease}
        onPointerCancel={handlePointerRelease}
        onLostPointerCapture={handlePointerRelease}
      >
        {isUserPressed && (
          <span
            key={`u-${userStrikeTokens.get(midi) ?? 0}`}
            className="key-strike-flash user-flash"
            aria-hidden="true"
          />
        )}
        {!isUserPressed && !isWaitTarget && activeSong && (
          <>
            <span
              key={`f-${activeSong.noteId}`}
              className={`key-strike-flash ${activeSong.hand === 'left' ? 'lh-flash' : 'rh-flash'} ${activeSong.isRepeat ? 'repeat-flash' : ''}`}
              aria-hidden="true"
            />
            <span
              key={`b-${activeSong.noteId}`}
              className={`key-impact-bar ${activeSong.hand === 'left' ? 'lh-bar' : 'rh-bar'}`}
              aria-hidden="true"
            />
          </>
        )}
        {isMiddleC && !isBlack && <span className="key-middle-c-dot" aria-hidden="true" />}
        {showLabel && (
          <span
            className={`key-label ${isCompact && !isBlack ? 'compact' : ''} ${isBlack ? `black-label ${isWideBlack ? 'wide' : ''}` : ''}`}
          >
            {label}
          </span>
        )}
      </button>
    );
  };

  return (
    <div
      className="keyboard-wrapper"
      role="group"
      aria-label={t.keyboardAria}
    >
      {layout.whiteKeys.map(renderKey)}
      {layout.blackKeys.map(renderKey)}
    </div>
  );
}
