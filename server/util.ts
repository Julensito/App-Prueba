import crypto from 'node:crypto';

/** Alfabeto sin caracteres ambiguos (sin 0/O, 1/I/L). */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function randomCode(len: number): string {
  let out = '';
  for (let i = 0; i < len; i++) out += ALPHABET[crypto.randomInt(ALPHABET.length)];
  return out;
}

/**
 * Normaliza un código introducido a mano: mayúsculas, sin espacios ni guiones.
 * O y 0 no existen en el alfabeto: si alguien los escribe, casi seguro quería una Q.
 */
export function normalizeCode(s: string): string {
  return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/[O0]/g, 'Q');
}

/** Igual que normalizeCode, pero respetando el prefijo LMR de los tokens de misión. */
export function normalizeMissionToken(s: string): string {
  const raw = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const body = raw.startsWith('LMR') ? raw.slice(3) : raw;
  return 'LMR' + body.replace(/[O0]/g, 'Q');
}

export function sha256(s: string): string {
  return crypto.createHash('sha256').update(s).digest('hex');
}

export function newSessionToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

/** Agrupa un token de misión para mostrarlo: LMR-ABCD-EFGH-JKMN */
export function formatMissionToken(t: string): string {
  const body = t.replace(/^LMR/, '');
  return 'LMR-' + (body.match(/.{1,4}/g) || []).join('-');
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
