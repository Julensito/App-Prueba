import { getSetting, setSetting, logEvent } from './db.js';
import { config } from './config.js';
import type { TimerState } from '../shared/types.js';
import { HttpError } from './util.js';

type StoredTimer = Omit<TimerState, 'remainingMs' | 'expired' | 'serverNow'>;

const KEY = 'timer';

function defaults(): StoredTimer {
  return {
    status: 'idle',
    durationMs: config.defaultDurationMin * 60_000,
    extraMs: 0,
    startedAt: null,
    pausedAt: null,
    pausedTotalMs: 0,
    finishedAt: null,
  };
}

function load(): StoredTimer {
  return { ...defaults(), ...getSetting<Partial<StoredTimer>>(KEY, {}) };
}

/** El tiempo restante se calcula siempre a partir de marcas de tiempo guardadas en el servidor. */
export function computeTimer(t: StoredTimer = load(), now = Date.now()): TimerState {
  let elapsed = 0;
  if (t.startedAt != null) {
    const end = t.status === 'paused' && t.pausedAt ? t.pausedAt : t.status === 'finished' && t.finishedAt ? t.finishedAt : now;
    elapsed = Math.max(0, end - t.startedAt - t.pausedTotalMs);
  }
  const total = t.durationMs + t.extraMs;
  const remainingMs = t.status === 'idle' ? total : Math.max(0, total - elapsed);
  return {
    ...t,
    remainingMs,
    expired: t.status !== 'idle' && t.status !== 'finished' && remainingMs <= 0,
    serverNow: now,
  };
}

export function getTimer(): TimerState {
  return computeTimer();
}

/** ¿Pueden los equipos jugar ahora mismo (escanear, entregar, escribir la palabra)? */
export function assertPlayable() {
  const t = getTimer();
  if (t.status === 'idle') throw new HttpError(409, 'La misión todavía no ha comenzado. Espera la señal del centro de mando.');
  if (t.status === 'paused') throw new HttpError(409, 'La misión está en pausa.');
  if (t.status === 'finished') throw new HttpError(409, 'La misión ha terminado.');
  if (t.expired) throw new HttpError(409, 'Tiempo agotado. Solo el centro de mando puede conceder tiempo extra.');
}

export function timerAction(action: string, minutes?: number): TimerState {
  const t = load();
  const now = Date.now();
  switch (action) {
    case 'start':
      if (t.status !== 'idle') throw new HttpError(409, 'La misión ya se ha iniciado. Reinicia la actividad para empezar de cero.');
      t.status = 'running';
      t.startedAt = now;
      t.pausedTotalMs = 0;
      t.pausedAt = null;
      break;
    case 'pause':
      if (t.status !== 'running') throw new HttpError(409, 'El contador no está en marcha.');
      t.status = 'paused';
      t.pausedAt = now;
      break;
    case 'resume':
      if (t.status !== 'paused' || t.pausedAt == null) throw new HttpError(409, 'El contador no está en pausa.');
      t.pausedTotalMs += now - t.pausedAt;
      t.pausedAt = null;
      t.status = 'running';
      break;
    case 'addTime': {
      const m = Number(minutes);
      if (!Number.isFinite(m) || m === 0 || Math.abs(m) > 600) throw new HttpError(400, 'Minutos no válidos.');
      t.extraMs += Math.round(m * 60_000);
      if (t.status === 'finished') {
        // reabrir una misión finalizada
        if (t.finishedAt && t.startedAt) t.pausedTotalMs += now - t.finishedAt;
        t.finishedAt = null;
        t.status = 'running';
      }
      break;
    }
    case 'setDuration': {
      const m = Number(minutes);
      if (!Number.isFinite(m) || m < 1 || m > 1440) throw new HttpError(400, 'Duración no válida (1–1440 minutos).');
      if (t.status !== 'idle') throw new HttpError(409, 'Solo se puede cambiar la duración antes de iniciar. Usa «Añadir tiempo».');
      t.durationMs = Math.round(m * 60_000);
      break;
    }
    case 'finish':
      if (t.status === 'idle' || t.status === 'finished') throw new HttpError(409, 'La misión no está activa.');
      if (t.status === 'paused' && t.pausedAt) {
        t.pausedTotalMs += now - t.pausedAt;
        t.pausedAt = null;
      }
      t.status = 'finished';
      t.finishedAt = now;
      break;
    default:
      throw new HttpError(400, 'Acción desconocida.');
  }
  setSetting(KEY, t);
  logEvent('timer:' + action, null, minutes != null ? String(minutes) : undefined);
  return computeTimer(t, now);
}

export function resetTimer() {
  const prev = load();
  setSetting(KEY, { ...defaults(), durationMs: prev.durationMs });
}
