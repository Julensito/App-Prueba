// Tipos compartidos entre servidor y cliente.

export type MissionStatus =
  | 'locked' // Bloqueada
  | 'available' // Disponible (QR escaneado)
  | 'in_progress' // En curso (el equipo ha abierto la misión)
  | 'submitted' // Entregada (la entrega se ha recibido)
  | 'pending_review' // Pendiente de revisión
  | 'approved' // Aprobada
  | 'rejected'; // Rechazada

export const STATUS_LABEL: Record<MissionStatus, string> = {
  locked: 'Bloqueada',
  available: 'Disponible',
  in_progress: 'En curso',
  submitted: 'Entregada',
  pending_review: 'Pendiente de revisión',
  approved: 'Aprobada',
  rejected: 'Rechazada',
};

export type TimerStatus = 'idle' | 'running' | 'paused' | 'finished';

export interface TimerState {
  status: TimerStatus;
  durationMs: number;
  extraMs: number;
  startedAt: number | null;
  pausedAt: number | null;
  pausedTotalMs: number;
  finishedAt: number | null;
  /** Calculado por el servidor en el momento de la respuesta. */
  remainingMs: number;
  expired: boolean;
  serverNow: number;
}

/** Bloques de contenido de una prueba (los pinta el cliente). */
export type ChallengeBlock =
  | { type: 'heading'; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'list'; ordered?: boolean; items: string[] }
  | { type: 'callout'; tone: 'info' | 'warning' | 'secret'; title?: string; text: string }
  | { type: 'table'; title: string; headers: string[]; rows: string[][] }
  | { type: 'fragments'; title: string; items: { code: string; text: string }[] }
  | { type: 'designProposals' }
  | { type: 'storeMock' }
  | { type: 'sortable'; id: string; title: string; items: string[] }
  | { type: 'cipher'; title: string; text: string };

export interface AnswerField {
  id: string;
  label: string;
  placeholder?: string;
  rows?: number;
  maxChars?: number;
  required?: boolean;
}

export interface MissionContent {
  number: number;
  letter: string;
  name: string;
  theme: string;
  zone: string;
  zoneHint: string;
  narrative: string;
  instructions: string[];
  challenge: ChallengeBlock[];
  fields: AnswerField[];
  deliverable: string;
  fileRequired: boolean;
  reward: string;
}

export interface MissionSummary {
  number: number;
  status: MissionStatus;
  name: string | null; // null mientras está bloqueada
  theme: string | null;
  zone: string | null;
  zoneHint: string;
  letter: string | null; // solo si está aprobada
  reviewComment: string | null;
}

export interface TeamState {
  team: { id: number; name: string; finalSolvedAt: number | null };
  timer: TimerState;
  missions: MissionSummary[];
  word: (string | null)[];
  approvedCount: number;
  canEnterFinal: boolean;
  finalSolved: boolean;
}

export interface SubmissionFileInfo {
  id: number;
  originalName: string;
  mime: string;
  size: number;
  url: string;
}

export interface SubmissionInfo {
  id: number;
  teamId: number;
  teamName?: string;
  mission: number;
  answers: { label: string; value: string }[];
  status: 'pending_review' | 'approved' | 'rejected';
  comment: string | null;
  createdAt: number;
  reviewedAt: number | null;
  files: SubmissionFileInfo[];
}

export const FINAL_WORD = 'LUMIÈRE';
export const MISSION_COUNT = 7;
