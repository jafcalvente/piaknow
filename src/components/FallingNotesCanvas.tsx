import { useEffect, useRef } from 'react';
import { TRANSLATIONS, type Language } from '../i18n/translations';
import { formatNoteName } from '../music/noteNames';
import type { PianoLayout } from '../music/pianoLayout';
import type {
  MeasureInfo,
  NoteNamingMode,
  PianoNote,
  WaitModeState,
} from '../types/music';

interface FallingNotesCanvasProps {
  notes: PianoNote[];
  measures: MeasureInfo[];
  layout: PianoLayout;
  language: Language;
  /** Mutable ref holding the real-time playback clock (seconds) for jitter-free 60fps */
  currentTimeRef: React.MutableRefObject<number>;
  rightHandEnabled: boolean;
  leftHandEnabled: boolean;
  noteNamingMode: NoteNamingMode;
  preferFlats: boolean;
  loopEnabled: boolean;
  loopStartTime: number;
  loopEndTime: number;
  waitStateRef: React.MutableRefObject<WaitModeState>;
  /** How many seconds of upcoming music are visible vertically above the strike line */
  lookAheadSeconds?: number;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function FallingNotesCanvas({
  notes,
  measures,
  layout,
  language,
  currentTimeRef,
  rightHandEnabled,
  leftHandEnabled,
  noteNamingMode,
  preferFlats,
  loopEnabled,
  loopStartTime,
  loopEndTime,
  waitStateRef,
  lookAheadSeconds = 3.2,
}: FallingNotesCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const propsRef = useRef({
    notes,
    measures,
    layout,
    language,
    rightHandEnabled,
    leftHandEnabled,
    noteNamingMode,
    preferFlats,
    loopEnabled,
    loopStartTime,
    loopEndTime,
    lookAheadSeconds,
  });

  propsRef.current = {
    notes,
    measures,
    layout,
    language,
    rightHandEnabled,
    leftHandEnabled,
    noteNamingMode,
    preferFlats,
    loopEnabled,
    loopStartTime,
    loopEndTime,
    lookAheadSeconds,
  };

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));

    const resize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    let rafId = 0;

    const renderFrame = (nowMs: number) => {
      const {
        notes: curNotes,
        measures: curMeasures,
        layout: curLayout,
        language: curLang,
        rightHandEnabled: rhOn,
        leftHandEnabled: lhOn,
        noteNamingMode: namingMode,
        preferFlats: flats,
        loopEnabled: loopOn,
        loopStartTime: loopStart,
        loopEndTime: loopEnd,
        lookAheadSeconds: lookAhead,
      } = propsRef.current;
      const stageText = TRANSLATIONS[curLang].stage;

      const t = currentTimeRef.current;
      const waitState = waitStateRef.current;
      const strikeY = height - 4;
      const pxPerSec = strikeY / lookAhead;

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Background gradient
      const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
      bgGrad.addColorStop(0, '#070a12');
      bgGrad.addColorStop(0.75, '#0c1120');
      bgGrad.addColorStop(1, '#131a2e');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // 2. Subtle vertical lanes aligned with white keys + darker black-key lanes
      for (const wk of curLayout.whiteKeys) {
        const kx = wk.x * width;
        const kw = wk.width * width;
        const isC = wk.midi % 12 === 0;
        const isF = wk.midi % 12 === 5;
        if (isC || isF) {
          ctx.strokeStyle = isC ? 'rgba(148, 163, 184, 0.14)' : 'rgba(148, 163, 184, 0.06)';
          ctx.lineWidth = isC ? 1 : 0.75;
          ctx.beginPath();
          ctx.moveTo(kx, 0);
          ctx.lineTo(kx, height);
          ctx.stroke();
        }
        // Highlight middle C lane faintly
        if (wk.midi === 60) {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.045)';
          ctx.fillRect(kx, 0, kw, height);
        }
      }

      for (const bk of curLayout.blackKeys) {
        ctx.fillStyle = 'rgba(2, 4, 10, 0.36)';
        ctx.fillRect(bk.x * width, 0, bk.width * width, height);
      }

      // 3. Horizontal measure lines + A–B loop shading
      const minVisTime = t - 0.15;
      const maxVisTime = t + lookAhead + 0.1;

      if (loopOn && loopEnd > loopStart) {
        const yLoopStart = strikeY - (loopStart - t) * pxPerSec;
        const yLoopEnd = strikeY - (loopEnd - t) * pxPerSec;
        const top = Math.max(0, yLoopEnd);
        const bot = Math.min(strikeY, yLoopStart);
        if (bot > top) {
          ctx.fillStyle = 'rgba(52, 211, 153, 0.045)';
          ctx.fillRect(0, top, width, bot - top);
        }
        for (const [lt, label] of [
          [loopStart, 'A'],
          [loopEnd, 'B'],
        ] as const) {
          if (lt >= minVisTime && lt <= maxVisTime) {
            const ly = strikeY - (lt - t) * pxPerSec;
            ctx.strokeStyle = 'rgba(52, 211, 153, 0.72)';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.moveTo(0, ly);
            ctx.lineTo(width, ly);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = '#34d399';
            ctx.font = 'bold 11px system-ui, sans-serif';
            ctx.fillText(stageText.loopLabel(label), 10, ly - 5);
          }
        }
      }

      ctx.font = '600 10px ui-monospace, monospace';
      for (const m of curMeasures) {
        if (m.startTime < minVisTime) continue;
        if (m.startTime > maxVisTime) break;
        const y = strikeY - (m.startTime - t) * pxPerSec;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();

        ctx.fillStyle = 'rgba(148, 163, 184, 0.62)';
        ctx.fillText(`${stageText.measurePrefix}${m.number}`, 8, y - 4);
      }

      // 4. Falling Note Bars
      const pulse = 0.5 + 0.5 * Math.sin(nowMs / 130);
      const waitSet = waitState.active ? new Set(waitState.requiredPitches) : null;
      const satisfiedSet = waitState.active ? new Set(waitState.satisfiedPitches) : null;

      for (const note of curNotes) {
        const noteEnd = note.startTime + note.duration;
        if (noteEnd < minVisTime) continue;
        if (note.startTime > maxVisTime) break;

        const keyEntry = curLayout.byMidi.get(note.midi);
        if (!keyEntry) continue;

        const handEnabled = note.hand === 'right' ? rhOn : lhOn;
        const isBlack = keyEntry.isBlack;
        const isActive = t >= note.startTime && t < noteEnd;
        const isWaitTarget =
          waitSet !== null &&
          waitSet.has(note.midi) &&
          Math.abs(note.startTime - (waitState.targetTime ?? -999)) <= 0.05 &&
          !satisfiedSet?.has(note.midi);

        const rawPad = isBlack ? 1 : Math.min(2, keyEntry.width * width * 0.09);
        const barX = keyEntry.x * width + rawPad;
        const barW = Math.max(3, keyEntry.width * width - rawPad * 2);

        const barBottom = strikeY - (note.startTime - t) * pxPerSec;
        const barTop = strikeY - (noteEnd - t) * pxPerSec;
        const barH = Math.max(8, barBottom - barTop);

        const clampedTop = Math.max(-20, barTop);
        const clampedBottom = Math.min(strikeY + 2, barBottom);
        const drawH = Math.max(0, clampedBottom - clampedTop);
        if (drawH <= 0) continue;

        const radius = Math.min(6, barW / 2, barH / 2);

        ctx.save();
        if (!handEnabled) {
          ctx.globalAlpha = 0.22;
        }

        if (isWaitTarget) {
          const grad = ctx.createLinearGradient(barX, clampedTop, barX, clampedBottom);
          grad.addColorStop(0, '#fde68a');
          grad.addColorStop(1, '#f59e0b');
          ctx.fillStyle = grad;
          ctx.shadowColor = 'rgba(251, 191, 36, 0.8)';
          ctx.shadowBlur = 10 + pulse * 12;
        } else if (note.hand === 'right') {
          const grad = ctx.createLinearGradient(barX, clampedTop, barX, clampedBottom);
          if (isBlack) {
            grad.addColorStop(0, isActive ? '#bae6fd' : '#0ea5e9');
            grad.addColorStop(1, isActive ? '#38bdf8' : '#0369a1');
          } else {
            grad.addColorStop(0, isActive ? '#e0f2fe' : '#7dd3fc');
            grad.addColorStop(1, isActive ? '#38bdf8' : '#0284c7');
          }
          ctx.fillStyle = grad;
          if (isActive && handEnabled) {
            ctx.shadowColor = 'rgba(56, 189, 248, 0.72)';
            ctx.shadowBlur = 14;
          }
        } else {
          const grad = ctx.createLinearGradient(barX, clampedTop, barX, clampedBottom);
          if (isBlack) {
            grad.addColorStop(0, isActive ? '#ede9fe' : '#8b5cf6');
            grad.addColorStop(1, isActive ? '#a78bfa' : '#5b21b6');
          } else {
            grad.addColorStop(0, isActive ? '#f3e8ff' : '#c4b5fd');
            grad.addColorStop(1, isActive ? '#a78bfa' : '#7c3aed');
          }
          ctx.fillStyle = grad;
          if (isActive && handEnabled) {
            ctx.shadowColor = 'rgba(167, 139, 250, 0.72)';
            ctx.shadowBlur = 14;
          }
        }

        drawRoundedRect(ctx, barX, barTop, barW, barH, radius);
        ctx.fill();

        // Crisp subtle inner border
        ctx.shadowBlur = 0;
        ctx.strokeStyle = isWaitTarget
          ? 'rgba(255, 255, 255, 0.85)'
          : isActive
            ? 'rgba(255, 255, 255, 0.65)'
            : 'rgba(255, 255, 255, 0.2)';
        ctx.lineWidth = isActive || isWaitTarget ? 1.5 : 0.75;
        ctx.stroke();

        // Note name inside wider bars
        if (namingMode !== 'none' && barW >= 15 && barH >= 18 && barBottom > 12) {
          const text = formatNoteName(note.midi, namingMode, {
            includeOctave: false,
            preferFlats: note.preferFlat ?? flats,
          });
          ctx.fillStyle = isWaitTarget ? '#291602' : '#04121d';
          ctx.font = `700 ${barW >= 24 ? 10 : 8.5}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText(text, barX + barW / 2, Math.min(strikeY - 3, barBottom - 4), barW - 2);
        }

        ctx.restore();
      }

      // 5. Strike line glow at bottom
      const glowGrad = ctx.createLinearGradient(0, strikeY - 16, 0, strikeY + 4);
      glowGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
      glowGrad.addColorStop(1, 'rgba(56, 189, 248, 0.25)');
      ctx.fillStyle = glowGrad;
      ctx.fillRect(0, strikeY - 16, width, 20);

      ctx.strokeStyle = waitState.active ? 'rgba(251, 191, 36, 0.8)' : 'rgba(56, 189, 248, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, strikeY);
      ctx.lineTo(width, strikeY);
      ctx.stroke();

      ctx.restore();
      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [currentTimeRef, waitStateRef]);

  return (
    <div ref={containerRef} className="waterfall-wrapper">
      <canvas
        ref={canvasRef}
        className="waterfall-canvas"
        aria-label={TRANSLATIONS[language].stage.canvasAria}
      />
    </div>
  );
}
