import fs from 'node:fs';
import path from 'node:path';
import { db, logEvent } from './db.js';
import { paths } from './config.js';
import { MISSIONS, getMission } from './content/missions.js';
import { getTimer, timerAction } from './timer.js';
import { HttpError, normalizeCode, normalizeMissionToken } from './util.js';
import {
  FINAL_WORD,
  MISSION_COUNT,
  type MissionStatus,
  type MissionSummary,
  type SubmissionInfo,
  type TeamState,
} from '../shared/types.js';

interface TeamRow {
  id: number;
  name: string;
  access_code: string;
  final_solved_at: number | null;
  final_attempts: number;
  created_at: number;
}
interface TeamMissionRow {
  team_id: number;
  mission: number;
  status: MissionStatus;
  unlocked_at: number | null;
  started_at: number | null;
  approved_at: number | null;
  review_comment: string | null;
  updated_at: number;
}
interface SubmissionRow {
  id: number;
  team_id: number;
  mission: number;
  answers: string;
  status: SubmissionInfo['status'];
  comment: string | null;
  created_at: number;
  reviewed_at: number | null;
}
interface FileRow {
  id: number;
  submission_id: number;
  stored_name: string;
  original_name: string;
  mime: string;
  size: number;
}

export function getTeam(id: number): TeamRow {
  const t = db.prepare('SELECT * FROM teams WHERE id = ?').get(id) as TeamRow | undefined;
  if (!t) throw new HttpError(404, 'Equipo no encontrado.');
  return t;
}

export function listTeams(): TeamRow[] {
  return db.prepare('SELECT * FROM teams ORDER BY id').all() as TeamRow[];
}

export function findTeamByCode(code: string): TeamRow | undefined {
  const c = normalizeCode(code);
  if (!c) return undefined;
  return db.prepare('SELECT * FROM teams WHERE access_code = ?').get(c) as TeamRow | undefined;
}

function teamMissionRows(teamId: number): Map<number, TeamMissionRow> {
  const rows = db.prepare('SELECT * FROM team_missions WHERE team_id = ?').all(teamId) as TeamMissionRow[];
  return new Map(rows.map((r) => [r.mission, r]));
}

export function missionStatus(teamId: number, mission: number): MissionStatus {
  const r = db.prepare('SELECT status FROM team_missions WHERE team_id = ? AND mission = ?').get(teamId, mission) as
    | { status: MissionStatus }
    | undefined;
  return r?.status ?? 'locked';
}

function setMissionStatus(teamId: number, mission: number, status: MissionStatus, extra: Partial<TeamMissionRow> = {}) {
  const now = Date.now();
  db.prepare(
    `INSERT INTO team_missions (team_id, mission, status, unlocked_at, started_at, approved_at, review_comment, updated_at)
     VALUES (@team_id, @mission, @status, @unlocked_at, @started_at, @approved_at, @review_comment, @updated_at)
     ON CONFLICT(team_id, mission) DO UPDATE SET
       status = excluded.status,
       unlocked_at = COALESCE(team_missions.unlocked_at, excluded.unlocked_at),
       started_at = COALESCE(team_missions.started_at, excluded.started_at),
       approved_at = excluded.approved_at,
       review_comment = excluded.review_comment,
       updated_at = excluded.updated_at`,
  ).run({
    team_id: teamId,
    mission,
    status,
    unlocked_at: extra.unlocked_at ?? null,
    started_at: extra.started_at ?? null,
    approved_at: extra.approved_at ?? null,
    review_comment: extra.review_comment ?? null,
    updated_at: now,
  });
}

export function approvedMissions(teamId: number): number[] {
  return (
    db.prepare("SELECT mission FROM team_missions WHERE team_id = ? AND status = 'approved' ORDER BY mission").all(teamId) as {
      mission: number;
    }[]
  ).map((r) => r.mission);
}

export function previousMissionsApproved(teamId: number): boolean {
  const a = new Set(approvedMissions(teamId));
  for (let n = 1; n < MISSION_COUNT; n++) if (!a.has(n)) return false;
  return true;
}

export function getTeamState(teamId: number): TeamState {
  const team = getTeam(teamId);
  const rows = teamMissionRows(teamId);
  const missions: MissionSummary[] = MISSIONS.map((m) => {
    const r = rows.get(m.number);
    const status: MissionStatus = r?.status ?? 'locked';
    const unlocked = status !== 'locked';
    return {
      number: m.number,
      status,
      name: unlocked ? m.name : null,
      theme: unlocked ? m.theme : null,
      zone: unlocked ? m.zone : null,
      zoneHint: m.zoneHint,
      letter: status === 'approved' ? m.letter : null,
      reviewComment: status === 'rejected' ? r?.review_comment ?? null : null,
    };
  });
  const word = MISSIONS.map((m) => (rows.get(m.number)?.status === 'approved' ? m.letter : null));
  const approvedCount = word.filter(Boolean).length;
  return {
    team: { id: team.id, name: team.name, finalSolvedAt: team.final_solved_at },
    timer: getTimer(),
    missions,
    word,
    approvedCount,
    canEnterFinal: approvedCount === MISSION_COUNT && !team.final_solved_at,
    finalSolved: !!team.final_solved_at,
  };
}

/** Desbloqueo mediante el identificador del QR. Nunca por número de misión. */
export function unlockByToken(teamId: number, rawToken: string): number {
  let token = String(rawToken || '').trim();
  // el QR contiene una URL https://…/m/<TOKEN>; aceptamos también el código impreso
  const m = token.match(/\/m\/([A-Za-z0-9-]+)\/?(?:[?#].*)?$/);
  if (m) token = m[1];
  const norm = normalizeMissionToken(token);
  if (norm.length < 13) throw new HttpError(400, 'Código de misión no válido.');
  const row = db.prepare('SELECT mission FROM mission_tokens WHERE token = ?').get(norm) as { mission: number } | undefined;
  if (!row) {
    logEvent('unlock:fail', teamId, norm.slice(0, 20));
    throw new HttpError(404, 'Código no reconocido. Este QR no pertenece a la Operación Recuperar la Luz.');
  }
  const current = missionStatus(teamId, row.mission);
  if (current === 'locked') {
    setMissionStatus(teamId, row.mission, 'available', { unlocked_at: Date.now() });
    logEvent('unlock', teamId, String(row.mission));
  }
  return row.mission;
}

/** El equipo abre una misión desbloqueada: pasa a «En curso». */
export function openMission(teamId: number, mission: number) {
  const st = missionStatus(teamId, mission);
  if (st === 'locked') throw new HttpError(403, 'Misión bloqueada. Escanea su código QR para desbloquearla.');
  if (st === 'available') {
    const t = getTimer();
    if (t.status === 'running' && !t.expired) {
      setMissionStatus(teamId, mission, 'in_progress', { started_at: Date.now() });
    }
  }
}

export function adminUnlock(teamId: number, mission: number) {
  getTeam(teamId);
  if (!getMission(mission)) throw new HttpError(404, 'Misión no encontrada.');
  if (missionStatus(teamId, mission) === 'locked') {
    setMissionStatus(teamId, mission, 'available', { unlocked_at: Date.now() });
    logEvent('unlock:admin', teamId, String(mission));
  }
}

function fileUrl(id: number) {
  return `/api/files/${id}`;
}

function toSubmissionInfo(r: SubmissionRow, teamName?: string): SubmissionInfo {
  const files = db.prepare('SELECT * FROM submission_files WHERE submission_id = ? ORDER BY id').all(r.id) as FileRow[];
  let answers: { label: string; value: string }[] = [];
  try {
    answers = JSON.parse(r.answers);
  } catch {
    /* ignore */
  }
  return {
    id: r.id,
    teamId: r.team_id,
    teamName,
    mission: r.mission,
    answers,
    status: r.status,
    comment: r.comment,
    createdAt: r.created_at,
    reviewedAt: r.reviewed_at,
    files: files.map((f) => ({ id: f.id, originalName: f.original_name, mime: f.mime, size: f.size, url: fileUrl(f.id) })),
  };
}

export function teamSubmissions(teamId: number, mission: number): SubmissionInfo[] {
  const rows = db
    .prepare('SELECT * FROM submissions WHERE team_id = ? AND mission = ? ORDER BY created_at DESC')
    .all(teamId, mission) as SubmissionRow[];
  return rows.map((r) => toSubmissionInfo(r));
}

export function allSubmissions(): SubmissionInfo[] {
  const names = new Map(listTeams().map((t) => [t.id, t.name]));
  const rows = db.prepare('SELECT * FROM submissions ORDER BY created_at DESC').all() as SubmissionRow[];
  return rows.map((r) => toSubmissionInfo(r, names.get(r.team_id)));
}

export interface IncomingFile {
  storedName: string;
  originalName: string;
  mime: string;
  size: number;
}

export function createSubmission(
  teamId: number,
  mission: number,
  rawAnswers: Record<string, string>,
  files: IncomingFile[],
): SubmissionInfo {
  const def = getMission(mission);
  if (!def) throw new HttpError(404, 'Misión no encontrada.');
  const st = missionStatus(teamId, mission);
  if (st === 'locked') throw new HttpError(403, 'Misión bloqueada.');
  if (st === 'pending_review' || st === 'submitted')
    throw new HttpError(409, 'Ya hay una entrega pendiente de revisión. No se puede modificar salvo que sea rechazada.');
  if (st === 'approved') throw new HttpError(409, 'Esta misión ya está aprobada.');
  if (mission === MISSION_COUNT && !previousMissionsApproved(teamId))
    throw new HttpError(403, 'El expediente final solo se puede entregar cuando las misiones 1 a 6 estén aprobadas.');

  const answers: { label: string; value: string }[] = [];
  for (const f of def.fields) {
    const value = String(rawAnswers[f.id] ?? '').trim().slice(0, 5000);
    if (f.required && !value) throw new HttpError(400, `Falta completar: «${f.label}».`);
    if (f.maxChars && [...value].length > f.maxChars)
      throw new HttpError(400, `«${f.label}» supera el máximo de ${f.maxChars} caracteres.`);
    answers.push({ label: f.label, value });
  }
  // listas ordenables (misión 3)
  for (const b of def.challenge) {
    if (b.type === 'sortable') {
      const v = String(rawAnswers['sort:' + b.id] ?? '').trim().slice(0, 3000);
      if (v) answers.unshift({ label: b.title.replace(/\s*\(desordenad[ao]s?\)/, '') + ' — orden propuesto', value: v });
    }
  }
  const extra = String(rawAnswers['comentario'] ?? '').trim().slice(0, 2000);
  if (extra) answers.push({ label: 'Comentario del equipo', value: extra });

  if (def.fileRequired && files.length === 0) throw new HttpError(400, 'Esta misión requiere adjuntar una fotografía o archivo.');

  const now = Date.now();
  const tx = db.transaction(() => {
    const info = db
      .prepare("INSERT INTO submissions (team_id, mission, answers, status, created_at) VALUES (?, ?, ?, 'pending_review', ?)")
      .run(teamId, mission, JSON.stringify(answers), now);
    const sid = Number(info.lastInsertRowid);
    const insF = db.prepare(
      'INSERT INTO submission_files (submission_id, stored_name, original_name, mime, size) VALUES (?, ?, ?, ?, ?)',
    );
    for (const f of files) insF.run(sid, f.storedName, f.originalName, f.mime, f.size);
    setMissionStatus(teamId, mission, 'pending_review');
    return sid;
  });
  const sid = tx();
  logEvent('submit', teamId, `${mission}#${sid}`);
  return toSubmissionInfo(db.prepare('SELECT * FROM submissions WHERE id = ?').get(sid) as SubmissionRow);
}

export function reviewSubmission(submissionId: number, decision: 'approve' | 'reject', comment: string) {
  const s = db.prepare('SELECT * FROM submissions WHERE id = ?').get(submissionId) as SubmissionRow | undefined;
  if (!s) throw new HttpError(404, 'Entrega no encontrada.');
  if (s.status !== 'pending_review') throw new HttpError(409, 'Esta entrega ya ha sido revisada.');
  const c = String(comment || '').trim().slice(0, 2000);
  if (decision === 'reject' && !c) throw new HttpError(400, 'Indica el motivo del rechazo para que el equipo pueda corregirlo.');
  if (decision === 'approve' && s.mission === MISSION_COUNT && !previousMissionsApproved(s.team_id))
    throw new HttpError(409, 'Aprueba antes las misiones 1 a 6 de este equipo.');
  const now = Date.now();
  db.transaction(() => {
    db.prepare('UPDATE submissions SET status = ?, comment = ?, reviewed_at = ? WHERE id = ?').run(
      decision === 'approve' ? 'approved' : 'rejected',
      c || null,
      now,
      submissionId,
    );
    if (decision === 'approve') setMissionStatus(s.team_id, s.mission, 'approved', { approved_at: now, review_comment: c || null });
    else setMissionStatus(s.team_id, s.mission, 'rejected', { review_comment: c });
  })();
  logEvent(decision, s.team_id, `${s.mission}#${submissionId}`);
}

/** Comparación de la palabra final: ignora mayúsculas/minúsculas pero exige el acento. */
export function normalizeFinalWord(input: string): string {
  return String(input || '')
    .normalize('NFC')
    .trim()
    .toLocaleUpperCase('fr-FR');
}

export function checkFinalWord(teamId: number, word: string): { ok: boolean; hint?: string } {
  const team = getTeam(teamId);
  if (team.final_solved_at) return { ok: true };
  if (approvedMissions(teamId).length < MISSION_COUNT)
    throw new HttpError(403, 'Todavía no podéis introducir la palabra final: faltan misiones por aprobar.');
  const w = normalizeFinalWord(word);
  if (!w) throw new HttpError(400, 'Escribe la palabra final.');
  db.prepare('UPDATE teams SET final_attempts = final_attempts + 1 WHERE id = ?').run(teamId);
  if (w === FINAL_WORD) {
    const now = Date.now();
    db.prepare('UPDATE teams SET final_solved_at = ? WHERE id = ?').run(now, teamId);
    logEvent('final:solved', teamId);
    // si todos los equipos han terminado, se detiene el contador
    const pending = (db.prepare('SELECT COUNT(*) AS c FROM teams WHERE final_solved_at IS NULL').get() as { c: number }).c;
    if (pending === 0 && getTimer().status === 'running') timerAction('finish');
    return { ok: true };
  }
  logEvent('final:fail', teamId, w.slice(0, 30));
  const stripped = w.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (stripped === 'LUMIERE') return { ok: false, hint: 'Casi… revisad el acento. ¿Hacia dónde mira?' };
  return { ok: false, hint: 'Palabra incorrecta. El sistema sigue a oscuras.' };
}

export function adminOverview() {
  const timer = getTimer();
  const teams = listTeams().map((t) => {
    const state = getTeamState(t.id);
    return {
      id: t.id,
      name: t.name,
      accessCode: t.access_code,
      finalSolvedAt: t.final_solved_at,
      finalAttempts: t.final_attempts,
      missions: state.missions.map((m) => ({ number: m.number, status: m.status })),
      word: state.word,
      approvedCount: state.approvedCount,
    };
  });
  const subs = db.prepare('SELECT status, COUNT(*) AS c FROM submissions GROUP BY status').all() as { status: string; c: number }[];
  const count = (s: string) => subs.find((x) => x.status === s)?.c ?? 0;
  const unlocked = (db.prepare("SELECT COUNT(*) AS c FROM team_missions WHERE status != 'locked'").get() as { c: number }).c;
  const totalSlots = teams.length * MISSION_COUNT;
  const approved = teams.reduce((a, t) => a + t.approvedCount, 0);
  return {
    timer,
    teams,
    stats: {
      unlocked,
      submitted: count('pending_review') + count('approved') + count('rejected'),
      pending: count('pending_review'),
      approved: count('approved'),
      rejected: count('rejected'),
      progress: totalSlots ? approved / totalSlots : 0,
    },
    events: db.prepare('SELECT * FROM events ORDER BY id DESC LIMIT 40').all(),
  };
}

export function getFile(fileId: number): (FileRow & { team_id: number }) | undefined {
  return db
    .prepare(
      'SELECT f.*, s.team_id FROM submission_files f JOIN submissions s ON s.id = f.submission_id WHERE f.id = ?',
    )
    .get(fileId) as (FileRow & { team_id: number }) | undefined;
}

export function filePath(storedName: string) {
  // los nombres guardados son aleatorios; basename evita cualquier recorrido de rutas
  return path.join(paths.uploads, path.basename(storedName));
}

/** Reinicia la actividad conservando equipos, códigos de equipo y QR (ya impresos). */
export function resetActivity() {
  const files = db.prepare('SELECT stored_name FROM submission_files').all() as { stored_name: string }[];
  db.transaction(() => {
    db.prepare('DELETE FROM submission_files').run();
    db.prepare('DELETE FROM submissions').run();
    db.prepare('DELETE FROM team_missions').run();
    db.prepare('DELETE FROM events').run();
    db.prepare('UPDATE teams SET final_solved_at = NULL, final_attempts = 0').run();
  })();
  for (const f of files) fs.rm(filePath(f.stored_name), { force: true }, () => {});
  logEvent('reset', null);
}
