import type { MissionStatus, SubmissionInfo, TimerState } from '../../../shared/types';

export interface AdminTeam {
  id: number;
  name: string;
  accessCode: string;
  finalSolvedAt: number | null;
  finalAttempts: number;
  missions: { number: number; status: MissionStatus }[];
  word: (string | null)[];
  approvedCount: number;
}

export interface Overview {
  timer: TimerState;
  teams: AdminTeam[];
  stats: { unlocked: number; submitted: number; pending: number; approved: number; rejected: number; progress: number };
  events: { id: number; at: number; team_id: number | null; kind: string; detail: string | null }[];
  submissions: SubmissionInfo[];
}

export interface AdminMission {
  number: number;
  letter: string;
  name: string;
  theme: string;
  zone: string;
  adminGuide: string[];
  fileRequired: boolean;
  manualCode: string;
  qrUrl: string;
  audio: { source: 'panel' | 'repo'; file: string } | null;
}
