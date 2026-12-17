import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import jsQR from 'jsqr';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ADMIN_PW = 'contraseña-de-prueba-larga';

export interface Server {
  url: string;
  dataDir: string;
  proc: ChildProcess;
  stop: () => Promise<void>;
  /** Borra la carpeta temporal de datos creada por startServer. */
  cleanup: () => void;
}

/** Arranca el servidor compilado (npm run build) en un puerto y carpeta de datos propios. */
export async function startServer(dataDir?: string, port = 3200 + Math.floor(Math.random() * 500)): Promise<Server> {
  const dir = dataDir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'lumiere-test-'));
  const ownDir = dir.startsWith(path.join(os.tmpdir(), 'lumiere-test-'));
  const proc = spawn(process.execPath, [path.join(ROOT, 'dist-server/server/index.js')], {
    env: { ...process.env, PORT: String(port), DATA_DIR: dir, ADMIN_PASSWORD: ADMIN_PW, NODE_ENV: 'test', PUBLIC_URL: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  proc.stdout!.on('data', (d) => (log += d));
  proc.stderr!.on('data', (d) => (log += d));
  const url = `http://localhost:${port}`;
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(url + '/healthz');
      if (r.ok) break;
    } catch {
      /* aún arrancando */
    }
    await new Promise((r) => setTimeout(r, 100));
    if (i === 99) throw new Error('El servidor no arrancó:\n' + log);
  }
  return {
    url,
    dataDir: dir,
    proc,
    stop: () =>
      new Promise((resolve) => {
        proc.once('exit', () => resolve());
        proc.kill();
      }),
    cleanup: () => {
      if (ownDir) fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

/** Cliente HTTP mínimo con su propia «cookie jar». */
export class Client {
  cookies = new Map<string, string>();
  constructor(public base: string) {}

  private cookieHeader() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  }

  async raw(p: string, init: RequestInit = {}, csrf = true) {
    const headers = new Headers(init.headers);
    if (csrf) headers.set('X-Lumiere', '1');
    if (this.cookies.size) headers.set('Cookie', this.cookieHeader());
    const res = await fetch(this.base + p, { ...init, headers, redirect: 'manual' });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const [k, ...v] = pair.split('=');
      const val = v.join('=');
      if (!val || /Expires=Thu, 01 Jan 1970/i.test(c)) this.cookies.delete(k);
      else this.cookies.set(k, val);
    }
    return res;
  }

  async json<T = any>(p: string, body?: unknown, method?: string): Promise<{ status: number; data: T }> {
    const res = await this.raw(p, {
      method: method ?? (body !== undefined ? 'POST' : 'GET'),
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    let data: any = null;
    try {
      data = await res.json();
    } catch {
      /* ignore */
    }
    return { status: res.status, data };
  }

  async submit(mission: number, answers: Record<string, string>, files: { name: string; type: string; data: Buffer }[] = []) {
    const form = new FormData();
    form.append('answers', JSON.stringify(answers));
    for (const f of files) form.append('files', new Blob([f.data], { type: f.type }), f.name);
    const res = await this.raw(`/api/team/missions/${mission}/submit`, { method: 'POST', body: form });
    return { status: res.status, data: (await res.json().catch(() => null)) as any };
  }
}

export function decodeQrPng(buf: Buffer): string | null {
  const png = PNG.sync.read(buf);
  const code = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
  return code?.data ?? null;
}

/** PNG real de 4x4 píxeles. */
export const TINY_PNG = (() => {
  const png = new PNG({ width: 4, height: 4 });
  png.data.fill(200);
  return PNG.sync.write(png);
})();

/** Respuestas completas válidas para cada misión. */
export function answersFor(mission: number): Record<string, string> {
  const fill = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, `respuesta ${id}`]));
  switch (mission) {
    case 1: return fill(['clasificacion', 'ruido', 'prompt']);
    case 2: return fill(['eleccion', 'errores', 'mejora']);
    case 3: return { ...fill(['problema', 'solucion']), 'sort:fases': '1. Investigación', 'sort:flujo': '1. Splash' };
    case 4: return fill(['registro', 'unico', 'consulta', 'error']);
    case 5: return { keyword: 'curso edición IA Valdeluz', sem_t1: 'Edita fotos con IA', sem_t2: 'Estudio PRISMA', sem_d: 'Reserva tu plaza', title: 'Curso IA | PRISMA', meta: 'Cursos de edición', geo: 'schema LocalBusiness' };
    case 6: return fill(['p1', 'p2', 'p3', 'kpi']);
    case 7: return { clave: '6', mensaje: 'LA LUZ VUELVE CUANDO EL CONOCIMIENTO SE COMPARTE', mapa: 'L, U, M, I, È, R, E' };
    default: return {};
  }
}
