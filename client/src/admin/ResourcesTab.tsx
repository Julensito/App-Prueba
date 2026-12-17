import { useState } from 'react';
import { upload, api } from '../api';
import { useToast } from '../components/Toast';
import type { AdminMission } from './types';

function AudioRow({ m, refresh }: { m: AdminMission; refresh: () => Promise<void> }) {
  const [busy, setBusy] = useState<number | null>(null);
  const toast = useToast();
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const form = new FormData();
    form.append('audio', f, f.name);
    setBusy(0);
    try {
      await upload(`/admin/audio/${m.number}`, form, setBusy);
      toast(`Audio de la misión ${m.number} actualizado`, 'ok');
      await refresh();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  };
  const remove = async () => {
    if (!confirm('¿Eliminar el audio subido desde el panel?')) return;
    await api(`/admin/audio/${m.number}`, { method: 'DELETE' }).catch((e) => toast(e.message, 'error'));
    await refresh();
  };
  return (
    <div className="row" style={{ justifyContent: 'space-between', borderBottom: '1px solid var(--line)', padding: '8px 0' }}>
      <div>
        <b>M{m.number} · {m.name}</b>
        <div className="small muted">
          {m.audio ? `✔ ${m.audio.file} (${m.audio.source === 'panel' ? 'subido desde el panel' : 'carpeta audio/ del proyecto'})` : '⏳ Audio pendiente de incorporación'}
          {busy !== null && ` · subiendo ${Math.round(busy * 100)} %`}
        </div>
      </div>
      <div className="row">
        <label className="btn sm">
          {m.audio ? 'Sustituir' : 'Subir audio'}
          <input type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg" hidden onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        {m.audio?.source === 'panel' && <button className="btn sm danger" onClick={remove}>Quitar</button>}
      </div>
    </div>
  );
}

export function ResourcesTab({ baseUrl, missions, refresh }: { baseUrl: string; missions: AdminMission[]; refresh: () => Promise<void> }) {
  const local = /localhost|127\.0\.0\.1|^http:/.test(baseUrl);
  return (
    <div className="stack">
      <section className="panel corners stack">
        <h2>Códigos QR de misión</h2>
        <p className="muted" style={{ margin: 0 }}>
          Los QR apuntan a <b className="mono">{baseUrl}</b>. Cada uno contiene un identificador secreto único: escanearlos con la cámara del móvil o con el botón «Escanear nueva misión» de la app desbloquea solo su misión.
        </p>
        {local && (
          <div className="alert warn">
            Estás usando una dirección local o sin HTTPS. Descarga el PDF desde la dirección pública definitiva (o define PUBLIC_URL en el servidor) para que los QR impresos funcionen en los móviles de los alumnos.
          </div>
        )}
        <div className="row">
          <a className="btn primary" href="/api/admin/qr.pdf" download>⬇ Descargar PDF (diseño oscuro)</a>
          <a className="btn" href="/api/admin/qr.pdf?tema=claro" download>⬇ PDF ahorro de tinta</a>
        </div>
        <div className="qr-grid">
          {missions.map((m) => (
            <div key={m.number} className="qr-card panel" style={{ padding: 12 }}>
              <img src={`/api/admin/qr/${m.number}.png`} alt={`QR misión ${m.number}`} loading="lazy" />
              <b>M{m.number} · {m.name}</b>
              <div className="small muted">{m.zone}</div>
              <div className="small mono" style={{ marginTop: 4 }}>{m.manualCode}</div>
            </div>
          ))}
        </div>
      </section>
      <section className="panel stack">
        <h2>Audios de las misiones (ElevenLabs)</h2>
        <p className="muted small" style={{ margin: 0 }}>
          Sube aquí los archivos definitivos (MP3, M4A, WAV u OGG). También puedes copiarlos a la carpeta <span className="mono">audio/</span> del proyecto como <span className="mono">mision-1.mp3 … mision-7.mp3</span>. El audio subido desde el panel tiene prioridad.
        </p>
        {missions.map((m) => <AudioRow key={m.number} m={m} refresh={refresh} />)}
      </section>
    </div>
  );
}
