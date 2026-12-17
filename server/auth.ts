import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db } from './db.js';
import { config } from './config.js';
import { HttpError, newSessionToken, sha256 } from './util.js';

export const TEAM_COOKIE = 'lumiere_team';
export const ADMIN_COOKIE = 'lumiere_admin';
const ADMIN_SESSION_MS = 12 * 60 * 60 * 1000;
const TEAM_SESSION_MS = 7 * 24 * 60 * 60 * 1000;

/** Formato de hash: scrypt$N$r$p$salt_b64$hash_b64 (generado con `npm run hash-password`). */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const N = 16384, r = 8, p = 1;
  const hash = crypto.scryptSync(password, salt, 64, { N, r, p });
  return `scrypt$${N}$${r}$${p}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

function verifyScrypt(password: string, stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, N, r, p, saltB64, hashB64] = parts;
  const expected = Buffer.from(hashB64, 'base64');
  const actual = crypto.scryptSync(password, Buffer.from(saltB64, 'base64'), expected.length, {
    N: Number(N), r: Number(r), p: Number(p),
  });
  return crypto.timingSafeEqual(actual, expected);
}

export type AdminConfigState = 'ok' | 'missing' | 'weak';

export function adminConfigState(): AdminConfigState {
  if (config.adminPasswordHash) return config.adminPasswordHash.startsWith('scrypt$') ? 'ok' : 'missing';
  if (!config.adminPassword) return 'missing';
  if (config.adminPassword.length < 10) return 'weak';
  return 'ok';
}

export function verifyAdminPassword(password: string): boolean {
  if (typeof password !== 'string' || password.length === 0 || password.length > 200) return false;
  if (config.adminPasswordHash) return verifyScrypt(password, config.adminPasswordHash);
  if (adminConfigState() !== 'ok') return false;
  // comparación en tiempo constante
  const a = Buffer.from(sha256(password));
  const b = Buffer.from(sha256(config.adminPassword));
  return crypto.timingSafeEqual(a, b);
}

function cookieOpts(maxAge: number, sameSite: 'strict' | 'lax') {
  return { httpOnly: true, secure: config.isProd, sameSite, maxAge, path: '/' } as const;
}

export function createAdminSession(res: Response) {
  const token = newSessionToken();
  const now = Date.now();
  db.prepare('DELETE FROM admin_sessions WHERE expires_at < ?').run(now);
  db.prepare('INSERT INTO admin_sessions (token_hash, created_at, expires_at) VALUES (?, ?, ?)').run(sha256(token), now, now + ADMIN_SESSION_MS);
  res.cookie(ADMIN_COOKIE, token, cookieOpts(ADMIN_SESSION_MS, 'strict'));
}

export function destroyAdminSession(req: Request, res: Response) {
  const token = req.cookies?.[ADMIN_COOKIE];
  if (token) db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(sha256(token));
  res.clearCookie(ADMIN_COOKIE, { path: '/' });
}

export function isAdmin(req: Request): boolean {
  const token = req.cookies?.[ADMIN_COOKIE];
  if (!token || typeof token !== 'string') return false;
  const row = db.prepare('SELECT expires_at FROM admin_sessions WHERE token_hash = ?').get(sha256(token)) as { expires_at: number } | undefined;
  return !!row && row.expires_at > Date.now();
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!isAdmin(req)) return next(new HttpError(401, 'Acceso restringido al administrador.'));
  next();
}

export function createTeamSession(res: Response, teamId: number) {
  const token = newSessionToken();
  db.prepare('INSERT INTO team_sessions (token_hash, team_id, created_at) VALUES (?, ?, ?)').run(sha256(token), teamId, Date.now());
  res.cookie(TEAM_COOKIE, token, cookieOpts(TEAM_SESSION_MS, 'lax'));
}

export function destroyTeamSession(req: Request, res: Response) {
  const token = req.cookies?.[TEAM_COOKIE];
  if (token) db.prepare('DELETE FROM team_sessions WHERE token_hash = ?').run(sha256(token));
  res.clearCookie(TEAM_COOKIE, { path: '/' });
}

export function getTeamId(req: Request): number | null {
  const token = req.cookies?.[TEAM_COOKIE];
  if (!token || typeof token !== 'string') return null;
  const row = db.prepare('SELECT team_id FROM team_sessions WHERE token_hash = ?').get(sha256(token)) as { team_id: number } | undefined;
  return row?.team_id ?? null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      teamId?: number;
    }
  }
}

export function requireTeam(req: Request, _res: Response, next: NextFunction) {
  const id = getTeamId(req);
  if (!id) return next(new HttpError(401, 'Tu equipo no ha iniciado sesión.'));
  req.teamId = id;
  next();
}

/**
 * Protección CSRF: toda petición que modifica datos debe llevar la cabecera
 * X-Lumiere. Un sitio externo no puede añadirla sin una petición CORS previa
 * (que este servidor no autoriza).
 */
export function csrfGuard(req: Request, _res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('x-lumiere') !== '1') return next(new HttpError(403, 'Petición no permitida.'));
  next();
}
