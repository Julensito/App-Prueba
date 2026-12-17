import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useTeam } from './TeamGate';
import { Countdown } from '../components/Countdown';
import { WordTiles } from '../components/WordTiles';
import { StatusBadge } from '../components/StatusBadge';
import { LightRestored } from '../components/LightRestored';
import { useRemaining } from '../hooks';
import { MISSION_COUNT } from '../../../shared/types';

function FinalForm({ onSolved }: { onSolved: () => void }) {
  const { state } = useTeam();
  const [word, setWord] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(0);
  const enabled = state.canEnterFinal;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enabled) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ ok: boolean; hint?: string }>('/team/final', { body: { word } });
      if (r.ok) onSolved();
      else {
        setErr(r.hint ?? 'Palabra incorrecta.');
        setShake((s) => s + 1);
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const addChar = (c: string) => setWord((w) => (w + c).slice(0, 20));

  return (
    <form onSubmit={submit}>
      <div className={'final-form' + (shake ? ' shake' : '')} key={shake}>
        <input
          className="input"
          value={word}
          onChange={(e) => setWord(e.target.value)}
          placeholder={enabled ? 'PALABRA FINAL' : 'BLOQUEADO'}
          disabled={!enabled || busy}
          aria-label="Palabra final"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          maxLength={20}
        />
        <button className="btn primary" disabled={!enabled || busy || !word.trim()}>{busy ? 'Comprobando…' : 'DESBLOQUEAR'}</button>
      </div>
      {enabled && (
        <div className="accent-keys" aria-label="Teclas de acentos">
          {['È', 'É', 'Ê', 'À'].map((c) => (
            <button type="button" key={c} className="btn sm" onClick={() => addChar(c)}>{c}</button>
          ))}
          <button type="button" className="btn sm ghost" onClick={() => setWord((w) => w.slice(0, -1))} aria-label="Borrar">⌫</button>
        </div>
      )}
      {!enabled && (
        <p className="word-caption">
          🔒 El campo se activará cuando el centro de mando apruebe las {MISSION_COUNT} misiones ({state.approvedCount}/{MISSION_COUNT}).
        </p>
      )}
      {err && <div className="alert error" style={{ marginTop: 10 }} role="alert">{err}</div>}
    </form>
  );
}

export function TeamHome() {
  const { state, receivedAt, openScanner, refresh } = useTeam();
  const [granted, setGranted] = useState(false);
  const [replay, setReplay] = useState(0);
  const remaining = useRemaining(state.timer, receivedAt);
  const t = state.timer;
  const expired = t.status === 'running' && remaining <= 0;
  const playable = t.status === 'running' && !expired;
  const complete = state.approvedCount === MISSION_COUNT;

  const onSolved = () => {
    setGranted(true);
    setTimeout(() => {
      setGranted(false);
      refresh();
    }, 2600);
  };

  const logout = async () => {
    if (!confirm('¿Cerrar la sesión del equipo en este dispositivo?')) return;
    await api('/team/logout', { body: {} }).catch(() => {});
    location.href = '/';
  };

  if (granted)
    return (
      <div className="access-granted" role="alert">
        <div><div className="t">ACCESO CONCEDIDO</div><p className="muted">Restaurando el suministro de luz…</p></div>
      </div>
    );
  if (state.finalSolved) return <LightRestored key={replay} teamName={state.team.name} onReplay={() => setReplay((r) => r + 1)} />;

  return (
    <div className="stack">
      {t.status === 'idle' && <div className="banner idle">⏳ Esperando la orden de inicio del centro de mando…</div>}
      {t.status === 'paused' && <div className="banner paused">⏸ Misión en pausa. Esperad instrucciones.</div>}
      {t.status === 'finished' && <div className="banner idle">La operación ha finalizado.</div>}

      <section className="panel corners">
        <Countdown timer={t} receivedAt={receivedAt} />
      </section>

      <section className="panel corners stack">
        <div className="center">
          <p className="eyebrow">Palabra de reactivación</p>
          <h2 style={{ margin: 0 }}>{complete ? '¡Todas las letras recuperadas!' : 'Recupera las siete letras'}</h2>
        </div>
        <WordTiles word={state.word} caption={complete ? 'Escribid la palabra final en su idioma original.' : `${state.approvedCount} de ${MISSION_COUNT} letras recuperadas`} />
        <FinalForm onSolved={onSolved} />
      </section>

      <button className="scan-btn" onClick={openScanner} disabled={!playable}>
        <span className="pulse" /> ESCANEAR NUEVA MISIÓN
      </button>
      {!playable && <p className="center small muted" style={{ marginTop: 6 }}>El escáner se activa cuando el contador está en marcha.</p>}

      <section className="stack">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 style={{ margin: 0 }}>Expedientes</h2>
          <span className="small muted">{state.missions.filter((m) => m.status !== 'locked').length}/{MISSION_COUNT} desbloqueados</span>
        </div>
        <div className="missions-grid">
          {state.missions.map((m) => {
            const inner = (
              <>
                <div className="mission-num">{m.letter ?? m.number}</div>
                <div className="mission-info">
                  <div className="mission-title">{m.name ?? `Misión ${m.number} · Clasificada`}</div>
                  {m.status === 'locked' ? <div className="mission-hint">Pista: {m.zoneHint}</div> : <div className="small muted">{m.theme}</div>}
                  <StatusBadge status={m.status} />
                </div>
              </>
            );
            return m.status === 'locked' ? (
              <div key={m.number} className="mission-card locked" aria-label={`Misión ${m.number} bloqueada`}>{inner}</div>
            ) : (
              <Link key={m.number} to={`/mision/${m.number}`} className={'mission-card ' + m.status}>{inner}</Link>
            );
          })}
        </div>
      </section>

      <div className="center"><button className="btn sm ghost" onClick={logout}>Cerrar sesión del equipo</button></div>

      {expired && (
        <div className="fail-overlay" role="alert">
          <div>
            <p className="eyebrow" style={{ color: '#ff8da1' }}>Alerta del sistema</p>
            <h1>MISIÓN FALLIDA</h1>
            <p>El tiempo se ha agotado y el aula sigue a oscuras.</p>
            <p className="muted">El centro de mando decidirá si concede tiempo adicional. No cerréis la aplicación.</p>
            <WordTiles word={state.word} />
          </div>
        </div>
      )}
    </div>
  );
}
