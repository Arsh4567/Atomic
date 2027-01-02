import { formatDateKey, recordSlipEvent } from '../engine/eloEngine';
import type { FocusSessionRecord, UserState } from '../types';

function getSessionLocalDate(session: FocusSessionRecord): string {
  const d = new Date(session.completedAt);
  if (Number.isNaN(d.getTime())) return '';
  return formatDateKey(d);
}

function isCompletedFocusSession(session: FocusSessionRecord): boolean {
  return session.status !== 'abandoned' && session.kind !== 'nsdr';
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
