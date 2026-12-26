import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { playMetronomeBeat } from './audio/metronome';
import { pianoAudio } from './audio/pianoAudio';
import { FallingNotesCanvas } from './components/FallingNotesCanvas';
import { HeaderBar } from './components/HeaderBar';
import { ImportModal } from './components/ImportModal';
import { MidiModal } from './components/MidiModal';
import { PianoKeyboard } from './components/PianoKeyboard';
import { PracticeControls } from './components/PracticeControls';
import {
  CollapsedSheetBanner,
  SheetMusicPanel,
} from './components/SheetMusicPanel';
import {
  type ActiveKeyState,
  advanceLoopTime,
  applyWaitModeNoteHit,
  createIdleWaitState,
  findNoteIndexAtTime,
  getActiveKeyStatesAtTime,
  getBeatIndexAtTime,
  getMeasureAtTime,
  getMeasureBounds,
  getWaitTargetsAt,
  isHandEnabled,
} from './engine/playbackEngine';
import { TRANSLATIONS, type Language } from './i18n/translations';
import { webMidi } from './midi/webMidi';
import { parseMidiFile } from './music/midiParser';
import { parseMusicXml } from './music/musicXmlParser';
import { extractMusicXmlFromMxl } from './music/mxlLoader';
import { formatNoteName } from './music/noteNames';
import { convertPdfViaLocalOmr } from './music/pdfOmrClient';
import {
  computePianoLayout,
  computeSongKeyRange,
  PIANO_MAX_MIDI,
  PIANO_MIN_MIDI,
} from './music/pianoLayout';
import { BUILT_IN_SCORES } from './samples/builtInScores';
import {
  deleteScoreFromLibrary,
  loadSavedScores,
  loadUiPrefs,
  saveScoreToLibrary,
  saveUiPrefs,
} from './storage/libraryStore';
import type {
  AudioStatus,
  KeyboardViewMode,
  MidiDeviceInfo,
  NoteNamingMode,
  ParsedScore,
  WaitModeState,
} from './types/music';

function parseBuiltIn(id: string): ParsedScore {
  const meta = BUILT_IN_SCORES.find((s) => s.id === id) ?? BUILT_IN_SCORES[0];
  return parseMusicXml(meta.musicXml, { id: meta.id, fallbackTitle: meta.title });
}

export default function App() {
  const [customScores, setCustomScores] = useState<ParsedScore[]>([]);
  const [activeScore, setActiveScore] = useState<ParsedScore>(() => parseBuiltIn('fur-elise'));

  // View & preferences (persisted locally per device)
  const initialPrefs = useMemo(() => loadUiPrefs(), []);
  const [language, setLanguage] = useState<Language>(initialPrefs.language ?? 'es');
  const [noteNamingMode, setNoteNamingMode] = useState<NoteNamingMode>(
    initialPrefs.noteNamingMode ?? 'solfege',
  );
  const [keyboardViewMode, setKeyboardViewMode] = useState<KeyboardViewMode>(
    initialPrefs.keyboardViewMode ?? 'full88',
  );
  const [showSheetMusic, setShowSheetMusic] = useState<boolean>(
    initialPrefs.showSheetMusic ?? true,
  );
  const [sheetUnavailable, setSheetUnavailable] = useState<boolean>(false);
  const [importOpen, setImportOpen] = useState<boolean>(false);
  const [midiOpen, setMidiOpen] = useState<boolean>(false);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);
  const t = TRANSLATIONS[language];

  // Audio status
  const [audioStatus, setAudioStatus] = useState<AudioStatus>(() => pianoAudio.getStatus());

  // Playback state
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [displayTime, setDisplayTime] = useState<number>(0);
  const [speed, setSpeed] = useState<number>(1.0);
  const [rightHandEnabled, setRightHandEnabled] = useState<boolean>(true);
  const [leftHandEnabled, setLeftHandEnabled] = useState<boolean>(true);
  const [loopEnabled, setLoopEnabled] = useState<boolean>(false);
  const [loopStartMeasure, setLoopStartMeasure] = useState<number>(1);
  const [loopEndMeasure, setLoopEndMeasure] = useState<number>(() =>
    Math.min(4, Math.max(1, parseBuiltIn('fur-elise').measures.length)),
  );
  const [waitModeEnabled, setWaitModeEnabled] = useState<boolean>(false);
  const [metronomeEnabled, setMetronomeEnabled] = useState<boolean>(false);
  const [volume, setVolume] = useState<number>(0.8);

  // Active keyboard visuals
  const [activeSongNotes, setActiveSongNotes] = useState<Map<number, ActiveKeyState>>(() => new Map());
  const [userPressedNotes, setUserPressedNotes] = useState<Set<number>>(() => new Set());
  const [userStrikeTokens, setUserStrikeTokens] = useState<Map<number, number>>(() => new Map());
  const [waitTargetNotes, setWaitTargetNotes] = useState<Set<number>>(() => new Set());
  const [wrongHitNotes, setWrongHitNotes] = useState<Set<number>>(() => new Set());

  // MIDI state
  const [midiDevices, setMidiDevices] = useState<MidiDeviceInfo[]>([]);
  const [activeMidiDeviceId, setActiveMidiDeviceId] = useState<string | null>(null);
  const [midiError, setMidiError] = useState<string | null>(null);
  const [playWebAudioOnMidi, setPlayWebAudioOnMidi] = useState<boolean>(false);
  const [lastMidiNote, setLastMidiNote] = useState<{ midi: number; velocity: number } | null>(null);

  // Mutable high-frequency refs for jitter-free 60fps loop
  const currentTimeRef = useRef<number>(0);
  const lastFrameMsRef = useRef<number>(0);
  const nextTriggerIdxRef = useRef<number>(0);
  const lastBeatKeyRef = useRef<string>('');
  const waitStateRef = useRef<WaitModeState>(createIdleWaitState(0));
  const wrongTimersRef = useRef<Map<number, number>>(new Map());
  const isPlayingRef = useRef<boolean>(false);
  const speedRef = useRef<number>(1);
  const rightHandRef = useRef<boolean>(true);
  const leftHandRef = useRef<boolean>(true);
  const loopEnabledRef = useRef<boolean>(false);
  const waitModeEnabledRef = useRef<boolean>(false);
  const metronomeEnabledRef = useRef<boolean>(false);
  const volumeRef = useRef<number>(0.8);
  const scoreRef = useRef<ParsedScore>(activeScore);
  const playWebAudioOnMidiRef = useRef<boolean>(false);

  isPlayingRef.current = isPlaying;
  speedRef.current = speed;
  rightHandRef.current = rightHandEnabled;
  leftHandRef.current = leftHandEnabled;
  loopEnabledRef.current = loopEnabled;
  waitModeEnabledRef.current = waitModeEnabled;
  metronomeEnabledRef.current = metronomeEnabled;
  volumeRef.current = volume;
  scoreRef.current = activeScore;
  playWebAudioOnMidiRef.current = playWebAudioOnMidi;

  const loopBounds = useMemo(
    () => getMeasureBounds(activeScore.measures, loopStartMeasure, loopEndMeasure),
    [activeScore.measures, loopStartMeasure, loopEndMeasure],
  );
  const loopBoundsRef = useRef(loopBounds);
  loopBoundsRef.current = loopBounds;

  // Shared pixel-exact piano layout for both FallingNotesCanvas and PianoKeyboard
  const pianoLayout = useMemo(() => {
    if (keyboardViewMode === 'full88') {
      return computePianoLayout(PIANO_MIN_MIDI, PIANO_MAX_MIDI);
    }
    const range = computeSongKeyRange(activeScore.minMidi, activeScore.maxMidi, 2);
    return computePianoLayout(range.minMidi, range.maxMidi);
  }, [keyboardViewMode, activeScore.minMidi, activeScore.maxMidi]);

  const builtInEntries = useMemo(
    () =>
      BUILT_IN_SCORES.map((s) => ({
        id: s.id,
        title: TRANSLATIONS[language].builtInScores[s.id]?.title ?? s.title,
        composer: s.composer,
      })),
    [language],
  );

  const savedEntries = useMemo(
    () => customScores.map((s) => ({ id: s.id, title: s.title, composer: s.composer })),
    [customScores],
  );

  // Sync document language and title
  useEffect(() => {
    document.documentElement.lang = language;
    document.title = TRANSLATIONS[language].meta.pageTitle;
  }, [language]);

  // Hydrate persistent personal library from IndexedDB on mount
  useEffect(() => {
    let cancelled = false;
    void loadSavedScores().then((scores) => {
      if (!cancelled && scores.length > 0) {
        setCustomScores(scores);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist lightweight UI preferences
  useEffect(() => {
    saveUiPrefs({ language, noteNamingMode, keyboardViewMode, showSheetMusic });
  }, [language, noteNamingMode, keyboardViewMode, showSheetMusic]);

  // Subscribe to piano audio status
  useEffect(() => {
    return pianoAudio.onStatusChange(setAudioStatus);
  }, []);

  // Update volume
  useEffect(() => {
    pianoAudio.setVolume(volume);
  }, [volume]);

  const syncActiveSongNotes = useCallback((timeSec: number) => {
    const score = scoreRef.current;
    setActiveSongNotes(
      getActiveKeyStatesAtTime(
        score.notes,
        timeSec,
        rightHandRef.current,
        leftHandRef.current,
      ),
    );
  }, []);

  const clearWaitState = useCallback((nextIndex: number) => {
    waitStateRef.current = createIdleWaitState(nextIndex);
    setWaitTargetNotes(new Set());
  }, []);

  const seekTo = useCallback(
    (timeSec: number, stopAudio = true) => {
      const score = scoreRef.current;
      const clamped = Math.max(0, Math.min(score.duration, timeSec));
      currentTimeRef.current = clamped;
      nextTriggerIdxRef.current = findNoteIndexAtTime(score.notes, clamped, 0.01);
      lastBeatKeyRef.current = '';
      clearWaitState(nextTriggerIdxRef.current);
      if (stopAudio) {
        pianoAudio.stopAll();
      }
      setDisplayTime(clamped);
      syncActiveSongNotes(clamped);
    },
    [clearWaitState, syncActiveSongNotes],
  );

  const loadScore = useCallback(
    (score: ParsedScore) => {
      pianoAudio.stopAll();
      setIsPlaying(false);
      isPlayingRef.current = false;
      setActiveScore(score);
      scoreRef.current = score;
      setSheetUnavailable(!score.musicXml?.trim());
      currentTimeRef.current = 0;
      nextTriggerIdxRef.current = 0;
      lastBeatKeyRef.current = '';
      clearWaitState(0);
      setDisplayTime(0);
      setActiveSongNotes(new Map());
      setLoopStartMeasure(1);
      setLoopEndMeasure(Math.min(4, Math.max(1, score.measures.length)));
    },
    [clearWaitState],
  );

  const handleSelectScore = useCallback(
    (id: string) => {
      setPdfNotice(null);
      const custom = customScores.find((s) => s.id === id);
      if (custom) {
        loadScore(custom);
        return;
      }
      loadScore(parseBuiltIn(id));
    },
    [customScores, loadScore],
  );

  const handleImportFile = useCallback(
    async (file: File, options?: { sheets?: string }) => {
      const lower = file.name.toLowerCase();
      const baseTitle = file.name.replace(/\.[^.]+$/, '');
      let parsed: ParsedScore;
      let notice: string | null = null;

      if (lower.endsWith('.pdf')) {
        const { xmlText, skippedSheets } = await convertPdfViaLocalOmr(file, {
          sheets: options?.sheets,
        });
        parsed = {
          ...parseMusicXml(xmlText, { fallbackTitle: baseTitle }),
          sourceFormat: 'pdf',
        };
        if (skippedSheets.length > 0) {
          notice = `${t.stage.pdfSkippedPrefix} ${skippedSheets.join(', ')})`;
        }
      } else if (lower.endsWith('.mxl')) {
        const buffer = await file.arrayBuffer();
        const xmlText = await extractMusicXmlFromMxl(buffer);
        parsed = {
          ...parseMusicXml(xmlText, { fallbackTitle: baseTitle }),
          sourceFormat: 'musicxml',
        };
      } else if (lower.endsWith('.xml') || lower.endsWith('.musicxml')) {
        const xmlText = await file.text();
        parsed = {
          ...parseMusicXml(xmlText, { fallbackTitle: baseTitle }),
          sourceFormat: 'musicxml',
        };
      } else if (lower.endsWith('.mid') || lower.endsWith('.midi')) {
        const buffer = await file.arrayBuffer();
        parsed = {
          ...parseMidiFile(buffer, { fallbackTitle: baseTitle }),
          sourceFormat: 'midi',
        };
      } else {
        throw new Error(t.stage.unsupportedFormatError);
      }

      setCustomScores((prev) => [parsed, ...prev.filter((s) => s.id !== parsed.id)]);
      await saveScoreToLibrary(parsed);
      setPdfNotice(notice ?? t.stage.savedToDeviceNotice);
      loadScore(parsed);
    },
    [loadScore, t.stage.pdfSkippedPrefix, t.stage.savedToDeviceNotice, t.stage.unsupportedFormatError],
  );

  const handleDeleteSavedScore = useCallback(
    (id: string) => {
      void deleteScoreFromLibrary(id);
      setCustomScores((prev) => prev.filter((s) => s.id !== id));
      if (scoreRef.current.id === id) {
        setPdfNotice(null);
        loadScore(parseBuiltIn('fur-elise'));
      }
    },
    [loadScore],
  );

  const flashWrongKey = useCallback((midi: number) => {
    setWrongHitNotes((prev) => {
      const next = new Set(prev);
      next.add(midi);
      return next;
    });
    const prevTimer = wrongTimersRef.current.get(midi);
    if (prevTimer) window.clearTimeout(prevTimer);
    const timer = window.setTimeout(() => {
      setWrongHitNotes((prev) => {
        const next = new Set(prev);
        next.delete(midi);
        return next;
      });
      wrongTimersRef.current.delete(midi);
    }, 280);
    wrongTimersRef.current.set(midi, timer);
  }, []);

  const handleUserNoteDown = useCallback(
    (midi: number, velocity: number, fromMidiDevice: boolean) => {
      setUserPressedNotes((prev) => {
        const next = new Set(prev);
        next.add(midi);
        return next;
      });
      setUserStrikeTokens((prev) => {
        const next = new Map(prev);
        next.set(midi, (next.get(midi) ?? 0) + 1);
        return next;
      });

      if (fromMidiDevice) {
        setLastMidiNote({ midi, velocity });
        if (playWebAudioOnMidiRef.current) {
          void pianoAudio.ensureReady();
          pianoAudio.noteOn(midi, velocity);
        }
      } else {
        void pianoAudio.ensureReady();
        pianoAudio.noteOn(midi, velocity);
      }

      // Check Wait Mode target satisfaction
      if (waitStateRef.current.active) {
        const result = applyWaitModeNoteHit(waitStateRef.current, midi);
        waitStateRef.current = result.state;
        if (result.matched) {
          if (result.completedChord) {
            nextTriggerIdxRef.current = result.state.nextNoteIndex;
            setWaitTargetNotes(new Set());
            // Play brief chime? No, user already heard their own piano/key press.
            lastFrameMsRef.current = performance.now();
          } else {
            const remaining = new Set(
              result.state.requiredPitches.filter((p) => !result.state.satisfiedPitches.includes(p)),
            );
            setWaitTargetNotes(remaining);
          }
        } else {
          flashWrongKey(midi);
        }
      }
    },
    [flashWrongKey],
  );

  const handleUserNoteUp = useCallback((midi: number, fromMidiDevice: boolean) => {
    setUserPressedNotes((prev) => {
      if (!prev.has(midi)) return prev;
      const next = new Set(prev);
      next.delete(midi);
      return next;
    });

    if (!fromMidiDevice || playWebAudioOnMidiRef.current) {
      pianoAudio.noteOff(midi);
    }
  }, []);

  // Wire Web MIDI manager once
  useEffect(() => {
    webMidi.setHandlers({
      onNoteOn: (midi, velocity) => handleUserNoteDown(midi, velocity, true),
      onNoteOff: (midi) => handleUserNoteUp(midi, true),
      onDevicesChange: (devices, activeId) => {
        setMidiDevices(devices);
        setActiveMidiDeviceId(activeId);
      },
    });
    return () => {
      webMidi.dispose();
    };
  }, [handleUserNoteDown, handleUserNoteUp]);

  const handleRequestMidiConnect = useCallback(async () => {
    setMidiError(null);
    try {
      const devices = await webMidi.connect();
      setMidiDevices(devices);
      setActiveMidiDeviceId(webMidi.getActiveDeviceId());
    } catch (err) {
      setMidiError(err instanceof Error ? err.message : t.midiModal.genericMidiError);
    }
  }, [t.midiModal.genericMidiError]);

  const handleSelectMidiDevice = useCallback((id: string | null) => {
    webMidi.selectDevice(id);
    setActiveMidiDeviceId(id);
  }, []);

  const togglePlay = useCallback(() => {
    void pianoAudio.ensureReady();
    if (isPlayingRef.current) {
      pianoAudio.stopAll();
      setIsPlaying(false);
      isPlayingRef.current = false;
      clearWaitState(nextTriggerIdxRef.current);
      return;
    }

    const score = scoreRef.current;
    if (currentTimeRef.current >= score.duration - 0.05) {
      seekTo(loopEnabledRef.current ? loopBoundsRef.current.startTime : 0);
    } else if (loopEnabledRef.current) {
      const { startTime, endTime } = loopBoundsRef.current;
      if (currentTimeRef.current < startTime || currentTimeRef.current >= endTime) {
        seekTo(startTime);
      }
    }

    lastFrameMsRef.current = performance.now();
    setIsPlaying(true);
    isPlayingRef.current = true;
  }, [clearWaitState, seekTo]);

  const handleRestart = useCallback(() => {
    const target = loopEnabledRef.current ? loopBoundsRef.current.startTime : 0;
    seekTo(target);
  }, [seekTo]);

  // Main real-time playback & Wait Mode scheduler loop
  useEffect(() => {
    let rafId = 0;
    let lastUiUpdateMs = 0;

    const tick = (nowMs: number) => {
      if (isPlayingRef.current) {
        const dtRaw = Math.min(0.08, Math.max(0, (nowMs - lastFrameMsRef.current) / 1000));
        lastFrameMsRef.current = nowMs;

        const score = scoreRef.current;
        const speedVal = speedRef.current;
        const waitOn = waitModeEnabledRef.current;
        const loopOn = loopEnabledRef.current;
        const { startTime: loopStart, endTime: loopEnd } = loopBoundsRef.current;

        if (waitStateRef.current.active) {
          // Stay paused at targetTime until user plays the required chord
          currentTimeRef.current = waitStateRef.current.targetTime ?? currentTimeRef.current;
        } else {
          const proposedTime = currentTimeRef.current + dtRaw * speedVal;

          // Wait Mode check: stop right before the next enabled chord
          if (waitOn) {
            const limit = loopOn ? loopEnd : undefined;
            const nextWait = getWaitTargetsAt(
              score.notes,
              nextTriggerIdxRef.current,
              rightHandRef.current,
              leftHandRef.current,
              limit,
            );
            if (nextWait && proposedTime >= nextWait.targetTime) {
              currentTimeRef.current = nextWait.targetTime;
              waitStateRef.current = {
                active: true,
                nextNoteIndex: nextWait.nextNoteIndex,
                requiredPitches: nextWait.requiredPitches,
                satisfiedPitches: [],
                targetTime: nextWait.targetTime,
              };
              setWaitTargetNotes(new Set(nextWait.requiredPitches));
              setDisplayTime(currentTimeRef.current);
              syncActiveSongNotes(currentTimeRef.current);
              rafId = window.requestAnimationFrame(tick);
              return;
            }
          }

          // Check A–B Loop boundary
          const loopRes = advanceLoopTime(proposedTime, loopOn, loopStart, loopEnd);
          if (loopRes.looped) {
            pianoAudio.stopAll();
            currentTimeRef.current = loopRes.time;
            nextTriggerIdxRef.current = findNoteIndexAtTime(score.notes, loopRes.time, 0.01);
            lastBeatKeyRef.current = '';
            clearWaitState(nextTriggerIdxRef.current);
          } else {
            currentTimeRef.current = proposedTime;
          }

          // Trigger audio notes crossing currentTime
          let triggeredThisFrame = false;
          if (!waitOn) {
            while (nextTriggerIdxRef.current < score.notes.length) {
              const note = score.notes[nextTriggerIdxRef.current];
              if (note.startTime > currentTimeRef.current + 0.005) break;
              if (isHandEnabled(note.hand, rightHandRef.current, leftHandRef.current)) {
                const scaledDur = note.duration / Math.max(0.25, speedVal);
                pianoAudio.playNote(note.midi, scaledDur, note.velocity);
                triggeredThisFrame = true;
              }
              nextTriggerIdxRef.current += 1;
            }
          }
          if (triggeredThisFrame) {
            syncActiveSongNotes(currentTimeRef.current);
          }

          // Metronome clicks aligned with measure beats
          if (metronomeEnabledRef.current) {
            const curMeasure = getMeasureAtTime(score.measures, currentTimeRef.current);
            if (curMeasure) {
              const { beatIndex, isAccent } = getBeatIndexAtTime(curMeasure, currentTimeRef.current);
              const beatKey = `${curMeasure.number}:${beatIndex}`;
              if (beatKey !== lastBeatKeyRef.current) {
                lastBeatKeyRef.current = beatKey;
                playMetronomeBeat(pianoAudio.getAudioContext(), isAccent, volumeRef.current);
              }
            }
          }

          // Stop cleanly at end of score
          if (!loopOn && currentTimeRef.current >= score.duration + 0.15) {
            currentTimeRef.current = score.duration;
            isPlayingRef.current = false;
            setIsPlaying(false);
            pianoAudio.stopAll();
            setDisplayTime(score.duration);
            setActiveSongNotes(new Map());
          }
        }

        // Throttle React UI state updates to ~25Hz (Canvas & OSMD cursor run at full 60fps via ref)
        if (nowMs - lastUiUpdateMs > 38) {
          lastUiUpdateMs = nowMs;
          setDisplayTime(currentTimeRef.current);
          syncActiveSongNotes(currentTimeRef.current);
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [clearWaitState, syncActiveSongNotes]);

  // Keyboard shortcuts (Space = play/pause, R = restart, Arrows = step measure)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (importOpen || midiOpen) return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleRestart();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        const cur = getMeasureAtTime(scoreRef.current.measures, currentTimeRef.current);
        const targetIdx = Math.max(0, (cur?.number ?? 1) - 2);
        seekTo(scoreRef.current.measures[targetIdx]?.startTime ?? 0);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        const cur = getMeasureAtTime(scoreRef.current.measures, currentTimeRef.current);
        const targetIdx = Math.min(
          scoreRef.current.measures.length - 1,
          cur?.number ?? 0,
        );
        seekTo(scoreRef.current.measures[targetIdx]?.startTime ?? 0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRestart, importOpen, midiOpen, seekTo, togglePlay]);

  const currentMeasure =
    getMeasureAtTime(activeScore.measures, displayTime)?.number ?? 1;
  const activeMidiDevice = midiDevices.find((d) => d.id === activeMidiDeviceId) ?? null;
  const preferFlats = activeScore.keyFifths < 0;

  const waitLabel = useMemo(() => {
    if (waitTargetNotes.size === 0) return '';
    const mode = noteNamingMode === 'none' ? 'solfege' : noteNamingMode;
    return Array.from(waitTargetNotes)
      .sort((a, b) => a - b)
      .map((m) => formatNoteName(m, mode, { includeOctave: false, preferFlats }))
      .join(' + ');
  }, [waitTargetNotes, noteNamingMode, preferFlats]);

  const handleSheetRenderError = useCallback(() => {
    setSheetUnavailable(true);
  }, []);

  const activeDisplayTitle =
    TRANSLATIONS[language].builtInScores[activeScore.id]?.title ?? activeScore.title;

  return (
    <div className="app-shell">
      <HeaderBar
        builtInScores={builtInEntries}
        savedScores={savedEntries}
        activeScore={activeScore}
        onSelectScore={handleSelectScore}
        onOpenImport={() => setImportOpen(true)}
        onOpenMidi={() => setMidiOpen(true)}
        midiConnected={Boolean(activeMidiDevice)}
        midiDeviceName={activeMidiDevice?.name ?? null}
        noteNamingMode={noteNamingMode}
        onChangeNoteNamingMode={setNoteNamingMode}
        keyboardViewMode={keyboardViewMode}
        onChangeKeyboardViewMode={setKeyboardViewMode}
        showSheetMusic={showSheetMusic}
        sheetAvailable={!sheetUnavailable}
        onToggleSheetMusic={() => {
          if (!sheetUnavailable) setShowSheetMusic((v) => !v);
        }}
        language={language}
        onChangeLanguage={setLanguage}
      />

      <main className="stage">
        {!sheetUnavailable &&
          (showSheetMusic ? (
            <SheetMusicPanel
              score={activeScore}
              displayTitle={activeDisplayTitle}
              language={language}
              currentTimeRef={currentTimeRef}
              isPlaying={isPlaying}
              onToggleCollapse={() => setShowSheetMusic(false)}
              onRenderError={handleSheetRenderError}
            />
          ) : (
            <CollapsedSheetBanner
              title={activeDisplayTitle}
              language={language}
              onExpand={() => setShowSheetMusic(true)}
            />
          ))}

        <div className="piano-stage">
          {waitTargetNotes.size > 0 && (
            <div className="wait-banner" role="status" aria-live="polite">
              {t.stage.waitPlayPrefix} <strong>{waitLabel}</strong>
            </div>
          )}

          {(pdfNotice || activeScore.strippedNonPianoParts) && (
            <div className="strip-toast" role="status">
              {pdfNotice ? pdfNotice : t.stage.pianoOnlyNotice}
              {pdfNotice && activeScore.strippedNonPianoParts ? t.stage.pianoOnlySuffix : ''}
            </div>
          )}

          <div
            className={`audio-pill ${audioStatus === 'ready' ? 'ready' : ''}`}
            aria-live="polite"
          >
            {audioStatus === 'ready'
              ? t.stage.audioReady
              : audioStatus === 'loading'
                ? t.stage.audioLoading
                : audioStatus === 'fallback'
                  ? t.stage.audioFallback
                  : t.stage.audioIdle}
          </div>

          <FallingNotesCanvas
            notes={activeScore.notes}
            measures={activeScore.measures}
            layout={pianoLayout}
            language={language}
            currentTimeRef={currentTimeRef}
            rightHandEnabled={rightHandEnabled}
            leftHandEnabled={leftHandEnabled}
            noteNamingMode={noteNamingMode}
            preferFlats={preferFlats}
            loopEnabled={loopEnabled}
            loopStartTime={loopBounds.startTime}
            loopEndTime={loopBounds.endTime}
            waitStateRef={waitStateRef}
          />

          <PianoKeyboard
            layout={pianoLayout}
            language={language}
            noteNamingMode={noteNamingMode}
            preferFlats={preferFlats}
            activeSongNotes={activeSongNotes}
            userPressedNotes={userPressedNotes}
            userStrikeTokens={userStrikeTokens}
            waitTargetNotes={waitTargetNotes}
            wrongHitNotes={wrongHitNotes}
            onKeyDown={(midi) => handleUserNoteDown(midi, 94, false)}
            onKeyUp={(midi) => handleUserNoteUp(midi, false)}
          />
        </div>
      </main>

      <PracticeControls
        language={language}
        isPlaying={isPlaying}
        onTogglePlay={togglePlay}
        onRestart={handleRestart}
        currentTime={displayTime}
        duration={activeScore.duration}
        onSeek={(t) => seekTo(t)}
        currentMeasure={currentMeasure}
        totalMeasures={activeScore.measures.length}
        baseTempoBpm={activeScore.tempoBpm}
        speed={speed}
        onChangeSpeed={setSpeed}
        rightHandEnabled={rightHandEnabled}
        onToggleRightHand={() => {
          setRightHandEnabled((v) => {
            rightHandRef.current = !v;
            syncActiveSongNotes(currentTimeRef.current);
            return !v;
          });
        }}
        leftHandEnabled={leftHandEnabled}
        onToggleLeftHand={() => {
          setLeftHandEnabled((v) => {
            leftHandRef.current = !v;
            syncActiveSongNotes(currentTimeRef.current);
            return !v;
          });
        }}
        loopEnabled={loopEnabled}
        onToggleLoop={() => setLoopEnabled((v) => !v)}
        loopStartMeasure={loopBounds.clampedStart}
        loopEndMeasure={loopBounds.clampedEnd}
        loopStartTime={loopBounds.startTime}
        loopEndTime={loopBounds.endTime}
        onChangeLoopMeasures={(start, end) => {
          setLoopStartMeasure(start);
          setLoopEndMeasure(end);
        }}
        waitModeEnabled={waitModeEnabled}
        onToggleWaitMode={() => {
          setWaitModeEnabled((v) => {
            const next = !v;
            waitModeEnabledRef.current = next;
            if (!next) {
              clearWaitState(nextTriggerIdxRef.current);
            }
            return next;
          });
        }}
        metronomeEnabled={metronomeEnabled}
        onToggleMetronome={() => setMetronomeEnabled((v) => !v)}
        volume={volume}
        onChangeVolume={setVolume}
      />

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        language={language}
        activeScoreId={activeScore.id}
        savedScores={customScores}
        onSelectSaved={handleSelectScore}
        onDeleteSaved={handleDeleteSavedScore}
        onSelectBuiltIn={handleSelectScore}
        onImportFile={handleImportFile}
      />

      <MidiModal
        open={midiOpen}
        onClose={() => setMidiOpen(false)}
        language={language}
        supported={webMidi.isSupported()}
        devices={midiDevices}
        activeDeviceId={activeMidiDeviceId}
        error={midiError}
        onRequestConnect={() => void handleRequestMidiConnect()}
        onSelectDevice={handleSelectMidiDevice}
        playWebAudioOnMidi={playWebAudioOnMidi}
        onTogglePlayWebAudioOnMidi={setPlayWebAudioOnMidi}
        lastMidiNote={lastMidiNote}
        noteNamingMode={noteNamingMode}
      />
    </div>
  );
}
