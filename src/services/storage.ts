import { DEFAULT_HABITS_CATALOG, validateHabitsCatalogJson } from '../data/habitsCatalog';
import { catchUpMissedDays, createFreshState, formatDateKey, MAX_FREEZES, MAX_HONOR, MIN_HONOR } from '../engine/eloEngine';
import type { UserState } from '../types';

const STORAGE_KEY = 'elohabit.state.v1';

/**
 * Isolated storage layer designed for clean drop-in replacement with Supabase later.
 * All reads/writes go through this module.
 */
export function loadUserState(todayDate: string = formatDateKey()): UserState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createFreshState(DEFAULT_HABITS_CATALOG, todayDate);
    }
    const parsed = JSON.parse(raw) as unknown;
    const validated = validateUserStateObject(parsed);
    if (!validated.valid || !validated.state) {
      return createFreshState(DEFAULT_HABITS_CATALOG, todayDate);
    }
    const caughtUp = catchUpMissedDays(validated.state, todayDate);
    if (caughtUp !== validated.state) {
      saveUserState(caughtUp);
    }
    return caughtUp;
  } catch {
    return createFreshState(DEFAULT_HABITS_CATALOG, todayDate);
  }
}

export function saveUserState(state: UserState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in constrained environments
  }
}

export function clearUserState(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function exportUserStateJson(state: UserState): string {
  return JSON.stringify(state, null, 2);
}

export interface ImportSaveResult {
  valid: boolean;
  state?: UserState;
  error?: string;
}

export function importUserStateJson(rawJson: string): ImportSaveResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    return { valid: false, error: `Invalid JSON: ${err instanceof Error ? err.message : 'parse error'}` };
  }
  return validateUserStateObject(parsed);
}

function validateUserStateObject(raw: unknown): ImportSaveResult {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Save file must be a JSON object.' };
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.elo !== 'number' || !Number.isFinite(obj.elo)) {
    return { valid: false, error: 'Missing or invalid numeric "elo".' };
  }
  if (typeof obj.honor !== 'number' || !Number.isFinite(obj.honor)) {
    return { valid: false, error: 'Missing or invalid numeric "honor".' };
  }
  if (typeof obj.streak !== 'number' || !Number.isFinite(obj.streak)) {
    return { valid: false, error: 'Missing or invalid numeric "streak".' };
  }
  if (typeof obj.freezes !== 'number' || !Number.isFinite(obj.freezes)) {
    return { valid: false, error: 'Missing or invalid numeric "freezes".' };
  }
  if (!Array.isArray(obj.assignedHabitIds)) {
    return { valid: false, error: 'Missing "assignedHabitIds" array.' };
  }
  if (!obj.today || typeof obj.today !== 'object') {
    return { valid: false, error: 'Missing "today" log object.' };
  }

  let catalog = DEFAULT_HABITS_CATALOG;
  if (Array.isArray(obj.catalog) && obj.catalog.length >= 3) {
    const check = validateHabitsCatalogJson(JSON.stringify(obj.catalog));
    if (check.valid && check.habits) {
      catalog = check.habits;
    }
  }

  const todayRaw = obj.today as Record<string, unknown>;
  const todayDate = typeof todayRaw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(todayRaw.date)
    ? todayRaw.date
    : formatDateKey();

  const completedDeltas: Record<string, number> = {};
  if (todayRaw.completedDeltas && typeof todayRaw.completedDeltas === 'object') {
    for (const [k, v] of Object.entries(todayRaw.completedDeltas as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        completedDeltas[k] = v;
      }
    }
  }

  const validIds = new Set(catalog.map((h) => h.id));
  const assignedHabitIds = obj.assignedHabitIds
    .filter((id): id is string => typeof id === 'string' && validIds.has(id))
    .slice(0, 5);

  const safeAssigned = assignedHabitIds.length >= 3
    ? assignedHabitIds
    : catalog.slice(0, Math.min(4, catalog.length)).map((h) => h.id);

  const state: UserState = {
    version: 1,
    onboarded: Boolean(obj.onboarded),
    isWarmupDay: typeof obj.isWarmupDay === 'boolean' ? obj.isWarmupDay : false,
    simulatedHour:
      typeof obj.simulatedHour === 'number' && obj.simulatedHour >= 0 && obj.simulatedHour <= 23
        ? Math.floor(obj.simulatedHour)
        : null,
    primaryBottleneck: typeof obj.primaryBottleneck === 'string' ? obj.primaryBottleneck : '',
    onboardingSource:
      obj.onboardingSource === 'gemini' || obj.onboardingSource === 'local-fallback'
        ? obj.onboardingSource
        : null,
    onboardingAnswers:
      obj.onboardingAnswers && typeof obj.onboardingAnswers === 'object'
        ? (obj.onboardingAnswers as UserState['onboardingAnswers'])
        : null,
    elo: Math.round(obj.elo),
    startingElo: typeof obj.startingElo === 'number' && Number.isFinite(obj.startingElo)
      ? Math.round(obj.startingElo)
      : Math.round(obj.elo),
    honor: Math.min(MAX_HONOR, Math.max(MIN_HONOR, Math.round(obj.honor))),
    streak: Math.max(0, Math.round(obj.streak)),
    longestStreak:
      typeof obj.longestStreak === 'number' && Number.isFinite(obj.longestStreak)
        ? Math.max(0, Math.round(obj.longestStreak))
        : Math.max(0, Math.round(obj.streak)),
    freezes: Math.min(MAX_FREEZES, Math.max(0, Math.round(obj.freezes))),
    daysElapsed:
      typeof obj.daysElapsed === 'number' && Number.isFinite(obj.daysElapsed)
        ? Math.max(0, Math.round(obj.daysElapsed))
        : 0,
    assignedHabitIds: safeAssigned,
    today: {
      date: todayDate,
      completedDeltas,
      randomChallengeHabitId:
        typeof todayRaw.randomChallengeHabitId === 'string' ? todayRaw.randomChallengeHabitId : null,
      randomChallengeBonusDelta:
        typeof todayRaw.randomChallengeBonusDelta === 'number' ? todayRaw.randomChallengeBonusDelta : null,
      randomChallengeCompleted: Boolean(todayRaw.randomChallengeCompleted),
    },
    history: Array.isArray(obj.history) ? (obj.history as UserState['history']) : [],
    eloSeries:
      Array.isArray(obj.eloSeries) && obj.eloSeries.length > 0
        ? (obj.eloSeries as UserState['eloSeries'])
        : [{ date: todayDate, elo: Math.round(obj.elo), label: 'Start' }],
    catalog,
    lastActiveDate: typeof obj.lastActiveDate === 'string' ? obj.lastActiveDate : todayDate,
  };

  return { valid: true, state };
}
