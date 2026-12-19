import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, FileMusic, RefreshCw, Trash2, Upload, X } from 'lucide-react';
import { checkOmrHealth, downloadCleanedMxl, type OmrHealthStatus } from '../music/pdfOmrClient';
import { BUILT_IN_SCORES } from '../samples/builtInScores';
import type { ParsedScore } from '../types/music';

interface ImportFileOptions {
  sheets?: string;
}

interface ImportModalProps {
  open: boolean;
  onClose: () => void;
  activeScoreId: string;
  savedScores: ParsedScore[];
  onSelectSaved: (id: string) => void;
  onDeleteSaved: (id: string) => void;
  onSelectBuiltIn: (id: string) => void;
  onImportFile: (file: File, options?: ImportFileOptions) => Promise<void>;
}

/**
 * Installs the light-dismiss fallback when `<dialog closedby>` is unsupported
 * (e.g. older Safari versions), per Modern Web Guidance.
 */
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

export function ImportModal({
  open,
  onClose,
  activeScoreId,
  savedScores,
  onSelectSaved,
  onDeleteSaved,
  onSelectBuiltIn,
  onImportFile,
}: ImportModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importingPdf, setImportingPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [omrStatus, setOmrStatus] = useState<OmrHealthStatus | null>(null);
  const [checkingOmr, setCheckingOmr] = useState(false);
  const [pdfSheets, setPdfSheets] = useState('');

  const refreshOmrStatus = useCallback(async () => {
    setCheckingOmr(true);
    const status = await checkOmrHealth();
    setOmrStatus(status);
    setCheckingOmr(false);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const cleanupFallback = attachClosedByFallback(dialog);
    const handleClose = () => {
      dialog.returnValue = '';
      setError(null);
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
      void refreshOmrStatus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, refreshOmrStatus]);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    const isPdf = file.name.toLowerCase().endsWith('.pdf');
    setError(null);
    setImporting(true);
    setImportingPdf(isPdf);
    try {
      await onImportFile(file, isPdf && pdfSheets.trim() ? { sheets: pdfSheets.trim() } : undefined);
      dialogRef.current?.close();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo cargar el archivo seleccionado.',
      );
    } finally {
      setImporting(false);
      setImportingPdf(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="app-dialog"
      aria-labelledby="import-dialog-title"
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="dialog-inner">
        <div className="dialog-header">
          <h1 id="import-dialog-title" className="dialog-title">
            <FileMusic size={18} color="#38bdf8" aria-hidden="true" />
            Importar partitura o elegir pieza
          </h1>
          <form method="dialog">
            <button type="submit" className="btn btn-icon" aria-label="Cerrar ventana">
              <X size={16} aria-hidden="true" />
            </button>
          </form>
        </div>

        <div className="dialog-body">
          <div
            className={`dropzone ${dragActive ? 'drag-active' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              void handleFile(e.dataTransfer.files[0]);
            }}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            aria-label="Seleccionar archivo MusicXML o MIDI"
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
          >
            <Upload size={26} color="#38bdf8" aria-hidden="true" />
            <p className="dropzone-title">
              {importingPdf
                ? 'Analizando PDF con Audiveris en tu Mac… puede tardar 15–60 s'
                : importing
                  ? 'Procesando partitura en el navegador…'
                  : 'Arrastra aquí tu archivo o haz clic para seleccionarlo'}
            </p>
            <p className="dropzone-sub">
              Formatos compatibles: <strong>.pdf</strong> (vía Audiveris local),{' '}
              <strong>.musicxml</strong>, <strong>.xml</strong>, <strong>.mxl</strong> y{' '}
              <strong>.mid / .midi</strong>
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.xml,.musicxml,.mxl,.mid,.midi,application/pdf,application/xml,text/xml,application/zip,application/octet-stream,audio/midi"
              style={{ display: 'none' }}
              disabled={importing}
              onChange={(e) => {
                void handleFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>

          {error && <div className="error-callout">{error}</div>}

          <div
            className="info-callout"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.55rem',
              borderColor:
                omrStatus?.online && omrStatus?.available
                  ? 'rgba(52, 211, 153, 0.45)'
                  : undefined,
              background:
                omrStatus?.online && omrStatus?.available
                  ? 'rgba(52, 211, 153, 0.1)'
                  : undefined,
              color:
                omrStatus?.online && omrStatus?.available ? '#a7f3d0' : undefined,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span
                  className={`dot-indicator ${omrStatus?.online && omrStatus?.available ? 'connected' : ''}`}
                  aria-hidden="true"
                />
                <span>
                  {checkingOmr
                    ? 'Comprobando motor PDF local (127.0.0.1:3001)…'
                    : omrStatus?.online && omrStatus?.available
                      ? 'Motor PDF local (Audiveris) listo en tu Mac.'
                      : omrStatus?.online && !omrStatus?.available
                        ? 'Servidor OMR activo, pero Audiveris no está instalado en /Applications.'
                        : 'Motor PDF local apagado — ejecuta npm run omr-server en tu Mac para convertir PDFs.'}
                </span>
              </div>
              <button
                type="button"
                className="btn"
                style={{ height: '26px', fontSize: '0.7rem', flexShrink: 0 }}
                onClick={() => void refreshOmrStatus()}
                disabled={checkingOmr}
                title="Volver a comprobar el servidor PDF local"
              >
                <RefreshCw size={12} aria-hidden="true" />
                Reintentar
              </button>
            </div>

            {omrStatus?.online && omrStatus?.available && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.55rem',
                  flexWrap: 'wrap',
                  paddingTop: '0.35rem',
                  borderTop: '1px solid rgba(52, 211, 153, 0.25)',
                  color: 'var(--text-primary)',
                }}
              >
                <label htmlFor="pdf-sheets-input" style={{ fontSize: '0.75rem', fontWeight: 600 }}>
                  Páginas PDF (opcional, ej. <code>1-7</code>):
                </label>
                <input
                  id="pdf-sheets-input"
                  type="text"
                  value={pdfSheets}
                  onChange={(e) => setPdfSheets(e.target.value)}
                  placeholder="Automático"
                  disabled={importing}
                  style={{
                    width: '108px',
                    height: '26px',
                    padding: '0 0.45rem',
                    borderRadius: '5px',
                    border: '1px solid var(--border-strong)',
                    background: 'var(--bg-app)',
                    color: 'var(--text-primary)',
                    fontSize: '0.75rem',
                    fontFamily: 'var(--font-mono)',
                  }}
                />
                <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                  Si lo dejas vacío, PiaKnow omite automáticamente portadas sin pentagramas.
                </span>
              </div>
            )}
          </div>

          {savedScores.length > 0 && (
            <div>
              <div
                style={{
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  color: 'var(--hit-color)',
                  marginBottom: '0.5rem',
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                }}
              >
                Mi biblioteca (guardadas en este dispositivo · {savedScores.length})
              </div>
              <div className="library-grid">
                {savedScores.map((item) => {
                  const fmt =
                    item.sourceFormat === 'pdf'
                      ? 'PDF'
                      : item.sourceFormat === 'midi'
                        ? 'MIDI'
                        : 'MusicXML';
                  return (
                    <div
                      key={item.id}
                      className={`library-card saved-card ${item.id === activeScoreId ? 'active' : ''}`}
                    >
                      <button
                        type="button"
                        className="library-card-main"
                        onClick={() => {
                          onSelectSaved(item.id);
                          dialogRef.current?.close();
                        }}
                      >
                        <span className="library-card-title">{item.title}</span>
                        <span className="library-card-sub">{item.composer}</span>
                        <span className="library-card-sub" style={{ color: 'var(--hit-color)' }}>
                          {fmt} · {item.measures.length} compases
                        </span>
                      </button>
                      <div className="library-card-actions">
                        <button
                          type="button"
                          className="btn btn-icon"
                          style={{ width: '28px', height: '28px' }}
                          aria-label={`Descargar ${item.title} en .mxl`}
                          title="Descargar .mxl para pasarlo a tu tablet"
                          onClick={() => void downloadCleanedMxl(item)}
                        >
                          <Download size={13} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="btn btn-icon btn-danger-ghost"
                          style={{ width: '28px', height: '28px' }}
                          aria-label={`Eliminar ${item.title}`}
                          title="Eliminar de este dispositivo"
                          onClick={() => onDeleteSaved(item.id)}
                        >
                          <Trash2 size={13} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div
            style={{
              fontSize: '0.73rem',
              color: 'var(--text-secondary)',
              lineHeight: 1.4,
            }}
          >
            Las partituras que importes se guardan de forma privada en este navegador (no se suben a
            GitHub). Para llevar una canción a tu tablet junto al piano, pulsa{' '}
            <strong>Descargar .mxl</strong> e impórtala una vez en la tablet.
          </div>

          <div>
            <div
              style={{
                fontSize: '0.78rem',
                fontWeight: 700,
                color: 'var(--text-secondary)',
                marginBottom: '0.5rem',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
              }}
            >
              Biblioteca integrada
            </div>
            <div className="library-grid">
              {BUILT_IN_SCORES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`library-card ${item.id === activeScoreId ? 'active' : ''}`}
                  onClick={() => {
                    onSelectBuiltIn(item.id);
                    dialogRef.current?.close();
                  }}
                >
                  <span className="library-card-title">{item.title}</span>
                  <span className="library-card-sub">{item.composer}</span>
                  <span className="library-card-sub" style={{ color: 'var(--rh-color)' }}>
                    {item.subtitle} · {item.difficulty}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="dialog-footer">
          <form method="dialog">
            <button type="submit" className="btn" autoFocus>
              Cerrar
            </button>
          </form>
        </div>
      </div>
    </dialog>
  );
}
