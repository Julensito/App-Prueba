import { useState } from 'react';
import { api } from '../api';
import { Countdown } from '../components/Countdown';
import { WordTiles } from '../components/WordTiles';
import { useToast } from '../components/Toast';
import { formatTime, useRemaining } from '../hooks';
import type { Overview } from './types';
import { STATUS_LABEL, MISSION_COUNT } from '../../../shared/types';

const EVENT_LABEL: Record<string, string> = {
  login: 'Equipo conectado', unlock: 'Misión desbloqueada (QR)', 'unlock:admin': 'Misión desbloqueada (manual)', 'unlock:fail': 'Código QR no válido',
  submit: 'Entrega recibida', approve: 'Misión aprobada', reject: 'Misión rechazada', 'final:solved': '¡Palabra final correcta!', 'final:fail': 'Palabra final incorrecta',
  'timer:start': 'Misión iniciada', 'timer:pause': 'Contador en pausa', 'timer:resume': 'Contador reanudado', 'timer:addTime': 'Tiempo añadido (min)',
  'timer:setDuration': 'Duración configurada (min)', 'timer:finish': 'Misión finalizada', reset: 'Actividad reiniciada', 'admin:login': 'Acceso de administrador',
  'admin:login-fail': 'Intento de acceso de administrador fallido', 'audio:upload': 'Audio subido',
};

export function SummaryTab({ ov, receivedAt, refresh, goReview }: { ov: Overview; receivedAt: number; refresh: () => Promise<void>; goReview: () => void }) {
  const toast = useToast();
  const [minutes, setMinutes] = useState(String(Math.round(ov.timer.durationMs / 60000)));
  const [extra, setExtra] = useState('10');
  const [busy, setBusy] = useState(false);
  const remaining = useRemaining(ov.timer, receivedAt);
  const t = ov.timer;
  const expired = t.status === 'running' && remaining <= 0;
  const teamName = (id: number | null) => ov.teams.find((x) => x.id === id)?.name ?? '';

  const act = async (action: string, mins?: number) => {
    setBusy(true);
    try {
      await api('/admin/timer', { body: { action, minutes: mins } });
      await refresh();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    const c = prompt('Esto borrará TODAS las entregas, archivos, desbloqueos y el contador. Los equipos y los QR impresos se conservan.\n\nEscribe REINICIAR para confirmar:');
    if (c !== 'REINICIAR') return;
    try {
      await api('/admin/reset', { body: { confirm: c } });
      toast('Actividad reiniciada', 'ok');
      await refresh();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  const solved = ov.teams.filter((x) => x.finalSolvedAt);

  return (
    <div className="stack">
      {solved.map((s) => (
        <div key={s.id} className="light-alert" role="alert">
          <span style={{ fontSize: '1.8rem' }}>💡</span>
          <div>¡{s.name} ha recuperado la luz! ({formatTime(s.finalSolvedAt!)})<br />SEÑAL: ENCIENDE LAS LUCES DEL AULA.</div>
        </div>
      ))}
      {expired && (
        <div className="alert error" role="alert">
          <span className="alert-title">Misión fallida: tiempo agotado</span>
          Los equipos ven la alerta de misión fallida y no pueden enviar entregas. ¿Conceder tiempo adicional?
          <div className="row" style={{ marginTop: 10 }}>
            {[5, 10, 15].map((m) => <button key={m} className="btn sm ok" disabled={busy} onClick={() => act('addTime', m)}>+{m} min</button>)}
            <button className="btn sm danger" disabled={busy} onClick={() => act('finish')}>Dar por finalizada</button>
          </div>
        </div>
      )}
      {ov.stats.pending > 0 && (
        <button className="alert warn" style={{ textAlign: 'left', cursor: 'pointer', width: '100%' }} onClick={goReview}>
          <span className="alert-title">Entregas pendientes</span>Hay {ov.stats.pending} entrega(s) esperando revisión → Ir a revisión
        </button>
      )}

      <section className="panel corners">
        <Countdown timer={t} receivedAt={receivedAt} />
        <div className="row" style={{ justifyContent: 'center' }}>
          {t.status === 'idle' && (
            <>
              <label className="row small">
                Duración
                <input className="input" style={{ width: 90 }} type="number" min={1} max={1440} value={minutes} onChange={(e) => setMinutes(e.target.value)} aria-label="Duración en minutos" />
                min
              </label>
              <button className="btn sm" disabled={busy} onClick={() => act('setDuration', Number(minutes))}>Guardar duración</button>
              <button className="btn primary" disabled={busy} onClick={() => act('start')}>▶ INICIAR MISIÓN</button>
            </>
          )}
          {t.status === 'running' && <button className="btn" disabled={busy} onClick={() => act('pause')}>⏸ Pausar</button>}
          {t.status === 'paused' && <button className="btn primary" disabled={busy} onClick={() => act('resume')}>▶ Reanudar</button>}
          {t.status !== 'idle' && (
            <>
              <label className="row small">
                <input className="input" style={{ width: 80 }} type="number" min={1} max={600} value={extra} onChange={(e) => setExtra(e.target.value)} aria-label="Minutos a añadir" />
              </label>
              <button className="btn ok" disabled={busy} onClick={() => act('addTime', Number(extra))}>＋ Añadir {extra} min</button>
            </>
          )}
          {(t.status === 'running' || t.status === 'paused') && !expired && (
            <button className="btn danger sm" disabled={busy} onClick={() => confirm('¿Finalizar la misión ahora?') && act('finish')}>Finalizar</button>
          )}
        </div>
      </section>

      <section className="stats">
        <div className="stat"><div className="v">{ov.stats.unlocked}</div><div className="k">Misiones desbloqueadas</div></div>
        <div className="stat"><div className="v">{ov.stats.submitted}</div><div className="k">Pruebas entregadas</div></div>
        <div className="stat"><div className="v" style={{ color: 'var(--warn)' }}>{ov.stats.pending}</div><div className="k">Pendientes de revisión</div></div>
        <div className="stat"><div className="v" style={{ color: 'var(--ok)' }}>{ov.stats.approved}</div><div className="k">Aprobadas</div></div>
        <div className="stat"><div className="v" style={{ color: 'var(--danger)' }}>{ov.stats.rejected}</div><div className="k">Rechazadas</div></div>
      </section>

      <section className="panel stack">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 style={{ margin: 0 }}>Progreso general</h2>
          <b>{Math.round(ov.stats.progress * 100)} %</b>
        </div>
        <div className="bar"><div style={{ width: `${ov.stats.progress * 100}%` }} /></div>
        {ov.teams.map((team) => (
          <div key={team.id} className="stack" style={{ marginTop: 18 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h3 style={{ margin: 0 }}>{team.name}</h3>
              <span className="small muted">{team.approvedCount}/{MISSION_COUNT} letras · {team.finalSolvedAt ? '💡 LUZ RECUPERADA' : `${team.finalAttempts} intento(s) de palabra final`}</span>
            </div>
            <WordTiles word={team.word} />
            <div className="team-grid">
              {team.missions.map((m) => (
                <div key={m.number} className={'cell ' + m.status} title={STATUS_LABEL[m.status]}>
                  <b>M{m.number}</b>{STATUS_LABEL[m.status]}
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>

      <section className="panel stack">
        <h2>Registro de actividad</h2>
        <div className="log">
          {ov.events.length === 0 && <div className="muted">Sin actividad todavía.</div>}
          {ov.events.map((e) => (
            <div key={e.id}>
              <span className="muted">{formatTime(e.at)}</span> · {EVENT_LABEL[e.kind] ?? e.kind}
              {e.team_id ? <b> · {teamName(e.team_id)}</b> : null}
              {e.detail && !['unlock:fail', 'final:fail'].includes(e.kind) ? <span className="muted"> · {e.kind.startsWith('timer') ? e.detail : e.detail.replace(/^(\d+)(#?)/, 'M$1 $2')}</span> : null}
            </div>
          ))}
        </div>
      </section>

      <section className="panel stack">
        <h2>Reiniciar actividad</h2>
        <p className="muted small" style={{ margin: 0 }}>Borra entregas, archivos, desbloqueos, palabra final y contador. Conserva los equipos, sus códigos y los QR (no hace falta reimprimirlos).</p>
        <div><button className="btn danger" onClick={reset}>Reiniciar actividad</button></div>
      </section>
    </div>
  );
}
