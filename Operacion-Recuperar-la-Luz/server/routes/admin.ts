import { Router, type Request } from 'express';
import { rateLimit } from 'express-rate-limit';
import {
  adminConfigState,
  createAdminSession,
  destroyAdminSession,
  isAdmin,
  requireAdmin,
  verifyAdminPassword,
} from '../auth.js';
import { db, logEvent } from '../db.js';
import { adminOverview, adminUnlock, allSubmissions, getTeam, resetActivity, reviewSubmission } from '../game.js';
import { MISSIONS, getMission } from '../content/missions.js';
import { resetTimer, timerAction } from '../timer.js';
import { audioUpload, deleteMissionAudio, findMissionAudio, storeMissionAudio } from '../uploads.js';
import { buildQrPdf, missionQrPng, missionQrUrl, missionTokens } from '../pdf.js';
import { HttpError, formatMissionToken, randomCode } from '../util.js';
import { config } from '../config.js';

export const adminRouter = Router();

const loginLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 8, standardHeaders: true, legacyHeaders: false,
  skipSuccessfulRequests: true, message: { error: 'Demasiados intentos fallidos. Espera 15 minutos.' } });

/** URL pública base para los QR: PUBLIC_URL o, si no existe, la de la petición. */
export function baseUrl(req: Request): string {
  if (config.publicUrl) return config.publicUrl;
  return `${req.protocol}://${req.get('host')}`;
}

adminRouter.get('/me', (req, res) => {
  res.json({ admin: isAdmin(req), config: adminConfigState() });
});

adminRouter.post('/login', loginLimiter, (req, res) => {
  const state = adminConfigState();
  if (state === 'missing') throw new HttpError(503, 'El administrador no está configurado. Define ADMIN_PASSWORD o ADMIN_PASSWORD_HASH en el servidor.');
  if (state === 'weak') throw new HttpError(503, 'ADMIN_PASSWORD es demasiado corta (mínimo 10 caracteres). Cámbiala en el servidor.');
  if (!verifyAdminPassword(String(req.body?.password ?? ''))) {
    logEvent('admin:login-fail', null);
    throw new HttpError(401, 'Contraseña incorrecta.');
  }
  createAdminSession(res);
  logEvent('admin:login', null);
  res.json({ ok: true });
});

adminRouter.post('/logout', (req, res) => {
  destroyAdminSession(req, res);
  res.json({ ok: true });
});

adminRouter.use(requireAdmin);

adminRouter.get('/overview', (_req, res) => {
  res.json({ ...adminOverview(), submissions: allSubmissions() });
});

adminRouter.get('/missions', (req, res) => {
  const tokens = missionTokens();
  const base = baseUrl(req);
  res.json({
    baseUrl: base,
    missions: MISSIONS.map((m) => {
      const audio = findMissionAudio(m.number);
      const token = tokens.get(m.number)!;
      return {
        number: m.number, letter: m.letter, name: m.name, theme: m.theme, zone: m.zone,
        adminGuide: m.adminGuide, fileRequired: m.fileRequired,
        manualCode: formatMissionToken(token), qrUrl: missionQrUrl(base, token),
        audio: audio ? { source: audio.source, file: audio.file.split(/[\\/]/).pop() } : null,
      };
    }),
  });
});

adminRouter.post('/timer', (req, res) => {
  res.json(timerAction(String(req.body?.action ?? ''), req.body?.minutes));
});

adminRouter.post('/reset', (req, res) => {
  if (req.body?.confirm !== 'REINICIAR') throw new HttpError(400, 'Escribe REINICIAR para confirmar.');
  resetActivity();
  resetTimer();
  res.json({ ok: true });
});

adminRouter.post('/submissions/:id/:decision', (req, res) => {
  const d = req.params.decision;
  if (d !== 'approve' && d !== 'reject') throw new HttpError(404, 'Acción no válida.');
  reviewSubmission(Number.parseInt(String(req.params.id), 10), d, String(req.body?.comment ?? ''));
  res.json({ ok: true });
});

adminRouter.post('/teams/:id/unlock/:n', (req, res) => {
  adminUnlock(Number.parseInt(String(req.params.id), 10), Number.parseInt(String(req.params.n), 10));
  res.json({ ok: true });
});

adminRouter.post('/teams', (req, res) => {
  const name = String(req.body?.name ?? '').trim().slice(0, 40);
  if (!name) throw new HttpError(400, 'Indica un nombre.');
  const info = db.prepare('INSERT INTO teams (name, access_code, created_at) VALUES (?, ?, ?)').run(name, randomCode(8), Date.now());
  res.json({ ok: true, id: Number(info.lastInsertRowid) });
});

adminRouter.put('/teams/:id', (req, res) => {
  const id = Number.parseInt(String(req.params.id), 10);
  getTeam(id);
  const name = String(req.body?.name ?? '').trim().slice(0, 40);
  if (!name) throw new HttpError(400, 'Indica un nombre.');
  db.prepare('UPDATE teams SET name = ? WHERE id = ?').run(name, id);
  res.json({ ok: true });
});

adminRouter.post('/teams/:id/regenerate-code', (req, res) => {
  const id = Number.parseInt(String(req.params.id), 10);
  getTeam(id);
  db.prepare('UPDATE teams SET access_code = ? WHERE id = ?').run(randomCode(8), id);
  db.prepare('DELETE FROM team_sessions WHERE team_id = ?').run(id); // expulsa sesiones antiguas
  res.json({ ok: true });
});

adminRouter.delete('/teams/:id', (req, res) => {
  const id = Number.parseInt(String(req.params.id), 10);
  getTeam(id);
  const subs = (db.prepare('SELECT COUNT(*) AS c FROM submissions WHERE team_id = ?').get(id) as { c: number }).c;
  if (subs > 0) throw new HttpError(409, 'Este equipo tiene entregas. Reinicia la actividad antes de eliminarlo.');
  db.prepare('DELETE FROM teams WHERE id = ?').run(id);
  res.json({ ok: true });
});

adminRouter.get('/qr.pdf', async (req, res) => {
  const theme = req.query.tema === 'claro' ? 'claro' : 'oscuro';
  const pdf = await buildQrPdf(baseUrl(req), theme);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="operacion-recuperar-la-luz-qr${theme === 'claro' ? '-claro' : ''}.pdf"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(pdf);
});

adminRouter.get('/qr/:n.png', async (req, res) => {
  const n = Number.parseInt(String(req.params.n), 10);
  if (!getMission(n)) throw new HttpError(404, 'Misión no encontrada.');
  const token = missionTokens().get(n)!;
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'no-store');
  res.send(await missionQrPng(missionQrUrl(baseUrl(req), token), 600));
});

adminRouter.post('/audio/:n', audioUpload.single('audio'), async (req, res) => {
  const n = Number.parseInt(String(req.params.n), 10);
  if (!getMission(n)) throw new HttpError(404, 'Misión no encontrada.');
  if (!req.file) throw new HttpError(400, 'Selecciona un archivo de audio.');
  await storeMissionAudio(n, req.file);
  logEvent('audio:upload', null, String(n));
  res.json({ ok: true });
});

adminRouter.delete('/audio/:n', (req, res) => {
  const n = Number.parseInt(String(req.params.n), 10);
  if (!getMission(n)) throw new HttpError(404, 'Misión no encontrada.');
  deleteMissionAudio(n);
  res.json({ ok: true });
});
