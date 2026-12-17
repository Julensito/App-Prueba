import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError } from '../api';
import { usePoll } from '../hooks';
import { Countdown } from '../components/Countdown';
import { WordTiles } from '../components/WordTiles';
import { LightRestored } from '../components/LightRestored';
import type { Overview } from './types';

/** Vista para proyectar en el aula a oscuras (requiere sesión de administrador). */
export function Projector() {
  const ov = usePoll(() => api<Overview>('/admin/overview'), 3000);
  const [dismissed, setDismissed] = useState<number[]>([]);
  useEffect(() => {
    document.title = 'Proyector — Operación Recuperar la Luz';
  }, []);
  if (ov.error instanceof ApiError && ov.error.status === 401)
    return <div className="shell"><div className="alert warn">Inicia sesión como administrador para usar el modo proyector. <Link to="/admin">Ir al acceso</Link></div></div>;
  if (!ov.data) return <div className="spinner" />;
  const solved = ov.data.teams.find((t) => t.finalSolvedAt && !dismissed.includes(t.id));
  if (solved) return <div onClick={() => setDismissed([...dismissed, solved.id])}><LightRestored teamName={solved.name} /></div>;
  return (
    <div className="shell" style={{ maxWidth: 1400 }}>
      <div className="center" style={{ marginTop: '3vh' }}>
        <p className="eyebrow">Operación en curso</p>
        <h1 style={{ fontSize: 'clamp(2rem, 5vw, 4rem)', letterSpacing: '0.2em' }}>OPERACIÓN RECUPERAR LA LUZ</h1>
      </div>
      <Countdown timer={ov.data.timer} receivedAt={ov.receivedAt} big />
      <div className="stack" style={{ marginTop: '4vh' }}>
        {ov.data.teams.map((t) => (
          <div key={t.id} className="panel corners stack">
            <h2 className="center" style={{ margin: 0 }}>{t.name}</h2>
            <WordTiles word={t.word} caption={`${t.approvedCount} de 7 letras recuperadas`} />
          </div>
        ))}
      </div>
    </div>
  );
}
