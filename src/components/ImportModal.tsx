import { useEffect, useRef, useState } from 'react';
import { FileMusic, Upload, X } from 'lucide-react';
import { BUILT_IN_SCORES } from '../samples/builtInScores';

interface ImportModalProps {
  open: boolean;
  onClose: () => void;
  activeScoreId: string;
  onSelectBuiltIn: (id: string) => void;
  onImportFile: (file: File) => Promise<void>;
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
  onSelectBuiltIn,
  onImportFile,
}: ImportModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setImporting(true);
    try {
      await onImportFile(file);
      dialogRef.current?.close();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo cargar el archivo seleccionado.',
      );
    } finally {
      setImporting(false);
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
              {importing
                ? 'Procesando partitura en el navegador…'
                : 'Arrastra aquí tu archivo o haz clic para seleccionarlo'}
            </p>
            <p className="dropzone-sub">
              Formatos compatibles: <strong>.musicxml</strong>, <strong>.xml</strong>,{' '}
              <strong>.mxl</strong> y <strong>.mid / .midi</strong> (100% local, sin subir nada)
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xml,.musicxml,.mxl,.mid,.midi"
              style={{ display: 'none' }}
              onChange={(e) => {
                void handleFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>

          {error && <div className="error-callout">{error}</div>}

          <div className="info-callout">
            <strong>¿Tienes una partitura en PDF?</strong> En esta v1 (100% frontend) puedes
            convertir tu PDF a <code>.mxl</code> / <code>.musicxml</code> gratis con{' '}
            <strong>Audiveris</strong> o <strong>MuseScore</strong> y arrastrarlo aquí. Si la
            partitura incluye voz o guitarra, PiaKnow filtra automáticamente y deja solo los
            pentagramas de piano.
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
