import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { fileTypeFromBuffer } from 'file-type';
import { config, paths } from './config.js';
import { HttpError } from './util.js';
import type { IncomingFile } from './game.js';

const SUBMISSION_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  heic: 'image/heic',
  heif: 'image/heif',
  avif: 'image/avif',
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  odt: 'application/vnd.oasis.opendocument.text',
  odp: 'application/vnd.oasis.opendocument.presentation',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
};

const AUDIO_TYPES: Record<string, string> = {
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  mp4: 'audio/mp4',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  webm: 'audio/webm',
};

export const submissionUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 3, fields: 40, fieldSize: 20_000 },
});

export const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxAudioMb * 1024 * 1024, files: 1 },
});

function isPlainText(buf: Buffer): boolean {
  if (buf.includes(0)) return false;
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(buf);
    return true;
  } catch {
    return false;
  }
}

function safeOriginalName(name: string): string {
  // multer entrega el nombre como latin1; lo reinterpretamos como UTF-8
  let n = name;
  try {
    n = Buffer.from(name, 'latin1').toString('utf8');
  } catch {
    /* ignore */
  }
  return n.replace(/[\\/\u0000-\u001f]/g, '_').slice(0, 120) || 'archivo';
}

/**
 * Valida el CONTENIDO real del archivo (firma binaria), no la extensión ni el
 * tipo declarado por el navegador, y lo guarda con un nombre aleatorio.
 */
export async function storeSubmissionFiles(files: Express.Multer.File[]): Promise<IncomingFile[]> {
  const out: IncomingFile[] = [];
  for (const f of files) {
    if (!f.buffer?.length) throw new HttpError(400, `El archivo «${safeOriginalName(f.originalname)}» está vacío.`);
    const ft = await fileTypeFromBuffer(f.buffer);
    let ext: string;
    let mime: string;
    if (ft && SUBMISSION_TYPES[ft.ext]) {
      ext = ft.ext;
      mime = SUBMISSION_TYPES[ft.ext];
    } else if (!ft && /\.(txt|md)$/i.test(f.originalname) && isPlainText(f.buffer)) {
      ext = 'txt';
      mime = 'text/plain; charset=utf-8';
    } else {
      throw new HttpError(
        415,
        `Formato no permitido en «${safeOriginalName(f.originalname)}». Usa imagen (JPG, PNG, WEBP, HEIC), PDF, documento de Office/LibreOffice, texto o vídeo corto.`,
      );
    }
    const storedName = `${Date.now()}-${crypto.randomBytes(12).toString('hex')}.${ext}`;
    await fs.promises.writeFile(path.join(paths.uploads, storedName), f.buffer, { mode: 0o600 });
    out.push({ storedName, originalName: safeOriginalName(f.originalname), mime, size: f.size });
  }
  return out;
}

export function removeStored(files: IncomingFile[]) {
  for (const f of files) fs.rm(path.join(paths.uploads, f.storedName), { force: true }, () => {});
}

/* ---------- Audios de las misiones ---------- */

const AUDIO_EXTS = ['mp3', 'm4a', 'wav', 'ogg', 'webm'];

/**
 * Busca el audio de una misión. Prioridad:
 *  1. Audio subido desde el panel (DATA_DIR/audio/mision-N.ext)
 *  2. Audio incluido en el repositorio (audio/mision-N.ext)
 */
export function findMissionAudio(n: number): { file: string; source: 'panel' | 'repo' } | null {
  for (const [dir, source] of [
    [paths.audio, 'panel'],
    [config.repoAudioDir, 'repo'],
  ] as const) {
    for (const ext of AUDIO_EXTS) {
      const p = path.join(dir, `mision-${n}.${ext}`);
      if (fs.existsSync(p)) return { file: p, source };
    }
  }
  return null;
}

export async function storeMissionAudio(n: number, f: Express.Multer.File) {
  const ft = await fileTypeFromBuffer(f.buffer);
  if (!ft || !AUDIO_TYPES[ft.ext]) throw new HttpError(415, 'El archivo no es un audio válido (MP3, M4A, WAV, OGG).');
  const ext = ft.ext === 'mp4' ? 'm4a' : ft.ext;
  for (const e of AUDIO_EXTS) fs.rmSync(path.join(paths.audio, `mision-${n}.${e}`), { force: true });
  await fs.promises.writeFile(path.join(paths.audio, `mision-${n}.${ext}`), f.buffer);
}

export function deleteMissionAudio(n: number) {
  for (const e of AUDIO_EXTS) fs.rmSync(path.join(paths.audio, `mision-${n}.${e}`), { force: true });
}
