import { useEffect, useRef, useState } from 'react';
import { OpenSheetMusicDisplay } from 'opensheetmusicdisplay';
import { ChevronDown, ChevronUp, Download, Info, ZoomIn, ZoomOut } from 'lucide-react';
import { TRANSLATIONS, type Language } from '../i18n/translations';
import { downloadCleanedMxl } from '../music/pdfOmrClient';
import type { MeasureInfo, ParsedScore } from '../types/music';

interface SheetMusicPanelProps {
  score: ParsedScore;
  displayTitle: string;
  language: Language;
  currentTimeRef: React.MutableRefObject<number>;
  isPlaying: boolean;
  onToggleCollapse: () => void;
  onRenderError: () => void;
}

interface CursorStepEntry {
  timeSec: number;
  stepIndex: number;
}

/**
 * Computes a linear mapping from OSMD cursor step index to playback time (seconds)
 * by walking the cursor iterator once after rendering.
 */
function buildCursorTimeline(
  osmd: OpenSheetMusicDisplay,
  measures: MeasureInfo[],
): CursorStepEntry[] {
  const entries: CursorStepEntry[] = [];
  const cursor = osmd.cursor;
  if (!cursor) return entries;

  cursor.reset();
  let stepIndex = 0;
  const maxSteps = 8000;

  while (!cursor.Iterator.EndReached && stepIndex < maxSteps) {
    const it = cursor.Iterator;
    const measureIdx = it.CurrentMeasureIndex;
    const m = measures[measureIdx];

    let timeSec = 0;
    if (m) {
      const mStartFrac = it.CurrentMeasure?.AbsoluteTimestamp?.RealValue ?? 0;
      const curFrac = it.currentTimeStamp?.RealValue ?? mStartFrac;
      const relQuarter = Math.max(0, (curFrac - mStartFrac) * 4);
      const secondsPerQuarter = 60 / Math.max(20, m.tempoBpm);
      timeSec = Math.min(m.endTime, m.startTime + relQuarter * secondsPerQuarter);
    }

    entries.push({ timeSec, stepIndex });
    cursor.next();
    stepIndex += 1;
  }

  cursor.reset();
  return entries;
}

export function SheetMusicPanel({
  score,
  displayTitle,
  language,
  currentTimeRef,
  isPlaying,
  onToggleCollapse,
  onRenderError,
}: SheetMusicPanelProps) {
  const t = TRANSLATIONS[language].sheet;
  const scrollRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const osmdRef = useRef<OpenSheetMusicDisplay | null>(null);
  const timelineRef = useRef<CursorStepEntry[]>([]);
  const lastStepRef = useRef<number>(-1);
  const onRenderErrorRef = useRef(onRenderError);
  onRenderErrorRef.current = onRenderError;

  const [zoom, setZoom] = useState<number>(0.78);
  const [loading, setLoading] = useState<boolean>(true);
  const [failed, setFailed] = useState<boolean>(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    if (!score.musicXml?.trim()) {
      setLoading(false);
      setFailed(true);
      onRenderErrorRef.current();
      return;
    }

    let cancelled = false;
    setLoading(true);
    setFailed(false);
    lastStepRef.current = -1;
    timelineRef.current = [];

    // Ensure clean container for StrictMode double-mount
    container.innerHTML = '';

    const osmd = new OpenSheetMusicDisplay(container, {
      backend: 'svg',
      autoResize: true,
      drawTitle: false,
      drawSubtitle: false,
      drawComposer: false,
      drawLyricist: false,
      drawPartNames: false,
      drawPartAbbreviations: false,
      drawMetronomeMarks: true,
      followCursor: false,
      cursorsOptions: [
        {
          type: 3, // thin vertical/note highlight cursor
          color: '#0ea5e9',
          alpha: 0.32,
          follow: false,
        },
      ],
    });
    osmdRef.current = osmd;

    osmd
      .load(score.musicXml)
      .then(() => {
        if (cancelled) return;
        osmd.Zoom = zoom;
        osmd.render();
        if (!container.querySelector('svg')) {
          throw new Error('No SVG output generated.');
        }
        osmd.cursor.show();
        timelineRef.current = buildCursorTimeline(osmd, score.measures);
        lastStepRef.current = 0;
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setFailed(true);
        setLoading(false);
        onRenderErrorRef.current();
      });

    return () => {
      cancelled = true;
      try {
        osmd.clear();
      } catch {
        // Ignore cleanup errors
      }
      if (osmdRef.current === osmd) {
        osmdRef.current = null;
      }
      container.innerHTML = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [score.id, score.musicXml]);

  // Re-render smoothly on zoom change
  useEffect(() => {
    const osmd = osmdRef.current;
    if (!osmd || loading || failed) return;
    try {
      osmd.Zoom = zoom;
      osmd.render();
      osmd.cursor.show();
      timelineRef.current = buildCursorTimeline(osmd, score.measures);
      lastStepRef.current = -1;
    } catch {
      // Ignore transient zoom render errors
    }
  }, [zoom, loading, failed, score.measures]);

  // Synchronize OSMD cursor to real-time playback clock
  useEffect(() => {
    let rafId = 0;

    const syncCursor = () => {
      const osmd = osmdRef.current;
      const entries = timelineRef.current;
      if (osmd && entries.length > 0 && osmd.cursor) {
        const tSec = currentTimeRef.current;
        // Binary search for latest entry with timeSec <= tSec + 0.02
        let lo = 0;
        let hi = entries.length - 1;
        let targetIdx = 0;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          if (entries[mid].timeSec <= tSec + 0.02) {
            targetIdx = mid;
            lo = mid + 1;
          } else {
            hi = mid - 1;
          }
        }

        if (targetIdx !== lastStepRef.current) {
          const prev = lastStepRef.current;
          const cursor = osmd.cursor;
          if (prev >= 0 && targetIdx > prev && targetIdx - prev <= 12) {
            for (let s = prev; s < targetIdx; s += 1) {
              if (cursor.Iterator.EndReached) break;
              cursor.next();
            }
          } else {
            cursor.reset();
            for (let s = 0; s < targetIdx; s += 1) {
              if (cursor.Iterator.EndReached) break;
              cursor.next();
            }
          }
          lastStepRef.current = targetIdx;

          // Smooth vertical auto-scroll inside the paper panel
          const scrollEl = scrollRef.current;
          const cursorEl = cursor.cursorElement;
          if (scrollEl && cursorEl) {
            const scrollRect = scrollEl.getBoundingClientRect();
            const cursorRect = cursorEl.getBoundingClientRect();
            const offsetInScroll = cursorRect.top - scrollRect.top + scrollEl.scrollTop;
            const desiredTop = offsetInScroll - scrollEl.clientHeight * 0.35;
            if (
              Math.abs(desiredTop - scrollEl.scrollTop) > scrollEl.clientHeight * 0.25 ||
              isPlaying
            ) {
              scrollEl.scrollTo({
                top: Math.max(0, desiredTop),
                behavior: Math.abs(desiredTop - scrollEl.scrollTop) > 260 ? 'auto' : 'smooth',
              });
            }
          }
        }
      }

      rafId = window.requestAnimationFrame(syncCursor);
    };

    rafId = window.requestAnimationFrame(syncCursor);
    return () => window.cancelAnimationFrame(rafId);
  }, [currentTimeRef, isPlaying]);

  if (failed) return null;

  return (
    <section className="sheet-panel" aria-label={t.ariaLabel}>
      <div className="sheet-toolbar">
        <div className="sheet-toolbar-left">
          <strong>{displayTitle}</strong>
          <span style={{ color: '#64748b' }}>— {score.composer}</span>
          {score.isGeneratedSheetFromMidi && (
            <span className="sheet-badge warn" title={t.generatedFromMidiTitle}>
              <Info size={11} aria-hidden="true" />
              {t.generatedFromMidiBadge}
            </span>
          )}
          {score.strippedNonPianoParts && (
            <span className="sheet-badge">{t.strippedPartsBadge}</span>
          )}
          {score.sourceFormat === 'pdf' && (
            <span className="sheet-badge">{t.pdfEngineBadge}</span>
          )}
        </div>

        <div className="sheet-toolbar-right">
          <button
            type="button"
            className="sheet-btn"
            onClick={() => void downloadCleanedMxl(score)}
            title={t.downloadMxlTitle}
          >
            <Download size={13} aria-hidden="true" />
            {t.downloadMxlBtn}
          </button>
          <button
            type="button"
            className="sheet-btn"
            aria-label={t.zoomOutAria}
            onClick={() => setZoom((z) => Math.max(0.45, Math.round((z - 0.1) * 100) / 100))}
          >
            <ZoomOut size={13} aria-hidden="true" />
          </button>
          <span style={{ fontFamily: 'var(--font-mono)', minWidth: '34px', textAlign: 'center' }}>
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            className="sheet-btn"
            aria-label={t.zoomInAria}
            onClick={() => setZoom((z) => Math.min(1.4, Math.round((z + 0.1) * 100) / 100))}
          >
            <ZoomIn size={13} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="sheet-btn"
            onClick={onToggleCollapse}
            title={t.hideTitle}
          >
            <ChevronUp size={13} aria-hidden="true" />
            {t.hideBtn}
          </button>
        </div>
      </div>

      <div ref={scrollRef} className="sheet-scroll">
        {loading && <div className="sheet-loading">{t.rendering}</div>}
        <div
          ref={containerRef}
          className="osmd-container"
          style={{ opacity: loading ? 0 : 1 }}
        />
      </div>
    </section>
  );
}

export function CollapsedSheetBanner({
  title,
  language,
  onExpand,
}: {
  title: string;
  language: Language;
  onExpand: () => void;
}) {
  const t = TRANSLATIONS[language].sheet;
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0.25rem 0.9rem',
        background: '#101420',
        borderBottom: '1px solid var(--border-subtle)',
        fontSize: '0.74rem',
        color: 'var(--text-secondary)',
      }}
    >
      <span>
        {t.hiddenBannerPrefix} · <strong style={{ color: 'var(--text-primary)' }}>{title}</strong>
      </span>
      <button type="button" className="btn" style={{ height: '24px', fontSize: '0.72rem' }} onClick={onExpand}>
        <ChevronDown size={13} aria-hidden="true" />
        {t.showBtn}
      </button>
    </div>
  );
}
