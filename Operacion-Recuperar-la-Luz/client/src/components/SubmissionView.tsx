import type { SubmissionInfo } from '../../../shared/types';
import { formatSize, formatTime } from '../hooks';

const LABEL = { pending_review: 'Pendiente de revisión', approved: 'Aprobada', rejected: 'Rechazada' } as const;

export function SubmissionView({ s, showTeam, preview = true }: { s: SubmissionInfo; showTeam?: boolean; preview?: boolean }) {
  return (
    <div className="submission">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div className="small muted">
          {showTeam && s.teamName ? <b style={{ color: 'var(--white)' }}>{s.teamName} · </b> : null}
          Entrega #{s.id} · {formatTime(s.createdAt)}
        </div>
        <span className={'badge ' + s.status}>{LABEL[s.status]}</span>
      </div>
      {s.answers.map((a, i) => (
        <div className="answer" key={i}>
          <b>{a.label}</b>
          <p>{a.value || <span className="muted">—</span>}</p>
        </div>
      ))}
      {s.files.length > 0 && (
        <div className="file-list" style={{ marginTop: 10 }}>
          {s.files.map((f) =>
            preview && /^image\/(jpeg|png|webp|gif|avif)/.test(f.mime) ? (
              <a key={f.id} href={f.url} target="_blank" rel="noreferrer">
                <img className="thumb" src={f.url} alt={`Archivo entregado: ${f.originalName}`} loading="lazy" />
              </a>
            ) : (
              <a key={f.id} className="file-item" href={f.url} target="_blank" rel="noreferrer">
                <span>📎</span>
                <span className="name">{f.originalName}</span>
                <span className="small muted">{formatSize(f.size)}</span>
              </a>
            ),
          )}
        </div>
      )}
      {s.comment && (
        <div className={'alert ' + (s.status === 'rejected' ? 'error' : 'ok')} style={{ marginTop: 10 }}>
          <span className="alert-title">Comentario del centro de mando</span>
          {s.comment}
        </div>
      )}
    </div>
  );
}
