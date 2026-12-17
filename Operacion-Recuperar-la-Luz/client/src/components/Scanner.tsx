import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';

/** Extrae el identificador de misión de una URL https://…/m/<TOKEN> o del texto bruto. */
export function extractToken(text: string): string | null {
  const t = text.trim();
  const m = t.match(/\/m\/([A-Za-z0-9-]{10,40})\/?(?:[?#].*)?$/);
  if (m) return m[1];
  if (/^LMR[-A-Z0-9 ]{10,30}$/i.test(t)) return t;
  return null;
}

function cameraErrorMessage(err: unknown): string {
  const name = (err as { name?: string })?.name || '';
  const msg = String((err as { message?: string })?.message || err || '');
  if (!window.isSecureContext) return 'La cámara solo funciona si la aplicación se abre con HTTPS. Usa el código manual.';
  if (name === 'NotAllowedError' || /permission|denied|not allowed/i.test(msg))
    return 'Permiso de cámara denegado. Actívalo en los ajustes del navegador (icono del candado junto a la dirección) o usa el código manual.';
  if (name === 'NotFoundError' || /not found|no camera|Requested device not found/i.test(msg)) return 'No se ha encontrado ninguna cámara en este dispositivo. Usa el código manual.';
  if (name === 'NotReadableError' || /in use|could not start/i.test(msg)) return 'La cámara está siendo usada por otra aplicación. Ciérrala y vuelve a intentarlo.';
  return 'No se ha podido iniciar la cámara. Usa el código manual impreso bajo el QR.';
}

export function ScannerModal({ onClose, onCode }: { onClose: () => void; onCode: (token: string) => Promise<void> }) {
  const [camError, setCamError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [manual, setManual] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const qr = useRef<Html5Qrcode | null>(null);
  const handling = useRef(false);

  const handle = async (token: string) => {
    if (handling.current) return;
    handling.current = true;
    setBusy(true);
    setMsg(null);
    try {
      await onCode(token);
    } catch (e) {
      setMsg((e as Error).message);
      setTimeout(() => (handling.current = false), 1500);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const inst = new Html5Qrcode('qr-reader', {
      formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
      verbose: false,
      // detector nativo del navegador cuando existe (Android/Chrome): más rápido y fiable
      experimentalFeatures: { useBarCodeDetectorIfSupported: true },
    });
    qr.current = inst;
    const start = async () => {
      if (!window.isSecureContext) {
        setCamError(cameraErrorMessage(null));
        return;
      }
      try {
        await inst.start(
          { facingMode: 'environment' },
          // sin qrbox: se analiza el fotograma completo, así el QR se lee aunque ocupe toda la imagen
          { fps: 12, aspectRatio: 1 },
          (text) => {
            const tok = extractToken(text);
            if (!tok) {
              setMsg('Este QR no pertenece a la Operación Recuperar la Luz.');
              return;
            }
            handle(tok);
          },
          () => {},
        );
        if (cancelled) await inst.stop().catch(() => {});
        else setScanning(true);
      } catch (e) {
        if (!cancelled) setCamError(cameraErrorMessage(e));
      }
    };
    start();
    return () => {
      cancelled = true;
      if (inst.isScanning) inst.stop().catch(() => {}).finally(() => inst.clear());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submitManual = (e: React.FormEvent) => {
    e.preventDefault();
    const v = manual.trim();
    if (!v) return;
    handling.current = false;
    handle(extractToken(v) ?? v);
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Escanear misión">
      <div className="modal panel corners stack">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div>
            <p className="eyebrow">Escáner de misiones</p>
            <h2 style={{ margin: 0 }}>Apunta al código QR</h2>
          </div>
          <button className="btn sm ghost" onClick={onClose} aria-label="Cerrar escáner">✕</button>
        </div>
        <div className="scanner-view">
          <div id="qr-reader" />
          {scanning && (
            <div className="scan-overlay">
              <div className="scan-frame"><div className="scan-line" /></div>
            </div>
          )}
          {!scanning && !camError && <div className="scan-overlay"><div className="spinner" /></div>}
          {camError && (
            <div className="scan-overlay" style={{ pointerEvents: 'auto', padding: 16 }}>
              <div className="alert warn">{camError}</div>
            </div>
          )}
        </div>
        {busy && <div className="alert info">Verificando código…</div>}
        {msg && <div className="alert error">{msg}</div>}
        <form onSubmit={submitManual} className="stack">
          <label className="field">
            <span className="field-label">¿La cámara falla? Introduce el código impreso bajo el QR</span>
            <input className="input code-input" value={manual} onChange={(e) => setManual(e.target.value)} placeholder="LMR-XXXX-XXXX-XXXX" autoComplete="off" autoCapitalize="characters" spellCheck={false} />
          </label>
          <button className="btn primary block" disabled={busy || !manual.trim()}>Desbloquear misión</button>
        </form>
      </div>
    </div>
  );
}
