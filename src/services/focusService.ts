import { formatDateKey, recordSlipEvent } from '../engine/eloEngine';
import type {
  FocusGapMode,
  FocusSessionRecord,
  FocusSoundPreset,
  FocusTierPreset,
  UserState,
} from '../types';

export const FOCUS_TIER_PRESETS: readonly FocusTierPreset[] = [
  { id: '15_5', label: '15/5', focusMinutes: 15, breakMinutes: 5, subtitle: 'Quick Warm-Up' },
  { id: '25_5', label: '25/5', focusMinutes: 25, breakMinutes: 5, subtitle: 'Classic Sprint' },
  { id: '50_10', label: '50/10', focusMinutes: 50, breakMinutes: 10, subtitle: 'Deep Work' },
  { id: '90_20', label: '90/20', focusMinutes: 90, breakMinutes: 20, subtitle: 'Full Ultradian' },
] as const;

export const GAZE_LOCK_SECONDS = 30;
export const RESTLESS_WARMUP_SECONDS = 8 * 60; // First 8 minutes
export const GAP_MICRO_REST_SECONDS = 10;
export const DAILY_BOUT_CAP_MINUTES = 270; // 3 x 90m intense bouts = 4.5 hours
export const DAILY_INTENSE_BOUT_CAP = 3;
export const SWITCH_TAX_MINUTES_PER_SWITCH = 2.5;

/** Format MM:SS clock safely. */
export function formatFocusClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/** True during the first 8 minutes of an active focus sprint. */
export function isRestlessWarmup(elapsedSeconds: number): boolean {
  return elapsedSeconds >= 0 && elapsedSeconds < RESTLESS_WARMUP_SECONDS;
}

/** Estimate cognitive context-switching tax from page visibility departures. */
export function estimateAttentionSwitchTaxMinutes(tabSwitches: number): number {
  const safe = Math.max(0, Math.floor(tabSwitches));
  return Math.round(safe * SWITCH_TAX_MINUTES_PER_SWITCH * 10) / 10;
}

/** Pick randomized next gap-effect micro-rest delay in seconds. */
export function pickNextGapRestDelaySeconds(
  mode: FocusGapMode,
  rng: () => number = Math.random
): number | null {
  const r = Math.min(0.9999, Math.max(0, rng()));
  if (mode === 'skill') {
    // 2 to 3 minutes (120–180s) matching Huberman skill-learning replay cadence
    return Math.round(120 + r * 60);
  }
  if (mode === 'deep') {
    // 10 to 15 minutes (600–900s) for extended deep work blocks
    return Math.round(600 + r * 300);
  }
  return null;
}

/** Return the local YYYY-MM-DD key from an ISO timestamp. */
export function getSessionLocalDate(session: FocusSessionRecord): string {
  const d = new Date(session.completedAt);
  if (Number.isNaN(d.getTime())) return '';
  return formatDateKey(d);
}

export function isCompletedFocusSession(session: FocusSessionRecord): boolean {
  return session.status !== 'abandoned' && session.kind !== 'nsdr';
}

export interface DailyBoutCapStatus {
  todayMinutes: number;
  todayCompletedBouts: number;
  intense90Bouts: number;
  capReached: boolean;
  message: string | null;
}

/** Advise rest after 3 intense 90-min bouts or 4.5h total deliberate focus in a day. */
export function checkDailyBoutCap(
  sessions: FocusSessionRecord[],
  dateKey: string = formatDateKey()
): DailyBoutCapStatus {
  const todayCompleted = sessions.filter(
    (s) => isCompletedFocusSession(s) && getSessionLocalDate(s) === dateKey
  );
  const todayMinutes = todayCompleted.reduce((sum, s) => sum + s.durationMinutes, 0);
  const intense90Bouts = todayCompleted.filter((s) => s.durationMinutes >= 90).length;
  const capReached =
    intense90Bouts >= DAILY_INTENSE_BOUT_CAP || todayMinutes >= DAILY_BOUT_CAP_MINUTES;

  return {
    todayMinutes,
    todayCompletedBouts: todayCompleted.length,
    intense90Bouts,
    capReached,
    message: capReached
      ? 'You reached 3 intense bouts (4.5h) today. Deliberate-practice biology favors rest and consolidation over burnout.'
      : null,
  };
}

/** Build a clean FocusSessionRecord. */
export function createFocusRecord(params: {
  durationMinutes: number;
  breakMinutes?: number;
  intention: string;
  status: 'completed' | 'abandoned';
  kind?: 'focus' | 'nsdr';
  strictMode?: boolean;
  tabSwitches?: number;
  soundPreset?: FocusSoundPreset;
  gapMode?: FocusGapMode;
  resumeNote?: string;
  now?: Date;
}): FocusSessionRecord {
  const now = params.now ?? new Date();
  const switches = Math.max(0, Math.floor(Number.isFinite(params.tabSwitches) ? params.tabSwitches! : 0));
  const safeDuration = Number.isFinite(params.durationMinutes) ? params.durationMinutes : 1;
  return {
    id: `${params.kind === 'nsdr' ? 'nsdr' : 'focus'}-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
    completedAt: now.toISOString(),
    durationMinutes: Math.max(1, Math.round(safeDuration)),
    intention: params.intention.trim() || (params.kind === 'nsdr' ? 'NSDR Recovery' : 'Focused work block'),
    status: params.status,
    kind: params.kind ?? 'focus',
    breakMinutes: params.breakMinutes,
    strictMode: Boolean(params.strictMode),
    tabSwitches: switches,
    estimatedTaxMinutes: estimateAttentionSwitchTaxMinutes(switches),
    soundPreset: params.soundPreset ?? 'none',
    gapMode: params.gapMode ?? 'off',
    resumeNote: params.resumeNote?.trim() || undefined,
  };
}

/**
 * Integrate a completed or abandoned focus session into UserState and eloEngine:
 * - Completed focus blocks increment today's Producer Minutes (`today.deepFocusMinutes`).
 * - Abandoned strict-mode blocks record a Lock Bypass (-5.0 ELO, -4.0 Honor) honestly.
 * - NSDR sessions are saved to history without inflating Producer Minutes or penalties.
 */
export function applyFocusSessionToState(
  state: UserState,
  record: FocusSessionRecord
): UserState {
  if (state.focusSessions.some((s) => s.id === record.id)) {
    return state;
  }

  const nextSessions = [record, ...state.focusSessions].slice(0, 200);

  if (record.kind === 'nsdr') {
    return {
      ...state,
      focusSessions: nextSessions,
    };
  }

  if (record.status === 'abandoned') {
    if (record.strictMode) {
      const afterSlip = recordSlipEvent(state, {
        id: record.id,
        type: 'lockBypassCheat',
        trigger: `Strict focus exit: ${record.intention}`,
        timestamp: record.completedAt,
      });
      return {
        ...afterSlip,
        focusSessions: nextSessions,
      };
    }
    return {
      ...state,
      focusSessions: nextSessions,
    };
  }

  const todayKey = state.today.date;
  const sessionDate = getSessionLocalDate(record);
  const existingMinutesFromSessions = state.focusSessions
    .filter((s) => isCompletedFocusSession(s) && getSessionLocalDate(s) === todayKey)
    .reduce((sum, s) => sum + s.durationMinutes, 0);
  const currentDeepMinutes = state.today.deepFocusMinutes ?? existingMinutesFromSessions;
  const addMinutes = sessionDate === todayKey ? record.durationMinutes : 0;

  return {
    ...state,
    focusSessions: nextSessions,
    today: {
      ...state.today,
      deepFocusMinutes: currentDeepMinutes + addMinutes,
    },
  };
}

/** Save a frictionless resume note onto a completed session record. */
export function updateFocusResumeNote(
  sessions: FocusSessionRecord[],
  sessionId: string,
  note: string
): FocusSessionRecord[] {
  const trimmed = note.trim().slice(0, 240);
  return sessions.map((s) =>
    s.id === sessionId ? { ...s, resumeNote: trimmed || undefined } : s
  );
}

/** Retrieve the most recent saved resume note to start the next block smoothly. */
export function getLastResumeNote(sessions: FocusSessionRecord[]): string {
  for (const s of sessions) {
    if (s.resumeNote && s.resumeNote.trim()) {
      return s.resumeNote.trim();
    }
  }
  return '';
}

export interface FocusPortfolioStats {
  todayMinutes: number;
  todayCompleted: number;
  todayAbandoned: number;
  todayTabSwitches: number;
  totalCompleted: number;
  totalAbandoned: number;
  portfolioTiles: FocusSessionRecord[];
}

/** Compute Living Focus Portfolio summary (honest completed vs weathered marks). */
export function getFocusPortfolioStats(
  sessions: FocusSessionRecord[],
  dateKey: string = formatDateKey()
): FocusPortfolioStats {
  const focusOnly = sessions.filter((s) => s.kind !== 'nsdr');
  const todayList = focusOnly.filter((s) => getSessionLocalDate(s) === dateKey);
  const todayCompletedList = todayList.filter((s) => s.status !== 'abandoned');
  const todayAbandonedList = todayList.filter((s) => s.status === 'abandoned');

  return {
    todayMinutes: todayCompletedList.reduce((sum, s) => sum + s.durationMinutes, 0),
    todayCompleted: todayCompletedList.length,
    todayAbandoned: todayAbandonedList.length,
    todayTabSwitches: todayList.reduce((sum, s) => sum + (s.tabSwitches ?? 0), 0),
    totalCompleted: focusOnly.filter((s) => s.status !== 'abandoned').length,
    totalAbandoned: focusOnly.filter((s) => s.status === 'abandoned').length,
    portfolioTiles: focusOnly.slice(0, 28),
  };
}
