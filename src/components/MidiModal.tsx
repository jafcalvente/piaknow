import { useEffect, useRef } from 'react';
import { RefreshCw, Usb, X } from 'lucide-react';
import { TRANSLATIONS, type Language } from '../i18n/translations';
import { formatNoteName } from '../music/noteNames';
import type { MidiDeviceInfo, NoteNamingMode } from '../types/music';

interface MidiModalProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  supported: boolean;
  devices: MidiDeviceInfo[];
  activeDeviceId: string | null;
  error: string | null;
  onRequestConnect: () => void;
  onSelectDevice: (id: string | null) => void;
  playWebAudioOnMidi: boolean;
  onTogglePlayWebAudioOnMidi: (enabled: boolean) => void;
  lastMidiNote: { midi: number; velocity: number } | null;
  noteNamingMode: NoteNamingMode;
}

function attachClosedByFallback(dialog: HTMLDialogElement): () => void {
  if ('closedBy' in HTMLDialogElement.prototype) {
    return () => {};
  }
  const outside = (e: PointerEvent) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let pressedOutside = false;
  const onDown = (e: PointerEvent) => {
    pressedOutside = outside(e);
  };
  const onUp = (e: PointerEvent) => {
    if (pressedOutside && outside(e)) {
      dialog.close();
    }
  };
  dialog.addEventListener('pointerdown', onDown);
  dialog.addEventListener('pointerup', onUp);
  return () => {
    dialog.removeEventListener('pointerdown', onDown);
    dialog.removeEventListener('pointerup', onUp);
  };
}

export function MidiModal({
  open,
  onClose,
  language,
  supported,
  devices,
  activeDeviceId,
  error,
  onRequestConnect,
  onSelectDevice,
  playWebAudioOnMidi,
  onTogglePlayWebAudioOnMidi,
  lastMidiNote,
  noteNamingMode,
}: MidiModalProps) {
  const t = TRANSLATIONS[language].midiModal;
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const cleanupFallback = attachClosedByFallback(dialog);
    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', handleClose);
    return () => {
      dialog.removeEventListener('close', handleClose);
      cleanupFallback();
    };
  }, [onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const displayMode = noteNamingMode === 'none' ? 'solfege' : noteNamingMode;

  return (
    <dialog
      ref={dialogRef}
      className="app-dialog"
      aria-labelledby="midi-dialog-title"
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="dialog-inner">
        <div className="dialog-header">
          <h1 id="midi-dialog-title" className="dialog-title">
            <Usb size={18} color="#34d399" aria-hidden="true" />
            {t.title}
          </h1>
          <form method="dialog">
            <button type="submit" className="btn btn-icon" aria-label={t.closeAria}>
              <X size={16} aria-hidden="true" />
            </button>
          </form>
        </div>

        <div className="dialog-body">
          {!supported ? (
            <div className="error-callout">
              {t.unsupportedLead} <strong>Google Chrome</strong>,{' '}
              <strong>Microsoft Edge</strong> {t.unsupportedBody} <strong>Brave</strong>.
            </div>
          ) : (
            <>
              <div className="info-callout">
                {t.instructionsLead} <strong>{t.instructionsBold}</strong> {t.instructionsMid}{' '}
                <strong>{t.instructionsBtn}</strong>
                {t.instructionsEnd} <em>{t.instructionsWait}</em>
                {t.instructionsTail}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  {t.detectedHeading(devices.length)}
                </span>
                <button type="button" className="btn" onClick={onRequestConnect} autoFocus>
                  <RefreshCw size={13} aria-hidden="true" />
                  {t.detectBtn}
                </button>
              </div>

              {error && <div className="error-callout">{error}</div>}

              {devices.length === 0 ? (
                <div className="midi-monitor">
                  <span>{t.emptyDevices}</span>
                </div>
              ) : (
                <div className="midi-device-list">
                  {devices.map((d) => {
                    const isActive = d.id === activeDeviceId;
                    return (
                      <div
                        key={d.id}
                        className={`midi-device-item ${isActive ? 'active' : ''}`}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>
                            {d.name}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                            {d.manufacturer || t.unknownManufacturer} ·{' '}
                            {d.state === 'connected' ? t.connectedState : t.disconnectedState}
                          </div>
                        </div>
                        <button
                          type="button"
                          className={`btn ${isActive ? 'btn-active-midi' : ''}`}
                          onClick={() => onSelectDevice(isActive ? null : d.id)}
                        >
                          {isActive ? t.disconnectBtn : t.useBtn}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              <label className="checkbox-row" htmlFor="midi-web-audio">
                <input
                  id="midi-web-audio"
                  type="checkbox"
                  checked={playWebAudioOnMidi}
                  onChange={(e) => onTogglePlayWebAudioOnMidi(e.target.checked)}
                />
                <span>
                  {t.webAudioLabel}{' '}
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.74rem' }}>
                    {t.webAudioHint}
                  </span>
                </span>
              </label>

              <div className="midi-monitor" aria-live="polite">
                <span>{t.lastNoteLabel}</span>
                {lastMidiNote ? (
                  <strong style={{ color: 'var(--hit-color)' }}>
                    {formatNoteName(lastMidiNote.midi, displayMode, { includeOctave: true })} · MIDI{' '}
                    {lastMidiNote.midi} · vel {lastMidiNote.velocity}
                  </strong>
                ) : (
                  <span style={{ color: 'var(--text-muted)' }}>{t.waitingInput}</span>
                )}
              </div>
            </>
          )}
        </div>

        <div className="dialog-footer">
          <form method="dialog">
            <button type="submit" className="btn">
              {t.doneBtn}
            </button>
          </form>
        </div>
      </div>
    </dialog>
  );
}
