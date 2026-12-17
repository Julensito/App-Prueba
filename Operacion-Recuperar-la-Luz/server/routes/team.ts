import { Router } from 'express';
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import { createTeamSession, destroyTeamSession, getTeamId, isAdmin, requireTeam } from '../auth.js';
import {
  checkFinalWord,
  createSubmission,
  findTeamByCode,
  getFile,
  filePath,
  getTeamState,
  listTeams,
  missionStatus,
  openMission,
  previousMissionsApproved,
  teamSubmissions,
  unlockByToken,
} from '../game.js';
import { getMission } from '../content/missions.js';
import { assertPlayable, getTimer } from '../timer.js';
import { removeStored, storeSubmissionFiles, submissionUpload, findMissionAudio } from '../uploads.js';
import { HttpError } from '../util.js';
import { logEvent } from '../db.js';

export const teamRouter = Router();

const loginLimiter = rateLimit({ windowMs: 5 * 60_000, limit: 15, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Demasiados intentos. Espera unos minutos.' } });
const unlockLimiter = rateLimit({ windowMs: 60_000, limit: 12, standardHeaders: true, legacyHeaders: false,
  keyGenerator: (req) => { const t = getTeamId(req); return t ? 'team:' + t : ipKeyGenerator(req.ip ?? ''); },
  message: { error: 'Demasiados intentos de código. Espera un minuto.' } });
const finalLimiter = rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Demasiados intentos. Espera un momento.' } });

const missionNumber = (v: unknown) => {
  v = String(v);
  const n = Number.parseInt(v as string, 10);
  if (!getMission(n)) throw new HttpError(404, 'Misión no encontrada.');
  return n;
};

teamRouter.get('/public/status', (_req, res) => {
  res.json({ timer: getTimer(), teams: listTeams().map((t) => ({ id: t.id, name: t.name })) });
});

teamRouter.post('/team/login', loginLimiter, (req, res) => {
  const team = findTeamByCode(String(req.body?.code ?? ''));
  if (!team) throw new HttpError(401, 'Código de equipo incorrecto.');
  createTeamSession(res, team.id);
  logEvent('login', team.id);
  res.json({ ok: true, team: { id: team.id, name: team.name } });
});

teamRouter.post('/team/logout', (req, res) => {
  destroyTeamSession(req, res);
  res.json({ ok: true });
});

teamRouter.get('/team/state', requireTeam, (req, res) => {
  res.json(getTeamState(req.teamId!));
});

teamRouter.post('/team/unlock', requireTeam, unlockLimiter, (req, res) => {
  assertPlayable();
  const mission = unlockByToken(req.teamId!, String(req.body?.token ?? ''));
  res.json({ ok: true, mission, name: getMission(mission)!.name });
});

teamRouter.get('/team/missions/:n', requireTeam, (req, res) => {
  const n = missionNumber(req.params.n);
  const teamId = req.teamId!;
  openMission(teamId, n);
  const def = getMission(n)!;
  const gateOpen = !def.gatedChallenge || previousMissionsApproved(teamId);
  const { adminGuide: _g, pdfFlavor: _p, gatedChallenge, ...content } = def;
  res.json({
    content: {
      ...content,
      letter: missionStatus(teamId, n) === 'approved' ? def.letter : '?',
      challenge: gateOpen && gatedChallenge ? gatedChallenge : def.challenge,
    },
    gateOpen,
    status: missionStatus(teamId, n),
    hasAudio: !!findMissionAudio(n),
    submissions: teamSubmissions(teamId, n),
  });
});

teamRouter.post(
  '/team/missions/:n/submit',
  requireTeam,
  (req, res, next) => {
    // comprobaciones baratas antes de recibir los archivos
    try {
      missionNumber(req.params.n);
      assertPlayable();
      next();
    } catch (e) {
      next(e);
    }
  },
  submissionUpload.array('files', 3),
  async (req, res) => {
    const n = missionNumber(req.params.n);
    let answers: Record<string, string> = {};
    try {
      answers = JSON.parse(String(req.body?.answers ?? '{}'));
      if (typeof answers !== 'object' || answers === null || Array.isArray(answers)) answers = {};
    } catch {
      throw new HttpError(400, 'Respuesta mal formada.');
    }
    const stored = await storeSubmissionFiles((req.files as Express.Multer.File[]) || []);
    try {
      const sub = createSubmission(req.teamId!, n, answers, stored);
      res.json({ ok: true, submission: sub });
    } catch (e) {
      removeStored(stored);
      throw e;
    }
  },
);

teamRouter.post('/team/final', requireTeam, finalLimiter, (req, res) => {
  assertPlayable();
  res.json(checkFinalWord(req.teamId!, String(req.body?.word ?? '')));
});

/** Audio de una misión: equipo con la misión desbloqueada, o administrador. */
teamRouter.get('/audio/:n', (req, res) => {
  const n = missionNumber(req.params.n);
  if (!isAdmin(req)) {
    const teamId = getTeamId(req);
    if (!teamId) throw new HttpError(401, 'No autorizado.');
    if (missionStatus(teamId, n) === 'locked') throw new HttpError(403, 'Misión bloqueada.');
  }
  const a = findMissionAudio(n);
  if (!a) throw new HttpError(404, 'Audio pendiente de incorporación.');
  res.setHeader('Cache-Control', 'private, no-cache');
  res.sendFile(a.file);
});

/** Archivos entregados: solo el equipo propietario o el administrador. */
teamRouter.get('/files/:id', (req, res) => {
  const f = getFile(Number.parseInt(String(req.params.id), 10));
  if (!f) throw new HttpError(404, 'Archivo no encontrado.');
  if (!isAdmin(req) && getTeamId(req) !== f.team_id) throw new HttpError(403, 'No tienes acceso a este archivo.');
  const inline = /^(image\/(jpeg|png|webp|gif|avif)|application\/pdf|video\/mp4|text\/plain)/.test(f.mime);
  res.setHeader('Content-Type', f.mime);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox");
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.setHeader(
    'Content-Disposition',
    `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.original_name)}`,
  );
  res.sendFile(filePath(f.stored_name));
});
