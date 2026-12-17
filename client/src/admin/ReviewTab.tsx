import { useState } from 'react';
import { api } from '../api';
import { AudioPlayer } from '../components/AudioPlayer';
import { SubmissionView } from '../components/SubmissionView';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import type { SubmissionInfo } from '../../../shared/types';
import type { AdminMission, Overview } from './types';

function ReviewBox({ s, refresh }: { s: SubmissionInfo; refresh: () => Promise<void> }) {
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const decide = async (d: 'approve' | 'reject') => {
    if (d === 'reject' && !comment.trim()) return toast('Escribe el motivo del rechazo.', 'error');
    setBusy(true);
    try {
      await api(`/admin/submissions/${s.id}/${d}`, { body: { comment } });
      toast(d === 'approve' ? `Misión ${s.mission} aprobada para ${s.teamName}. Letra desbloqueada.` : `Misión ${s.mission} rechazada para ${s.teamName}.`, 'ok');
      await refresh();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="stack">
      <SubmissionView s={s} showTeam />
      {s.status === 'pending_review' && (
        <div className="stack" style={{ paddingLeft: 10, borderLeft: '3px solid var(--warn)' }}>
          <label className="field">
            <span className="field-label">Comentario de revisión (obligatorio si rechazas)</span>
            <textarea className="input" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="¡Buen trabajo! / Os falta…" />
          </label>
          <div className="row">
            <button className="btn ok grow" disabled={busy} onClick={() => decide('approve')}>✔ APROBAR MISIÓN</button>
            <button className="btn danger grow" disabled={busy} onClick={() => decide('reject')}>✖ RECHAZAR MISIÓN</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function ReviewTab({ ov, missions, refresh }: { ov: Overview; missions: AdminMission[]; refresh: () => Promise<void> }) {
  const [onlyPending, setOnlyPending] = useState(false);
  return (
    <div className="stack">
      <label className="row small"><input type="checkbox" checked={onlyPending} onChange={(e) => setOnlyPending(e.target.checked)} /> Mostrar solo entregas pendientes</label>
      {missions.map((m) => {
        const subs = ov.submissions.filter((s) => s.mission === m.number && (!onlyPending || s.status === 'pending_review'));
        const pending = ov.submissions.filter((s) => s.mission === m.number && s.status === 'pending_review').length;
        return (
          <details key={m.number} className="acc" open={pending > 0}>
            <summary>
              <div>
                <div className="eyebrow" style={{ margin: 0 }}>Misión {m.number} · letra {m.letter}</div>
                <b style={{ color: 'var(--white)' }}>{m.name}</b>
              </div>
              <div className="row">
                {ov.teams.map((t) => (
                  <span key={t.id} className="small" title={t.name}>
                    {t.name.split(' ').slice(-1)[0]}: <StatusBadge status={t.missions.find((x) => x.number === m.number)!.status} />
                  </span>
                ))}
                {pending > 0 && <span className="badge pending_review">{pending} por revisar</span>}
              </div>
            </summary>
            <div className="acc-body stack">
              <AudioPlayer src={`/api/audio/${m.number}`} available={!!m.audio} title="Audio de la prueba" />
              <details className="acc">
                <summary><b>📘 Solucionario y criterios de corrección</b></summary>
                <div className="acc-body"><ul className="plain">{m.adminGuide.map((g) => <li key={g}>{g}</li>)}</ul></div>
              </details>
              {subs.length === 0 && <p className="muted" style={{ margin: 0 }}>Sin entregas {onlyPending ? 'pendientes' : 'todavía'}.</p>}
              {subs.map((s) => <ReviewBox key={s.id} s={s} refresh={refresh} />)}
            </div>
          </details>
        );
      })}
    </div>
  );
}
