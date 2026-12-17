import { useEffect, useRef, useState } from 'react';

const fmt = (s: number) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');

/**
 * Reproductor del audio de la misión (archivos de ElevenLabs).
 * Si el archivo aún no existe se muestra un aviso: nunca se sustituye por una voz provisional.
 */
export function AudioPlayer({ src, available, title = 'Instrucciones de la misión' }: { src: string; available: boolean; title?: string }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const a = ref.current;
    return () => a?.pause();
  }, []);

  if (!available) {
    return (
      <div className="alert info">
        <span className="alert-title">🎧 {title}</span>
        Audio pendiente de incorporación. El centro de mando lo añadirá en breve; mientras tanto, seguid las instrucciones escritas.
      </div>
    );
  }

  const toggle = async () => {
    const a = ref.current;
    if (!a) return;
    if (a.paused) {
      try {
        await a.play();
        setError(null);
      } catch {
        setError('No se ha podido reproducir el audio. Comprueba el volumen o la conexión.');
      }
    } else a.pause();
  };
  const restart = () => {
    const a = ref.current;
    if (!a) return;
    a.currentTime = 0;
    a.play().catch(() => setError('No se ha podido reproducir el audio.'));
  };
  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    const a = ref.current;
    if (!a || !dur) return;
    const r = e.currentTarget.getBoundingClientRect();
    a.currentTime = ((e.clientX - r.left) / r.width) * dur;
  };

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="eyebrow" style={{ margin: 0 }}>🎧 {title}</span>
        {playing && (
          <span className="eq" aria-hidden="true">
            <i /><i /><i /><i />
          </span>
        )}
      </div>
      <div className="audio">
        <button className="audio-btn" onClick={toggle} aria-label={playing ? 'Pausar audio' : 'Reproducir audio'}>
          {playing ? (
            <svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z" /></svg>
          ) : (
            <svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z" /></svg>
          )}
        </button>
        <div className="audio-track">
          <div className="audio-bar" onClick={seek} role="slider" aria-label="Progreso del audio" aria-valuemin={0} aria-valuemax={Math.round(dur)} aria-valuenow={Math.round(time)} tabIndex={0}>
            <div className="audio-fill" style={{ width: dur ? `${(time / dur) * 100}%` : '0%' }} />
          </div>
          <div className="audio-time">
            <span>{fmt(time)}</span>
            <span>{fmt(dur)}</span>
          </div>
        </div>
        <button className="btn sm ghost" onClick={restart}>↺ Volver a escuchar</button>
      </div>
      {!playing && time === 0 && (
        <button className="btn block" onClick={toggle}>▶ Escuchar instrucciones</button>
      )}
      {error && <div className="alert error">{error}</div>}
      <audio
        ref={ref}
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDur(e.currentTarget.duration)}
        onError={() => setError('No se ha podido cargar el audio de esta misión.')}
      />
    </div>
  );
}
