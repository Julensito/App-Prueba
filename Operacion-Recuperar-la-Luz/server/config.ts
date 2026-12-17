import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
/** Raíz del proyecto (funciona tanto con tsx como compilado en dist-server/server). */
export const ROOT = path.resolve(here, here.includes(`${path.sep}dist-server${path.sep}`) ? '../..' : '..');

function int(name: string, def: number): number {
  const v = process.env[name];
  const n = v ? Number.parseInt(v, 10) : NaN;
  return Number.isFinite(n) && n > 0 ? n : def;
}

export const config = {
  port: int('PORT', 3000),
  isProd: process.env.NODE_ENV === 'production',
  dataDir: path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data')),
  publicUrl: (process.env.PUBLIC_URL || '').replace(/\/+$/, ''),
  adminPassword: process.env.ADMIN_PASSWORD || '',
  adminPasswordHash: process.env.ADMIN_PASSWORD_HASH || '',
  maxUploadMb: int('MAX_UPLOAD_MB', 15),
  maxAudioMb: int('MAX_AUDIO_MB', 40),
  defaultDurationMin: int('DEFAULT_DURATION_MIN', 90),
  /** Carpeta de audios incluida en el repositorio (audio/mision-1.mp3 …). */
  repoAudioDir: path.join(ROOT, 'audio'),
  clientDist: path.join(ROOT, 'dist'),
  trustProxy: process.env.TRUST_PROXY ?? '1',
};

export const paths = {
  db: path.join(config.dataDir, 'lumiere.db'),
  uploads: path.join(config.dataDir, 'uploads'),
  audio: path.join(config.dataDir, 'audio'),
};
