import { useState } from 'react';
import { api } from '../api';
import { StatusBadge } from '../components/StatusBadge';
import { WordTiles } from '../components/WordTiles';
import { useToast } from '../components/Toast';
import type { AdminTeam, Overview } from './types';

function TeamCard({ team, refresh }: { team: AdminTeam; refresh: () => Promise<void> }) {
  const [name, setName] = useState(team.name);
  const toast = useToast();
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast(ok, 'ok');
      await refresh();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };
  return (
    <section className="panel stack">
      <div className="row">
        <input className="input grow" value={name} onChange={(e) => setName(e.target.value)} aria-label="Nombre del equipo" maxLength={40} />
        <button className="btn" disabled={!name.trim() || name === team.name} onClick={() => run(() => api(`/admin/teams/${team.id}`, { method: 'PUT', body: { name } }), 'Nombre guardado')}>Guardar nombre</button>
      </div>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <div className="small muted">Código de acceso del equipo</div>
          <div className="mono" style={{ fontSize: '1.6rem', fontWeight: 700, letterSpacing: '0.18em', color: 'var(--white)' }} data-testid={`code-${team.id}`}>{team.accessCode}</div>
        </div>
        <div className="row">
          <button className="btn sm" onClick={() => confirm('Se generará un código nuevo y se cerrarán las sesiones abiertas de este equipo. ¿Continuar?') && run(() => api(`/admin/teams/${team.id}/regenerate-code`, { body: {} }), 'Código regenerado')}>Regenerar código</button>
          <button className="btn sm danger" onClick={() => confirm(`¿Eliminar ${team.name}?`) && run(() => api(`/admin/teams/${team.id}`, { method: 'DELETE' }), 'Equipo eliminado')}>Eliminar</button>
        </div>
      </div>
      <WordTiles word={team.word} caption={`${team.approvedCount}/7 letras${team.finalSolvedAt ? ' · 💡 luz recuperada' : ''}`} />
      <div className="stack">
        {team.missions.map((m) => (
          <div key={m.number} className="row" style={{ justifyContent: 'space-between', borderBottom: '1px solid var(--line)', paddingBottom: 6 }}>
            <span>Misión {m.number}</span>
            <div className="row">
              <StatusBadge status={m.status} />
              {m.status === 'locked' && (
                <button className="btn sm ghost" onClick={() => confirm(`¿Desbloquear manualmente la misión ${m.number} para ${team.name}? (por si el QR se ha perdido o está dañado)`) && run(() => api(`/admin/teams/${team.id}/unlock/${m.number}`, { body: {} }), 'Misión desbloqueada')}>Desbloquear</button>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function TeamsTab({ ov, refresh }: { ov: Overview; refresh: () => Promise<void> }) {
  const [name, setName] = useState('');
  const toast = useToast();
  const add = async () => {
    try {
      await api('/admin/teams', { body: { name } });
      setName('');
      await refresh();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };
  return (
    <div className="stack">
      <div className="alert info">Entrega a cada equipo su código. Los alumnos lo introducen en la pantalla principal y pueden entrar desde varios móviles a la vez. Ningún equipo puede ver las entregas del otro.</div>
      {ov.teams.map((t) => <TeamCard key={t.id + ':' + t.name} team={t} refresh={refresh} />)}
      <section className="panel row">
        <input className="input grow" placeholder="Nombre de un equipo nuevo" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        <button className="btn" disabled={!name.trim()} onClick={add}>＋ Añadir equipo</button>
      </section>
    </div>
  );
}
