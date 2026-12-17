import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, ApiError, upload } from '../api';
import { useTeam } from './TeamGate';
import type { AnswerField, ChallengeBlock, MissionContent, MissionStatus, SubmissionInfo } from '../../../shared/types';
import { StatusBadge } from '../components/StatusBadge';
import { AudioPlayer } from '../components/AudioPlayer';
import { ChallengeBlocks } from '../components/ChallengeBlocks';
import { SubmissionView } from '../components/SubmissionView';
import { formatSize, useRemaining } from '../hooks';
import { useToast } from '../components/Toast';

interface MissionResponse {
  content: MissionContent & { letter: string };
  gateOpen: boolean;
  status: MissionStatus;
  hasAudio: boolean;
  submissions: SubmissionInfo[];
}

const MAX_MB = 15;
const MAX_FILES = 3;
const ACCEPT = 'image/*,.heic,.heif,application/pdf,.doc,.docx,.ppt,.pptx,.xlsx,.odt,.odp,.txt,video/mp4,video/quicktime';

function FieldInput({ f, value, onChange, disabled }: { f: AnswerField; value: string; onChange: (v: string) => void; disabled: boolean }) {
  const len = [...value].length;
  const over = !!f.maxChars && len > f.maxChars;
  const common = {
    className: 'input',
    value,
    disabled,
    placeholder: f.placeholder,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(e.target.value),
    'aria-label': f.label,
    'aria-invalid': over || undefined,
  };
  return (
    <label className="field">
      <span className="field-label">
        <span>{f.label}{f.required && <span style={{ color: 'var(--cyan)' }}> *</span>}</span>
        {f.maxChars ? <span className={'counter' + (over ? ' over' : '')}>{len}/{f.maxChars}</span> : null}
      </span>
      {(f.rows ?? 3) <= 1 ? <input {...common} /> : <textarea {...common} rows={f.rows ?? 3} />}
    </label>
  );
}

function SubmissionForm({
  mission,
  fields,
  fileRequired,
  deliverable,
  sortables,
  sortOrders,
  disabled,
  prefill,
  onSent,
}: {
  mission: number;
  fields: AnswerField[];
  fileRequired: boolean;
  deliverable: string;
  sortables: { id: string; items: string[] }[];
  sortOrders: Record<string, string[]>;
  disabled: string | null;
  prefill: Record<string, string>;
  onSent: () => void;
}) {
  const draftKey = `lumiere_draft_${mission}`;
  const [values, setValues] = useState<Record<string, string>>(() => {
    try {
      const draft = JSON.parse(localStorage.getItem(draftKey) || 'null');
      return draft && Object.values(draft).some(Boolean) ? draft : prefill;
    } catch {
      return prefill;
    }
  });
  const [files, setFiles] = useState<File[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const toast = useToast();
  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // borrador local (solo comodidad; la entrega real vive en el servidor)
  useEffect(() => {
    localStorage.setItem(draftKey, JSON.stringify(values));
  }, [draftKey, values]);

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    setErr(null);
    const next = [...files];
    for (const f of Array.from(list)) {
      if (f.size > MAX_MB * 1024 * 1024) {
        setErr(`«${f.name}» pesa ${formatSize(f.size)}. El máximo es ${MAX_MB} MB.`);
        continue;
      }
      if (next.length >= MAX_FILES) {
        setErr(`Máximo ${MAX_FILES} archivos por entrega.`);
        break;
      }
      next.push(f);
    }
    setFiles(next);
  };

  const missing = fields.filter((f) => f.required && !(values[f.id] ?? '').trim());
  const tooLong = fields.filter((f) => f.maxChars && [...(values[f.id] ?? '')].length > f.maxChars);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (missing.length) return setErr(`Completa: ${missing.map((f) => `«${f.label}»`).join(', ')}.`);
    if (tooLong.length) return setErr(`Revisa la longitud de: ${tooLong.map((f) => `«${f.label}»`).join(', ')}.`);
    if (fileRequired && files.length === 0) return setErr('Esta misión requiere adjuntar una fotografía.');
    if (!confirm('¿Enviar la entrega? No podréis modificarla salvo que el centro de mando la rechace.')) return;

    const answers: Record<string, string> = { ...values };
    for (const s of sortables) {
      const order = sortOrders[s.id]?.length ? sortOrders[s.id] : s.items;
      answers['sort:' + s.id] = order.map((t, i) => `${i + 1}. ${t}`).join('\n');
    }
    const form = new FormData();
    form.append('answers', JSON.stringify(answers));
    for (const f of files) form.append('files', f, f.name);
    setProgress(0);
    try {
      await upload(`/team/missions/${mission}/submit`, form, setProgress);
      localStorage.removeItem(draftKey);
      setFiles([]);
      toast('Entregada ✓ — pendiente de aprobación del centro de mando', 'ok');
      onSent();
    } catch (e) {
      setErr((e as ApiError).message);
    } finally {
      setProgress(null);
    }
  };

  const busy = progress !== null;
  const locked = !!disabled || busy;
  return (
    <form className="stack" onSubmit={submit}>
      <p className="muted small" style={{ margin: 0 }}>{deliverable}</p>
      {disabled && <div className="alert warn">{disabled}</div>}
      {fields.map((f) => (
        <FieldInput key={f.id} f={f} value={values[f.id] ?? ''} onChange={(v) => setValues((s) => ({ ...s, [f.id]: v }))} disabled={locked} />
      ))}
      <label className="field">
        <span className="field-label">Comentario adicional (opcional)</span>
        <textarea className="input" rows={2} value={values.comentario ?? ''} onChange={(e) => setValues((s) => ({ ...s, comentario: e.target.value }))} disabled={locked} />
      </label>

      <div className="stack">
        <span className="field-label">
          <span>Fotografía, captura o documento {fileRequired ? <span style={{ color: 'var(--cyan)' }}>* obligatorio</span> : '(opcional)'}</span>
          <span className="counter">{files.length}/{MAX_FILES} · máx. {MAX_MB} MB</span>
        </span>
        <div className="row">
          <button type="button" className="btn grow" onClick={() => camRef.current?.click()} disabled={locked || files.length >= MAX_FILES}>📷 Hacer foto</button>
          <button type="button" className="btn grow" onClick={() => fileRef.current?.click()} disabled={locked || files.length >= MAX_FILES}>📎 Adjuntar archivo</button>
        </div>
        <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
        <input ref={fileRef} type="file" accept={ACCEPT} multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} data-testid="file-input" />
        {files.length > 0 && (
          <div className="file-list">
            {files.map((f, i) => (
              <div className="file-item" key={i}>
                {f.type.startsWith('image/') && !/hei[cf]/.test(f.type) ? <img src={URL.createObjectURL(f)} alt="" /> : <span>📄</span>}
                <span className="name">{f.name}</span>
                <span className="small muted">{formatSize(f.size)}</span>
                <button type="button" className="btn sm ghost" onClick={() => setFiles(files.filter((_, j) => j !== i))} disabled={locked} aria-label={`Quitar ${f.name}`}>✕</button>
              </div>
            ))}
          </div>
        )}
      </div>

      {busy && (
        <div>
          <div className="progress"><div style={{ width: `${Math.round((progress ?? 0) * 100)}%` }} /></div>
          <p className="small muted center">Transmitiendo al centro de mando… {Math.round((progress ?? 0) * 100)} %</p>
        </div>
      )}
      {err && <div className="alert error" role="alert">{err}</div>}
      <button className="btn primary block" disabled={locked}>{busy ? 'Enviando…' : 'ENVIAR ENTREGA'}</button>
    </form>
  );
}

/** Tras un rechazo, el formulario parte de la última entrega para no reescribirlo todo. */
function prefillFrom(fields: AnswerField[], last?: SubmissionInfo): Record<string, string> {
  if (!last) return {};
  const out: Record<string, string> = {};
  for (const f of fields) {
    const a = last.answers.find((x) => x.label === f.label);
    if (a) out[f.id] = a.value;
  }
  const extra = last.answers.find((x) => x.label === 'Comentario del equipo');
  if (extra) out.comentario = extra.value;
  return out;
}

export function MissionPage() {
  const { n } = useParams();
  const { state, receivedAt, refresh: refreshTeam } = useTeam();
  const [data, setData] = useState<MissionResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [sortOrders, setSortOrders] = useState<Record<string, string[]>>({});
  const remaining = useRemaining(state.timer, receivedAt);

  const load = useCallback(async () => {
    try {
      setData(await api<MissionResponse>(`/team/missions/${n}`));
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
    }
  }, [n]);

  useEffect(() => {
    load();
  }, [load]);

  // refrescar cuando el administrador cambie el estado de esta misión
  const summary = state.missions.find((m) => String(m.number) === n);
  useEffect(() => {
    if (data && summary && summary.status !== data.status) load();
  }, [summary?.status, data, load, summary]);

  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(`lumiere_sort_${n}`) || '{}');
      setSortOrders(saved);
    } catch {
      /* ignore */
    }
  }, [n]);
  const onSort = (id: string, order: string[]) => {
    setSortOrders((s) => {
      const next = { ...s, [id]: order };
      sessionStorage.setItem(`lumiere_sort_${n}`, JSON.stringify(next));
      return next;
    });
  };

  if (err)
    return (
      <div className="stack">
        <div className="alert error">{err}</div>
        <Link className="btn" to="/">← Volver al panel</Link>
      </div>
    );
  if (!data) return <div className="spinner" />;

  const c = data.content;
  const status = data.status;
  const sortables = (c.challenge as ChallengeBlock[]).filter((b): b is Extract<ChallengeBlock, { type: 'sortable' }> => b.type === 'sortable');
  const t = state.timer;
  const timerBlock =
    t.status === 'idle' ? 'La misión todavía no ha comenzado.' :
    t.status === 'paused' ? 'La misión está en pausa: no se pueden enviar entregas ahora.' :
    t.status === 'finished' ? 'La operación ha finalizado.' :
    remaining <= 0 ? 'Tiempo agotado. Espera a que el centro de mando conceda tiempo extra.' : null;
  const gateBlock = !data.gateOpen ? 'El expediente final se podrá entregar cuando las misiones 1 a 6 estén aprobadas.' : null;
  const canSubmit = status === 'available' || status === 'in_progress' || status === 'rejected';
  const mm = Math.floor(remaining / 60000);

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <Link to="/" className="btn sm ghost">← Panel</Link>
        <span className="small muted">⏱ {t.status === 'running' ? `${mm} min restantes` : t.status === 'paused' ? 'En pausa' : ''}</span>
      </div>

      <section className="panel corners stack">
        <div className="mission-hero">
          <div className="mission-num">{status === 'approved' ? c.letter : c.number}</div>
          <div>
            <p className="eyebrow">Misión {c.number} de 7 · {c.theme}</p>
            <h1 style={{ margin: 0 }}>{c.name}</h1>
            <StatusBadge status={status} />
          </div>
        </div>
        <p className="narrative">{c.narrative}</p>
        <div className="meta-grid">
          <div className="meta"><b>Zona del QR</b>{c.zone}</div>
          <div className="meta"><b>Recompensa</b>{status === 'approved' ? c.reward : 'Una letra de la palabra final (se revela al aprobar).'}</div>
        </div>
      </section>

      <section className="panel">
        <AudioPlayer src={`/api/audio/${c.number}`} available={data.hasAudio} />
      </section>

      <section className="panel stack">
        <h2>Instrucciones</h2>
        <ol className="instructions">{c.instructions.map((i) => <li key={i}>{i}</li>)}</ol>
      </section>

      <section className="panel stack">
        <h2>La prueba</h2>
        <ChallengeBlocks blocks={c.challenge} sortOrders={sortOrders} onSort={onSort} />
      </section>

      <section className="panel corners stack">
        <h2>Entrega</h2>
        {status === 'approved' && (
          <div className="alert ok"><span className="alert-title">Misión aprobada</span>¡Letra <b>{c.letter}</b> recuperada! {c.reward}</div>
        )}
        {status === 'pending_review' && (
          <div className="alert warn"><span className="alert-title">Entrega pendiente de aprobación</span>El centro de mando está revisando vuestra entrega. No se puede modificar mientras tanto.</div>
        )}
        {status === 'rejected' && (
          <div className="alert error"><span className="alert-title">Entrega rechazada</span>{summary?.reviewComment ?? 'Revisad el comentario y volved a intentarlo.'}</div>
        )}
        {canSubmit && (
          <SubmissionForm
            key={data.submissions.length}
            mission={c.number}
            fields={c.fields}
            fileRequired={c.fileRequired}
            deliverable={c.deliverable}
            sortables={sortables}
            sortOrders={sortOrders}
            disabled={timerBlock ?? gateBlock}
            prefill={prefillFrom(c.fields, data.submissions[0])}
            onSent={() => { load(); refreshTeam(); }}
          />
        )}
      </section>

      {data.submissions.length > 0 && (
        <section className="stack">
          <h2>Historial de entregas</h2>
          {data.submissions.map((s) => <SubmissionView key={s.id} s={s} />)}
        </section>
      )}
    </div>
  );
}
