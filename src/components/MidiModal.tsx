import { useEffect, useRef } from 'react';
import { RefreshCw, Usb, X } from 'lucide-react';
import { formatNoteName } from '../music/noteNames';
import type { MidiDeviceInfo, NoteNamingMode } from '../types/music';

interface MidiModalProps {
  open: boolean;
  onClose: () => void;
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
            Conexión USB-MIDI (Kawai KDP 120)
          </h1>
          <form method="dialog">
            <button type="submit" className="btn btn-icon" aria-label="Cerrar ventana">
              <X size={16} aria-hidden="true" />
            </button>
          </form>
        </div>

        <div className="dialog-body">
          {!supported ? (
            <div className="error-callout">
              Tu navegador no incluye Web MIDI API. Para conectar tu Kawai KDP 120 por cable USB o
              Bluetooth MIDI, abre PiaKnow en <strong>Google Chrome</strong>,{' '}
              <strong>Microsoft Edge</strong> o <strong>Brave</strong>.
            </div>
          ) : (
            <>
              <div className="info-callout">
                Conecta tu <strong>Kawai KDP 120</strong> mediante un cable USB-B → USB (o Bluetooth
                MIDI emparejado con tu Mac) y pulsa <strong>Detectar dispositivos</strong>. Al activar{' '}
                <em>Modo Espera</em>, la app avanzará conforme pulses las teclas correctas en tu
                piano.
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  Entradas MIDI detectadas ({devices.length})
                </span>
                <button type="button" className="btn" onClick={onRequestConnect} autoFocus>
                  <RefreshCw size={13} aria-hidden="true" />
                  Detectar dispositivos
                </button>
              </div>

              {error && <div className="error-callout">{error}</div>}

              {devices.length === 0 ? (
                <div className="midi-monitor">
                  <span>Ningún teclado conectado todavía.</span>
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
                            {d.name}{' '}
                            {d.isKawai && (
                              <span
                                style={{
                                  fontSize: '0.68rem',
                                  background: 'rgba(52, 211, 153, 0.18)',
                                  color: '#6ee7b7',
                                  padding: '1px 6px',
                                  borderRadius: '999px',
                                  marginLeft: '0.35rem',
                                }}
                              >
                                Kawai
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                            {d.manufacturer} · {d.state === 'connected' ? 'Conectado' : 'Desconectado'}
                          </div>
                        </div>
                        <button
                          type="button"
                          className={`btn ${isActive ? 'btn-active-midi' : ''}`}
                          onClick={() => onSelectDevice(isActive ? null : d.id)}
                        >
                          {isActive ? 'Desconectar' : 'Usar'}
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
                  Sonido web al tocar MIDI{' '}
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.74rem' }}>
                    (desactivado por defecto para evitar eco con los altavoces del Kawai)
                  </span>
                </span>
              </label>

              <div className="midi-monitor" aria-live="polite">
                <span>Última nota recibida:</span>
                {lastMidiNote ? (
                  <strong style={{ color: 'var(--hit-color)' }}>
                    {formatNoteName(lastMidiNote.midi, displayMode, { includeOctave: true })} · MIDI{' '}
                    {lastMidiNote.midi} · vel {lastMidiNote.velocity}
                  </strong>
                ) : (
                  <span style={{ color: 'var(--text-muted)' }}>Esperando pulsación…</span>
                )}
              </div>
            </>
          )}
        </div>

        <div className="dialog-footer">
          <form method="dialog">
            <button type="submit" className="btn">
              Listo
            </button>
          </form>
        </div>
      </div>
    </dialog>
  );
}
