import { createContext, lazy, Suspense, useContext, useEffect, useRef, useState } from 'react';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import { api, ApiError, PENDING_KEY } from '../api';
import { usePoll } from '../hooks';
import type { TeamState, TimerState } from '../../../shared/types';
import { Countdown } from '../components/Countdown';
const ScannerModal = lazy(() => import('../components/Scanner').then((m) => ({ default: m.ScannerModal })));

import { useToast } from '../components/Toast';

interface TeamCtx {
  state: TeamState;
  receivedAt: number;
  refresh: () => Promise<void>;
  openScanner: () => void;
  offline: boolean;
}
const Ctx = createContext<TeamCtx | null>(null);
export const useTeam = () => useContext(Ctx)!;

export function Brand() {
  return (
    <Link to="/" className="brand">
      <span className="brand-mark" />
      <span className="brand-text">OPERACIÓN LUMIÈRE<small>RECUPERA LA LUZ</small></span>
    </Link>
  );
}

function Login({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pub = usePoll(() => api<{ timer: TimerState }>('/public/status'), 5000);
  const pending = !!sessionStorage.getItem(PENDING_KEY);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await api('/team/login', { body: { code } });
      onDone();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="shell">
      <header className="topbar"><Brand /></header>
      <div className="stack" style={{ maxWidth: 520, margin: '0 auto' }}>
        <div className="panel corners">
          <Countdown timer={pub.data?.timer} receivedAt={pub.receivedAt} />
        </div>
        <form className="panel corners stack" onSubmit={submit}>
          <div>
            <p className="eyebrow">Identificación de agentes</p>
            <h1>Acceso del equipo</h1>
            <p className="muted" style={{ margin: 0 }}>Introduce el código de acceso que os ha entregado el centro de mando.</p>
          </div>
          {pending && <div className="alert info">Has escaneado un código de misión. Inicia sesión con tu equipo para desbloquearla.</div>}
          <input className="input code-input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="CÓDIGO DE EQUIPO" autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-label="Código de equipo" />
          {err && <div className="alert error">{err}</div>}
          <button className="btn primary block" disabled={busy || code.trim().length < 4}>{busy ? 'Verificando…' : 'Entrar en la operación'}</button>
        </form>
        <p className="center small muted"><Link to="/admin">Acceso del profesor</Link></p>
      </div>
    </div>
  );
}

export function TeamGate() {
  const poll = usePoll(() => api<TeamState>('/team/state'), 3000);
  const navigate = useNavigate();
  const toast = useToast();
  const [scanner, setScanner] = useState(false);
  const [flash, setFlash] = useState<{ n: number; name: string } | null>(null);
  const pendingBusy = useRef(false);

  const unauth = poll.error instanceof ApiError && poll.error.status === 401;
  const offline = poll.error instanceof ApiError && poll.error.status === 0;

  const unlock = async (token: string) => {
    const r = await api<{ mission: number; name: string }>('/team/unlock', { body: { token } });
    setScanner(false);
    setFlash({ n: r.mission, name: r.name });
    await poll.refresh();
    setTimeout(() => {
      setFlash(null);
      navigate(`/mision/${r.mission}`);
    }, 2200);
  };

  // QR escaneado con la cámara nativa del móvil (abre /m/<token>)
  useEffect(() => {
    const tok = sessionStorage.getItem(PENDING_KEY);
    if (!tok || !poll.data || pendingBusy.current) return;
    pendingBusy.current = true;
    sessionStorage.removeItem(PENDING_KEY);
    unlock(tok)
      .catch((e) => toast((e as Error).message, 'error'))
      .finally(() => (pendingBusy.current = false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poll.data]);

  if (poll.loading && !poll.data) return <div className="spinner" />;
  if (unauth || (!poll.data && poll.error)) {
    if (!unauth && !poll.data)
      return (
        <div className="shell"><div className="banner offline">{(poll.error as Error).message}</div>
          <div className="center" style={{ marginTop: 16 }}><button className="btn" onClick={() => poll.refresh()}>Reintentar</button></div>
        </div>
      );
    return <Login onDone={() => poll.refresh()} />;
  }
  const state = poll.data!;

  return (
    <Ctx.Provider value={{ state, receivedAt: poll.receivedAt, refresh: poll.refresh, openScanner: () => setScanner(true), offline }}>
      <div className="shell">
        <header className="topbar">
          <Brand />
          <span className="team-chip" title={state.team.name}>🛰 {state.team.name}</span>
        </header>
        {offline && <div className="banner offline" style={{ marginBottom: 14 }}>Conexión perdida. Reintentando…</div>}
        <Outlet />
      </div>
      {scanner && (
        <Suspense fallback={<div className="modal-backdrop"><div className="spinner" /></div>}>
          <ScannerModal onClose={() => setScanner(false)} onCode={unlock} />
        </Suspense>
      )}
      {flash && (
        <div className="unlock-flash" role="alert">
          <div>
            <div className="ring">{flash.n}</div>
            <p className="eyebrow">Acceso concedido</p>
            <h1>MISIÓN {flash.n} DESBLOQUEADA</h1>
            <p className="muted">{flash.name}</p>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}
