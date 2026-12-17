import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError } from '../api';
import { usePoll } from '../hooks';
import { Brand } from '../pages/TeamGate';
import type { AdminMission, Overview } from './types';
import { SummaryTab } from './SummaryTab';
import { ReviewTab } from './ReviewTab';
import { TeamsTab } from './TeamsTab';
import { ResourcesTab } from './ResourcesTab';

function AdminLogin({ onDone, configState }: { onDone: () => void; configState: string }) {
  const [pw, setPw] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await api('/admin/login', { body: { password: pw } });
      setPw('');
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
      <form className="panel corners stack" style={{ maxWidth: 460, margin: '0 auto' }} onSubmit={submit}>
        <div>
          <p className="eyebrow">Centro de mando</p>
          <h1>ADMINISTRADOR</h1>
          <p className="muted" style={{ margin: 0 }}>Acceso exclusivo para el profesor.</p>
        </div>
        {configState !== 'ok' && (
          <div className="alert warn">
            {configState === 'weak'
              ? 'La contraseña configurada en el servidor es demasiado corta (mínimo 10 caracteres). Cámbiala en ADMIN_PASSWORD.'
              : 'El servidor no tiene contraseña de administrador. Define ADMIN_PASSWORD o ADMIN_PASSWORD_HASH (ver README).'}
          </div>
        )}
        <input className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Contraseña" autoComplete="current-password" aria-label="Contraseña de administrador" />
        {err && <div className="alert error">{err}</div>}
        <button className="btn primary block" disabled={busy || !pw}>{busy ? 'Verificando…' : 'Entrar'}</button>
        <p className="center small"><Link to="/">← Volver a la app de equipos</Link></p>
      </form>
    </div>
  );
}

type Tab = 'summary' | 'review' | 'teams' | 'resources';

export function AdminApp() {
  const [me, setMe] = useState<{ admin: boolean; config: string } | null>(null);
  const checkMe = () => api<{ admin: boolean; config: string }>('/admin/me').then(setMe).catch(() => setMe({ admin: false, config: 'ok' }));
  useEffect(() => {
    checkMe();
  }, []);
  if (!me) return <div className="spinner" />;
  if (!me.admin) return <AdminLogin onDone={checkMe} configState={me.config} />;
  return <Dashboard onLogout={() => setMe({ ...me, admin: false })} />;
}

function Dashboard({ onLogout }: { onLogout: () => void }) {
  const [tab, setTab] = useState<Tab>('summary');
  const ov = usePoll(() => api<Overview>('/admin/overview'), 4000);
  const ms = usePoll(() => api<{ baseUrl: string; missions: AdminMission[] }>('/admin/missions'), 60000);

  useEffect(() => {
    if (ov.error instanceof ApiError && ov.error.status === 401) onLogout();
  }, [ov.error, onLogout]);

  const pending = ov.data?.stats.pending ?? 0;
  useEffect(() => {
    document.title = pending ? `(${pending}) Centro de mando — Operación Recuperar la Luz` : 'Centro de mando — Operación Recuperar la Luz';
  }, [pending]);

  const logout = async () => {
    await api('/admin/logout', { body: {} }).catch(() => {});
    onLogout();
  };

  if (!ov.data || !ms.data) return <div className="spinner" />;
  const refreshAll = async () => {
    await Promise.all([ov.refresh(), ms.refresh()]);
  };

  return (
    <div className="shell">
      <header className="topbar">
        <Brand />
        <div className="row">
          <a className="btn sm" href="/proyector" target="_blank" rel="noreferrer">📽 Proyector</a>
          <button className="btn sm ghost" onClick={logout}>Salir</button>
        </div>
      </header>
      {ov.error instanceof ApiError && ov.error.status === 0 && <div className="banner offline" style={{ marginBottom: 12 }}>Conexión perdida con el servidor. Reintentando…</div>}
      <nav className="tabs" role="tablist">
        {([
          ['summary', 'Resumen y control'],
          ['review', 'Revisión de pruebas'],
          ['teams', 'Equipos'],
          ['resources', 'QR y audios'],
        ] as [Tab, string][]).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={'tab' + (tab === k ? ' active' : '')} onClick={() => setTab(k)}>
            {label}
            {k === 'review' && pending > 0 && <span className="count">{pending}</span>}
          </button>
        ))}
      </nav>
      {tab === 'summary' && <SummaryTab ov={ov.data} receivedAt={ov.receivedAt} refresh={ov.refresh} goReview={() => setTab('review')} />}
      {tab === 'review' && <ReviewTab ov={ov.data} missions={ms.data.missions} refresh={ov.refresh} />}
      {tab === 'teams' && <TeamsTab ov={ov.data} refresh={ov.refresh} />}
      {tab === 'resources' && <ResourcesTab baseUrl={ms.data.baseUrl} missions={ms.data.missions} refresh={refreshAll} />}
    </div>
  );
}
