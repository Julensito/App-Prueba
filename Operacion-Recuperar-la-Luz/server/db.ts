import Database from 'better-sqlite3';
import fs from 'node:fs';
import { config, paths } from './config.js';
import { MISSION_COUNT } from '../shared/types.js';
import { randomCode } from './util.js';

fs.mkdirSync(config.dataDir, { recursive: true });
fs.mkdirSync(paths.uploads, { recursive: true });
fs.mkdirSync(paths.audio, { recursive: true });

export const db = new Database(paths.db);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');

db.exec(`
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS mission_tokens (
  mission INTEGER PRIMARY KEY,
  token TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS teams (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  access_code TEXT NOT NULL UNIQUE,
  final_solved_at INTEGER,
  final_attempts INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS team_sessions (
  token_hash TEXT PRIMARY KEY,
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS team_missions (
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  mission INTEGER NOT NULL,
  status TEXT NOT NULL,
  unlocked_at INTEGER,
  started_at INTEGER,
  approved_at INTEGER,
  review_comment TEXT,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (team_id, mission)
);
CREATE TABLE IF NOT EXISTS submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  mission INTEGER NOT NULL,
  answers TEXT NOT NULL,
  status TEXT NOT NULL,
  comment TEXT,
  created_at INTEGER NOT NULL,
  reviewed_at INTEGER
);
CREATE TABLE IF NOT EXISTS submission_files (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  submission_id INTEGER NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  stored_name TEXT NOT NULL,
  original_name TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  team_id INTEGER,
  kind TEXT NOT NULL,
  detail TEXT
);
`);

/** Inicialización idempotente: tokens de QR y dos equipos por defecto. */
function seed() {
  const insertToken = db.prepare('INSERT OR IGNORE INTO mission_tokens (mission, token) VALUES (?, ?)');
  for (let n = 1; n <= MISSION_COUNT; n++) insertToken.run(n, 'LMR' + randomCode(12));

  const count = (db.prepare('SELECT COUNT(*) AS c FROM teams').get() as { c: number }).c;
  if (count === 0) {
    const ins = db.prepare('INSERT INTO teams (name, access_code, created_at) VALUES (?, ?, ?)');
    ins.run('Equipo Aurora', randomCode(8), Date.now());
    ins.run('Equipo Nébula', randomCode(8), Date.now());
  }
}
seed();

export function logEvent(kind: string, teamId: number | null, detail?: string) {
  db.prepare('INSERT INTO events (at, team_id, kind, detail) VALUES (?, ?, ?, ?)').run(Date.now(), teamId, kind, detail ?? null);
}

export function getSetting<T>(key: string, def: T): T {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
  if (!row) return def;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return def;
  }
}

export function setSetting(key: string, value: unknown) {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(
    key,
    JSON.stringify(value),
  );
}
