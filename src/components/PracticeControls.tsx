import { useEffect, useRef } from 'react';
import {
  Bell,
  Hand,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { TRANSLATIONS, type Language } from '../i18n/translations';
import { formatTimeSeconds } from '../music/noteNames';

interface PracticeControlsProps {
  language: Language;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onRestart: () => void;
  currentTime: number;
  duration: number;
  onSeek: (timeSec: number) => void;
  currentMeasure: number;
  totalMeasures: number;
  baseTempoBpm: number;
  speed: number;
  onChangeSpeed: (speed: number) => void;
  rightHandEnabled: boolean;
  onToggleRightHand: () => void;
  leftHandEnabled: boolean;
  onToggleLeftHand: () => void;
  loopEnabled: boolean;
  onToggleLoop: () => void;
  loopStartMeasure: number;
  loopEndMeasure: number;
  loopStartTime: number;
  loopEndTime: number;
  onChangeLoopMeasures: (start: number, end: number) => void;
  waitModeEnabled: boolean;
  onToggleWaitMode: () => void;
  metronomeEnabled: boolean;
  onToggleMetronome: () => void;
  volume: number;
  onChangeVolume: (vol: number) => void;
}

function syncSliderVars(el: HTMLInputElement | null, value: number, min: number, max: number): void {
  if (!el) return;
  el.style.setProperty('--attr-min', String(min));
  el.style.setProperty('--attr-max', String(max));
  el.style.setProperty('--control-value', String(value));
}

export function PracticeControls({
  language,
  isPlaying,
  onTogglePlay,
  onRestart,
  currentTime,
  duration,
  onSeek,
  currentMeasure,
  totalMeasures,
  baseTempoBpm,
  speed,
  onChangeSpeed,
  rightHandEnabled,
  onToggleRightHand,
  leftHandEnabled,
  onToggleLeftHand,
  loopEnabled,
  onToggleLoop,
  loopStartMeasure,
  loopEndMeasure,
  loopStartTime,
  loopEndTime,
  onChangeLoopMeasures,
  waitModeEnabled,
  onToggleWaitMode,
  metronomeEnabled,
  onToggleMetronome,
  volume,
  onChangeVolume,
}: PracticeControlsProps) {
  const t = TRANSLATIONS[language].controls;
  const timelineRef = useRef<HTMLInputElement>(null);
  const speedRef = useRef<HTMLInputElement>(null);
  const volumeRef = useRef<HTMLInputElement>(null);

  const safeDuration = Math.max(0.1, duration);
  const speedPct = Math.round(speed * 100);
  const volumePct = Math.round(volume * 100);
  const effectiveBpm = Math.round(baseTempoBpm * speed);

  useEffect(() => {
    syncSliderVars(timelineRef.current, currentTime, 0, safeDuration);
  }, [currentTime, safeDuration]);

  useEffect(() => {
    syncSliderVars(speedRef.current, speedPct, 25, 150);
  }, [speedPct]);

  useEffect(() => {
    syncSliderVars(volumeRef.current, volumePct, 0, 100);
  }, [volumePct]);

  const loopLeftPct = Math.max(0, Math.min(100, (loopStartTime / safeDuration) * 100));
  const loopWidthPct = Math.max(
    0,
    Math.min(100 - loopLeftPct, ((loopEndTime - loopStartTime) / safeDuration) * 100),
  );

  return (
    <section className="controls-deck" aria-label={t.sectionAria}>
      {/* Timeline Scrubber */}
      <div className="timeline-row">
        <div className="time-readout" aria-live="off">
          <strong>{formatTimeSeconds(currentTime)}</strong> / {formatTimeSeconds(duration)}
        </div>
        <div className="timeline-track-wrap">
          {loopEnabled && loopWidthPct > 0 && (
            <div
              className="loop-highlight-band"
              style={{
                left: `${loopLeftPct}%`,
                width: `${loopWidthPct}%`,
              }}
              aria-hidden="true"
            />
          )}
          <label className="sr-only" htmlFor="timeline-slider">
            {t.timelineAria}
          </label>
          <input
            ref={timelineRef}
            id="timeline-slider"
            type="range"
            className="studio-slider"
            min={0}
            max={safeDuration}
            step={0.05}
            value={Math.min(currentTime, safeDuration)}
            aria-valuetext={t.timelineValueText(
              formatTimeSeconds(currentTime),
              formatTimeSeconds(duration),
            )}
            onChange={(e) => {
              const v = Number.parseFloat(e.target.value);
              syncSliderVars(e.currentTarget, v, 0, safeDuration);
              onSeek(v);
            }}
          />
        </div>
        <div className="measure-badge">
          {t.measureLabel} <strong>{currentMeasure}</strong>/{totalMeasures}
        </div>
      </div>

      {/* Main Controls Row */}
      <div className="controls-row">
        {/* Transport + Hands */}
        <div className="controls-group">
          <button
            type="button"
            className="btn btn-primary play-btn"
            onClick={onTogglePlay}
            title={isPlaying ? t.pauseTitle : t.playTitle}
          >
            {isPlaying ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
            {isPlaying ? t.pause : t.play}
          </button>

          <button
            type="button"
            className="btn btn-icon"
            onClick={onRestart}
            aria-label={t.restartAria}
            title={t.restartTitle}
          >
            <RotateCcw size={15} aria-hidden="true" />
          </button>

          <div className="control-divider" aria-hidden="true" />

          <button
            type="button"
            className={`btn ${leftHandEnabled ? 'btn-active-lh' : 'btn-muted'}`}
            aria-pressed={leftHandEnabled}
            onClick={onToggleLeftHand}
            title={t.leftHandTitle}
          >
            <span className="dot-indicator lh" aria-hidden="true" />
            <Hand size={13} aria-hidden="true" />
            {t.leftHandShort}
          </button>

          <button
            type="button"
            className={`btn ${rightHandEnabled ? 'btn-active-rh' : 'btn-muted'}`}
            aria-pressed={rightHandEnabled}
            onClick={onToggleRightHand}
            title={t.rightHandTitle}
          >
            <span className="dot-indicator rh" aria-hidden="true" />
            <Hand size={13} aria-hidden="true" />
            {t.rightHandShort}
          </button>

          <div className="control-divider" aria-hidden="true" />

          <button
            type="button"
            className={`btn ${waitModeEnabled ? 'btn-active-wait' : ''}`}
            aria-pressed={waitModeEnabled}
            onClick={onToggleWaitMode}
            title={t.waitModeTitle}
          >
            <Timer size={14} aria-hidden="true" />
            {t.waitMode}
          </button>

          <button
            type="button"
            className={`btn ${loopEnabled ? 'btn-active-loop' : ''}`}
            aria-pressed={loopEnabled}
            onClick={onToggleLoop}
            title={t.loopABTitle}
          >
            <Repeat size={14} aria-hidden="true" />
            {t.loopAB}
          </button>

          <div className="loop-inputs" aria-label={t.loopRangeAria}>
            <label className="sr-only" htmlFor="loop-start">
              {t.loopStartAria}
            </label>
            <input
              id="loop-start"
              type="number"
              className="loop-num-input"
              min={1}
              max={totalMeasures}
              value={loopStartMeasure}
              onChange={(e) => {
                const start = Math.max(1, Math.min(totalMeasures, Number.parseInt(e.target.value, 10) || 1));
                onChangeLoopMeasures(start, Math.max(start, loopEndMeasure));
              }}
            />
            <span>–</span>
            <label className="sr-only" htmlFor="loop-end">
              {t.loopEndAria}
            </label>
            <input
              id="loop-end"
              type="number"
              className="loop-num-input"
              min={1}
              max={totalMeasures}
              value={loopEndMeasure}
              onChange={(e) => {
                const end = Math.max(1, Math.min(totalMeasures, Number.parseInt(e.target.value, 10) || totalMeasures));
                onChangeLoopMeasures(Math.min(loopStartMeasure, end), end);
              }}
            />
          </div>
        </div>

        {/* Speed + Metronome + Volume */}
        <div className="controls-group">
          <div className="inline-slider-group">
            <label htmlFor="speed-slider">{t.speedLabel}</label>
            <input
              ref={speedRef}
              id="speed-slider"
              type="range"
              className="studio-slider compact-slider"
              min={25}
              max={150}
              step={5}
              value={speedPct}
              aria-valuetext={t.speedValueText(speedPct, effectiveBpm)}
              onChange={(e) => {
                const v = Number.parseInt(e.target.value, 10);
                syncSliderVars(e.currentTarget, v, 25, 150);
                onChangeSpeed(v / 100);
              }}
            />
            <output htmlFor="speed-slider">{speedPct}%</output>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>
              {effectiveBpm} {t.bpmUnit}
            </span>
          </div>

          <div className="segmented" role="group" aria-label={t.speedPresetsAria}>
            {[50, 75, 100].map((pct) => (
              <button
                key={pct}
                type="button"
                aria-pressed={speedPct === pct}
                onClick={() => onChangeSpeed(pct / 100)}
              >
                {pct}%
              </button>
            ))}
          </div>

          <button
            type="button"
            className={`btn btn-icon ${metronomeEnabled ? 'btn-active-metro' : ''}`}
            aria-pressed={metronomeEnabled}
            aria-label={t.metronomeAria}
            title={t.metronomeTitle}
            onClick={onToggleMetronome}
          >
            <Bell size={14} aria-hidden="true" />
          </button>

          <div className="inline-slider-group">
            <button
              type="button"
              className="btn btn-icon"
              aria-label={volume === 0 ? t.unmuteAria : t.muteAria}
              onClick={() => onChangeVolume(volume === 0 ? 0.8 : 0)}
            >
              {volume === 0 ? <VolumeX size={15} aria-hidden="true" /> : <Volume2 size={15} aria-hidden="true" />}
            </button>
            <label className="sr-only" htmlFor="volume-slider">
              {t.volumeAria}
            </label>
            <input
              ref={volumeRef}
              id="volume-slider"
              type="range"
              className="studio-slider compact-slider"
              min={0}
              max={100}
              step={1}
              value={volumePct}
              aria-valuetext={t.volumeValueText(volumePct)}
              onChange={(e) => {
                const v = Number.parseInt(e.target.value, 10);
                syncSliderVars(e.currentTarget, v, 0, 100);
                onChangeVolume(v / 100);
              }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
