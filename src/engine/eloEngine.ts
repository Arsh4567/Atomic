import type {
  CircadianPreferences,
  DailyScoringV2Input,
  DailyScoringV2Result,
  DayHistoryEntry,
  FlowSurgeResult,
  Habit,
  InnModeState,
  LimbicFriction,
  MicroSuckTracker,
  SlipEventType,
  SlipLogEntry,
  UserState,
} from '../types';

export const PROVISIONAL_DAYS = 7;
export const PROVISIONAL_K = 32;
export const MAX_FREEZES = 5;
export const STARTING_FREEZES = 0;
export const STARTING_HONOR = 100;
export const MAX_HONOR = 100;
export const MIN_HONOR = 0;
export const HONOR_GAIN_CONSISTENT = 2;
export const HONOR_PENALTY_MISSED = 5;
export const FREEZE_STREAK_INTERVAL = 7;
export const RANDOM_CHALLENGE_BONUS_ELO = 3;

export const DEFAULT_CIRCADIAN_PREFS: CircadianPreferences = {
  wakeTime: '07:00',
  bedTime: '22:30',
  autoCircadian: false,
  themePreference: 'daylight',
  monkModeActive: false,
};

// ============================================================================
// Elo v2: Calibrated Anti-Addiction Behavioral Engine Constants
// ============================================================================
export const MAX_ACTIVE_HABITS = 6;
export const DEFAULT_DAILY_TARGET_FOR_SIX = 4;
export const ELO_FLOOR_V2 = 400;
export const DEFAULT_DAILY_CHALLENGE_ELO = 1100;

export const WEIGHT_HABITS_V2 = 0.65;
export const WEIGHT_DEEP_FOCUS_V2 = 0.20;
export const DEEP_FOCUS_MIN_MINUTES = 15;
export const WEIGHT_PER_URGE_SURFED = 0.05;
export const MAX_CREDITED_URGES_PER_DAY = 3;

export const MICRO_SUCK_FLAT_ELO_BONUS = 4;
export const MICRO_SUCK_GRADUATION_DAYS = 14;
export const MICRO_SUCK_LOW_RESISTANCE_THRESHOLD = 1;

export const HONEST_SLIP_WITH_CARGO_ELO = -1.5;
export const HONEST_SLIP_WITH_CARGO_HONOR = 0;
export const HONEST_SLIP_NO_CARGO_ELO = -3.0;
export const HONEST_SLIP_NO_CARGO_HONOR = -1.5;
export const LOCK_BYPASS_CHEAT_ELO = -5.0;
export const LOCK_BYPASS_CHEAT_HONOR = -4.0;

export const FLOW_SURGE_CHANCE = 0.22;
export const FLOW_SURGE_MULTIPLIER = 1.45;

export const MIN_HONOR_V2 = 10;
export const MAX_HONOR_V2 = 100;
export const HONOR_EMA_KEEP = 0.90;
export const HONOR_EMA_NEW = 0.10;
export const SHIELD_MISSED_DAY_LOSS_CAP = -5.0;

export const DEFAULT_INN_MODE: InnModeState = {
  active: false,
  startDate: null,
  endDate: null,
};

export const DEFAULT_MICRO_SUCK_TRACKER: MicroSuckTracker = {
  habitId: null,
  consecutiveLowResistanceDays: 0,
  lastRatedDate: null,
  lastResistance: null,
  graduationPrompted: false,
};

/** Format a Date object as local YYYY-MM-DD */
export function formatDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Parse a local YYYY-MM-DD string into a Date at local noon (DST-safe) */
export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

/** Add `days` to a YYYY-MM-DD date string */
export function addDays(dateKey: string, days: number): string {
  const dt = parseDateKey(dateKey);
  dt.setDate(dt.getDate() + days);
  return formatDateKey(dt);
}

/** Whole calendar days from `fromDate` to `toDate` (can be 0 or negative) */
export function diffCalendarDays(fromDate: string, toDate: string): number {
  const a = parseDateKey(fromDate);
  const b = parseDateKey(toDate);
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86_400_000);
}

/** Clamp a numeric value to [min, max] */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** True during the user's first 7 days (daysElapsed 0..6) */
export function isProvisional(daysElapsed: number): boolean {
  return daysElapsed < PROVISIONAL_DAYS;
}

/** Format Elo string with `?` while provisional */
export function formatEloDisplay(elo: number, daysElapsed: number): string {
  return isProvisional(daysElapsed) ? `${Math.round(elo)}?` : `${Math.round(elo)}`;
}

/**
 * Established K-Factor mapping (Day 8+, i.e. daysElapsed >= 7):
 *  90-100 Honor -> K = 22
 *  80-89 Honor  -> K = 20
 *  60-79 Honor  -> K = 15
 *  0-59 Honor   -> K = 10
 * Provisional (Days 1-7, i.e. daysElapsed < 7): locked K = 32.
 */
export function getKFactor(honor: number, daysElapsed: number): number {
  if (isProvisional(daysElapsed)) {
    return PROVISIONAL_K;
  }
  const h = clamp(Math.round(honor), MIN_HONOR, MAX_HONOR);
  if (h >= 90) return 22;
  if (h >= 80) return 20;
  if (h >= 60) return 15;
  return 10;
}

/** Pure Elo expected score: E = 1 / (1 + 10^((habitElo - userElo) / 400)) */
export function calculateExpectedScore(userElo: number, habitElo: number): number {
  return 1 / (1 + Math.pow(10, (habitElo - userElo) / 400));
}

/**
 * Pure Elo win delta on completing a habit (Actual = 1).
 * NO minimum +1 floor — returns exact Math.round(K * (1 - E)), which can be 0.
 */
export function calculateHabitEloGain(userElo: number, habitElo: number, kFactor: number): number {
  const expected = calculateExpectedScore(userElo, habitElo);
  return Math.round(kFactor * (1 - expected));
}

/** Pure check whether today counts as a Consistent Day (at least 1 assigned main habit completed). */
export function isTodayConsistent(state: UserState): boolean {
  const assignedSet = new Set(state.assignedHabitIds);
  return Object.keys(state.today.completedDeltas).some((id) => assignedSet.has(id));
}

/** Compute today's starting Elo before any today check-offs/random bonuses. */
export function getTodayStartElo(state: UserState): number {
  const habitDeltaSum = Object.values(state.today.completedDeltas).reduce((sum, d) => sum + d, 0);
  const randomDelta = state.today.randomChallengeCompleted ? (state.today.randomChallengeBonusDelta ?? 0) : 0;
  return state.elo - habitDeltaSum - randomDelta;
}

/** Returns the effective local hour (0-23), honoring any Developer Test Control override. */
export function getEffectiveHour(
  state: Pick<UserState, 'simulatedHour'>,
  nowDate?: Date
): number {
  if (typeof state.simulatedHour === 'number' && state.simulatedHour >= 0 && state.simulatedHour <= 23) {
    return state.simulatedHour;
  }
  return (nowDate ?? new Date()).getHours();
}

/**
 * Morning Cutoff Rule on Day 0:
 * If isWarmupDay === true AND local hour >= 12 (12:00 PM+),
 * any habit with timeWindow === "morning" is locked for today ("Starts Tomorrow").
 */
export function isHabitLockedForToday(
  state: Pick<UserState, 'isWarmupDay' | 'simulatedHour'>,
  habit: Pick<Habit, 'timeWindow'>,
  nowHour?: number
): boolean {
  if (!state.isWarmupDay) return false;
  if (habit.timeWindow !== 'morning') return false;
  const hour = typeof nowHour === 'number' ? nowHour : getEffectiveHour(state);
  return hour >= 12;
}

/**
 * Toggle completion of an assigned main habit today.
 * - Checking: computes pure Elo gain from current userElo vs habit.habitElo using active K,
 *   stores exact delta in today.completedDeltas[habitId], adds delta to state.elo.
 * - Unchecking: subtracts the EXACT stored delta and removes the entry so undo is mathematically exact.
 * - Morning habits locked on Day 0 after 12:00 PM cannot be checked off.
 */
export function toggleMainHabit(state: UserState, habitId: string, nowHour?: number): UserState {
  if (!state.assignedHabitIds.includes(habitId)) {
    return state;
  }

  const alreadyCompleted = Object.prototype.hasOwnProperty.call(state.today.completedDeltas, habitId);
  if (alreadyCompleted) {
    const exactDelta = state.today.completedDeltas[habitId];
    const nextDeltas = { ...state.today.completedDeltas };
    delete nextDeltas[habitId];
    return {
      ...state,
      elo: state.elo - exactDelta,
      today: {
        ...state.today,
        completedDeltas: nextDeltas,
      },
    };
  }

  const habit = state.catalog.find((h) => h.id === habitId);
  if (!habit) {
    return state;
  }

  if (isHabitLockedForToday(state, habit, nowHour)) {
    return state;
  }

  const k = getKFactor(state.honor, state.daysElapsed);
  const gain = calculateHabitEloGain(state.elo, habit.habitElo, k);

  return {
    ...state,
    elo: state.elo + gain,
    today: {
      ...state.today,
      completedDeltas: {
        ...state.today.completedDeltas,
        [habitId]: gain,
      },
    },
  };
}

/**
 * One-way, idempotent completion executed only after a habit's guided timer finishes.
 * Does NOT undo an already-completed habit on repeated calls.
 */
export function completeHabitSession(
  state: UserState,
  habitId: string,
  nowHour?: number
): { state: UserState; newlyCompleted: boolean; eloGain: number } {
  if (!state.assignedHabitIds.includes(habitId)) {
    return { state, newlyCompleted: false, eloGain: 0 };
  }
  if (Object.prototype.hasOwnProperty.call(state.today.completedDeltas, habitId)) {
    return { state, newlyCompleted: false, eloGain: 0 };
  }
  const habit = state.catalog.find((h) => h.id === habitId);
  if (!habit) {
    return { state, newlyCompleted: false, eloGain: 0 };
  }
  if (isHabitLockedForToday(state, habit, nowHour)) {
    return { state, newlyCompleted: false, eloGain: 0 };
  }
  const k = getKFactor(state.honor, state.daysElapsed);
  const gain = calculateHabitEloGain(state.elo, habit.habitElo, k);
  return {
    state: {
      ...state,
      elo: state.elo + gain,
      today: {
        ...state.today,
        completedDeltas: {
          ...state.today.completedDeltas,
          [habitId]: gain,
        },
      },
    },
    newlyCompleted: true,
    eloGain: gain,
  };
}

/**
 * Pick a random habit from catalog that is NOT in today's assigned main habits.
 * Optionally accepts an injected rng () => [0,1) for deterministic testing.
 */
export function rollRandomChallenge(
  state: UserState,
  rng: () => number = Math.random
): UserState {
  if (state.today.randomChallengeCompleted) {
    return state;
  }
  const assignedSet = new Set(state.assignedHabitIds);
  const candidates = state.catalog.filter(
    (h) => !assignedSet.has(h.id) && h.id !== state.today.randomChallengeHabitId
  );
  const pool = candidates.length > 0 ? candidates : state.catalog.filter((h) => !assignedSet.has(h.id));
  if (pool.length === 0) {
    return state;
  }
  const index = Math.floor(rng() * pool.length) % pool.length;
  const picked = pool[index];
  return {
    ...state,
    today: {
      ...state.today,
      randomChallengeHabitId: picked.id,
    },
  };
}

/**
 * Toggle completion of today's Random Challenge.
 * Grants flat +3 Bonus Elo (limit 1 per calendar day).
 * Reversing removes exact +3 Bonus Elo.
 * NEVER counts as a consistent day.
 */
export function toggleRandomChallenge(state: UserState): UserState {
  if (!state.today.randomChallengeHabitId) {
    return state;
  }

  if (state.today.randomChallengeCompleted) {
    const exactBonus = state.today.randomChallengeBonusDelta ?? RANDOM_CHALLENGE_BONUS_ELO;
    return {
      ...state,
      elo: state.elo - exactBonus,
      today: {
        ...state.today,
        randomChallengeCompleted: false,
        randomChallengeBonusDelta: null,
      },
    };
  }

  return {
    ...state,
    elo: state.elo + RANDOM_CHALLENGE_BONUS_ELO,
    today: {
      ...state.today,
      randomChallengeCompleted: true,
      randomChallengeBonusDelta: RANDOM_CHALLENGE_BONUS_ELO,
    },
  };
}

/**
 * Process a single midnight rollover for `state.today.date` and advance to `nextDate`.
 * Day 0 Zero-Penalty Warmup Rule (`isWarmupDay === true`):
 *  - NEVER spend a Freeze, NEVER drop Honor, NEVER penalize missed habits.
 *  - >= 1 completed main habit: streak -> 1, honor stays 100, daysElapsed -> +1, isWarmupDay -> false.
 *  - 0 completed main habits: streak -> 0, freezes untouched, honor stays 100, daysElapsed unchanged, isWarmupDay -> false.
 *
 * Day 1+ Standard Rules (`isWarmupDay === false`):
 *  - Consistent Day (>= 1 assigned main habit completed):
 *      streak += 1, honor = min(100, honor + 2)
 *      if streak % 7 === 0: freezes = min(5, freezes + 1)
 *  - Missed Day (0 assigned main habits completed, even if Random Challenge done):
 *      if freezes > 0: freezes -= 1, streak unchanged, honor unchanged, elo unchanged, log 'freeze'
 *      if freezes === 0: streak = 0, honor = max(0, honor - 5), elo unchanged, log 'missed'
 *  - Elo NEVER drops on a missed day.
 */
export function processDayRollover(state: UserState, nextDate?: string): UserState {
  const closedDate = state.today.date;
  const targetNextDate = nextDate ?? addDays(closedDate, 1);
  const kUsed = getKFactor(state.honor, state.daysElapsed);
  const eloStart = getTodayStartElo(state);
  const eloEnd = state.elo;
  const completedMainIds = Object.keys(state.today.completedDeltas).filter((id) =>
    state.assignedHabitIds.includes(id)
  );
  const consistent = completedMainIds.length > 0;

  let nextStreak = state.streak;
  let nextLongest = state.longestStreak;
  let nextHonor = state.honor;
  let nextFreezes = state.freezes;
  let nextDaysElapsed = state.daysElapsed;
  let freezeAwarded = false;
  let outcome: DayHistoryEntry['outcome'];

  if (state.isWarmupDay) {
    if (consistent) {
      outcome = 'consistent';
      nextStreak = Math.max(1, state.streak + 1);
      nextLongest = Math.max(nextLongest, nextStreak);
      nextHonor = clamp(Math.max(state.honor, STARTING_HONOR), MIN_HONOR, MAX_HONOR);
      nextDaysElapsed = state.daysElapsed + 1;
    } else {
      outcome = 'warmup';
      nextStreak = 0;
      nextHonor = clamp(Math.max(state.honor, STARTING_HONOR), MIN_HONOR, MAX_HONOR);
      // Freezes untouched (never spent on Day 0), daysElapsed stays unchanged so Day 1 begins cleanly
    }
  } else {
    if (consistent) {
      outcome = 'consistent';
      nextStreak += 1;
      nextLongest = Math.max(nextLongest, nextStreak);
      nextHonor = clamp(nextHonor + HONOR_GAIN_CONSISTENT, MIN_HONOR, MAX_HONOR);
      if (nextStreak % FREEZE_STREAK_INTERVAL === 0 && nextFreezes < MAX_FREEZES) {
        nextFreezes = clamp(nextFreezes + 1, 0, MAX_FREEZES);
        freezeAwarded = true;
      }
    } else if (nextFreezes > 0) {
      outcome = 'freeze';
      nextFreezes -= 1;
    } else {
      outcome = 'missed';
      nextStreak = 0;
      nextHonor = clamp(nextHonor - HONOR_PENALTY_MISSED, MIN_HONOR, MAX_HONOR);
    }
    nextDaysElapsed = state.daysElapsed + 1;
  }

  const entry: DayHistoryEntry = {
    date: closedDate,
    outcome,
    eloStart,
    eloEnd,
    eloDelta: eloEnd - eloStart,
    honorEnd: nextHonor,
    streakEnd: nextStreak,
    freezesEnd: nextFreezes,
    kFactorUsed: kUsed,
    completedHabitIds: completedMainIds,
    randomChallengeCompletedId: state.today.randomChallengeCompleted
      ? state.today.randomChallengeHabitId
      : null,
    freezeAwarded,
  };

  const nextHistory = [...state.history, entry];
  const nextSeries = [
    ...state.eloSeries,
    {
      date: closedDate,
      elo: eloEnd,
    },
  ];

  return {
    ...state,
    isWarmupDay: false,
    simulatedHour: null,
    honor: nextHonor,
    streak: nextStreak,
    longestStreak: nextLongest,
    freezes: nextFreezes,
    daysElapsed: nextDaysElapsed,
    history: nextHistory,
    eloSeries: nextSeries,
    lastActiveDate: targetNextDate,
    today: {
      date: targetNextDate,
      completedDeltas: {},
      randomChallengeHabitId: null,
      randomChallengeBonusDelta: null,
      randomChallengeCompleted: false,
    },
  };
}

/**
 * Catch up state across any multi-day gap between `state.today.date` and `currentDate`.
 * Processes EVERY missed calendar day in strict chronological order through `processDayRollover`.
 */
export function catchUpMissedDays(state: UserState, currentDate: string = formatDateKey()): UserState {
  if (!state.onboarded) {
    return {
      ...state,
      today: { ...state.today, date: currentDate },
      lastActiveDate: currentDate,
    };
  }

  const gap = diffCalendarDays(state.today.date, currentDate);
  if (gap <= 0) {
    return state;
  }

  // Cap pathological clock jumps at 365 days to avoid locking the main thread
  const safeGap = Math.min(gap, 365);
  let nextState = state;
  for (let i = 0; i < safeGap; i++) {
    const stepNextDate = i === safeGap - 1 ? currentDate : addDays(nextState.today.date, 1);
    nextState = applyDailyRolloverV2(nextState, stepNextDate);
  }
  return nextState;
}

/** Replace one assigned habit with another habit from the catalog. */
export function swapAssignedHabit(state: UserState, oldHabitId: string, newHabitId: string): UserState {
  if (oldHabitId === newHabitId) return state;
  if (!state.assignedHabitIds.includes(oldHabitId)) return state;
  if (state.assignedHabitIds.includes(newHabitId)) return state;
  const exists = state.catalog.some((h) => h.id === newHabitId);
  if (!exists) return state;

  // If the swapped-out habit was completed today, leave its already-earned Elo untouched
  // OR reverse? Reversing cleanly prevents farming Elo by swapping habits in one day.
  let nextState = state;
  if (Object.prototype.hasOwnProperty.call(nextState.today.completedDeltas, oldHabitId)) {
    const delta = nextState.today.completedDeltas[oldHabitId];
    const nextDeltas = { ...nextState.today.completedDeltas };
    delete nextDeltas[oldHabitId];
    nextState = {
      ...nextState,
      elo: nextState.elo - delta,
      today: {
        ...nextState.today,
        completedDeltas: nextDeltas,
      },
    };
  }

  return {
    ...nextState,
    assignedHabitIds: nextState.assignedHabitIds.map((id) => (id === oldHabitId ? newHabitId : id)),
  };
}

/** Add an extra catalog habit to assigned main habits (max 6 by default). */
export function addAssignedHabit(
  state: UserState,
  habitId: string,
  maxActive: number = MAX_ACTIVE_HABITS
): UserState {
  if (state.assignedHabitIds.length >= maxActive) return state;
  if (state.assignedHabitIds.includes(habitId)) return state;
  if (!state.catalog.some((h) => h.id === habitId)) return state;
  return {
    ...state,
    assignedHabitIds: [...state.assignedHabitIds, habitId],
  };
}

/** Remove an assigned main habit (min 3). */
export function removeAssignedHabit(state: UserState, habitId: string): UserState {
  if (state.assignedHabitIds.length <= 3) return state;
  if (!state.assignedHabitIds.includes(habitId)) return state;

  let nextState = state;
  if (Object.prototype.hasOwnProperty.call(nextState.today.completedDeltas, habitId)) {
    const delta = nextState.today.completedDeltas[habitId];
    const nextDeltas = { ...nextState.today.completedDeltas };
    delete nextDeltas[habitId];
    nextState = {
      ...nextState,
      elo: nextState.elo - delta,
      today: {
        ...nextState.today,
        completedDeltas: nextDeltas,
      },
    };
  }

  return {
    ...nextState,
    assignedHabitIds: nextState.assignedHabitIds.filter((id) => id !== habitId),
  };
}

/** Build a clean initial un-onboarded state. */
export function createFreshState(catalog: Habit[], todayDate: string = formatDateKey()): UserState {
  return {
    version: 2,
    schemaVersion: 2,
    onboarded: false,
    isWarmupDay: true,
    simulatedHour: null,
    primaryBottleneck: '',
    onboardingSource: null,
    onboardingAnswers: null,
    elo: 850,
    startingElo: 850,
    honor: STARTING_HONOR,
    streak: 0,
    longestStreak: 0,
    freezes: STARTING_FREEZES,
    daysElapsed: 0,
    assignedHabitIds: catalog.slice(0, 4).map((h) => h.id),
    today: {
      date: todayDate,
      completedDeltas: {},
      randomChallengeHabitId: null,
      randomChallengeBonusDelta: null,
      randomChallengeCompleted: false,
    },
    history: [],
    eloSeries: [{ date: todayDate, elo: 850, label: 'Start' }],
    catalog,
    lastActiveDate: todayDate,
    circadian: { ...DEFAULT_CIRCADIAN_PREFS },
    focusSessions: [],
    urgeLogs: [],
    voiceNotes: [],
    innMode: { ...DEFAULT_INN_MODE },
    akrasia: { rules: [], pendingQueue: [] },
    microSuckTracker: { ...DEFAULT_MICRO_SUCK_TRACKER },
    slipLogs: [],
    dailyTargetOverride: null,
  };
}

/** Build a seeded starter onboarded state (used for ?autostart=1 inspection/testing). */
export function createAutostartDemoState(catalog: Habit[], todayDate: string = formatDateKey()): UserState {
  const startIds = ['H001', 'H022', 'H044', 'H081'].filter((id) => catalog.some((h) => h.id === id));
  const fallbackIds = startIds.length >= 3 ? startIds : catalog.slice(0, 4).map((h) => h.id);
  return {
    version: 2,
    schemaVersion: 2,
    onboarded: true,
    isWarmupDay: false,
    simulatedHour: null,
    primaryBottleneck: 'Build steady mornings and protect your focus.',
    onboardingSource: 'local-fallback',
    onboardingAnswers: null,
    elo: 850,
    startingElo: 850,
    honor: STARTING_HONOR,
    streak: 0,
    longestStreak: 0,
    freezes: STARTING_FREEZES,
    daysElapsed: 0,
    assignedHabitIds: fallbackIds,
    today: {
      date: todayDate,
      completedDeltas: {},
      randomChallengeHabitId: null,
      randomChallengeBonusDelta: null,
      randomChallengeCompleted: false,
    },
    history: [],
    eloSeries: [{ date: todayDate, elo: 850, label: 'Start' }],
    catalog,
    lastActiveDate: todayDate,
    circadian: { ...DEFAULT_CIRCADIAN_PREFS },
    focusSessions: [],
    urgeLogs: [],
    voiceNotes: [],
    innMode: { ...DEFAULT_INN_MODE },
    akrasia: { rules: [], pendingQueue: [] },
    microSuckTracker: { ...DEFAULT_MICRO_SUCK_TRACKER },
    slipLogs: [],
    dailyTargetOverride: null,
  };
}

// ============================================================================
// Elo v2: Pure Mathematical Helpers & Calibrated Daily Scoring Engine
// ============================================================================

/** Round a finite number to 2 decimal places (prevents IEEE-754 drift). */
export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Deterministic FNV-1a 32-bit hash for reproducible string seeds. */
export function hashSeed(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Mulberry32 seeded PRNG returning floats in [0, 1). */
export function createSeededRng(seed: number | string): () => number {
  let state = (typeof seed === 'string' ? hashSeed(seed) : seed) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Huberman 4-of-6 Permission-to-Fail daily threshold.
 * - Defaults to 4 when tracking 6 active habits.
 * - Otherwise Math.max(1, Math.ceil(activeHabitCount * 0.67)).
 * - Respects an explicit positive override clamped to [1, activeHabitCount].
 */
export function getDailyTarget(
  activeHabitCount: number,
  explicitTarget?: number | null
): number {
  const safeActive = Math.max(1, Math.floor(Number.isFinite(activeHabitCount) ? activeHabitCount : 1));
  if (typeof explicitTarget === 'number' && Number.isFinite(explicitTarget) && explicitTarget > 0) {
    return clamp(Math.round(explicitTarget), 1, safeActive);
  }
  if (safeActive === MAX_ACTIVE_HABITS) {
    return DEFAULT_DAILY_TARGET_FOR_SIX;
  }
  return Math.max(1, Math.ceil(safeActive * 0.67));
}

/**
 * Calibrated Dynamic K-Factor (Elo v2):
 *  - elo < 1200  -> K = 28
 *  - elo < 1600  -> K = 22
 *  - elo >= 1600 -> K = 16
 */
export function getDynamicKFactorV2(elo: number): number {
  const safeElo = Number.isFinite(elo) ? elo : 850;
  if (safeElo < 1200) return 28;
  if (safeElo < 1600) return 22;
  return 16;
}

export interface CompositePerformanceResult {
  compositeScore: number;
  habitScore: number;
  focusScore: number;
  urgeScore: number;
  creditedHabits: number;
  creditedUrges: number;
  didFocus: boolean;
}

/**
 * Composite daily performance score strictly in [0.0, 1.0]:
 *  - Habits (capped at dailyTarget + 1 to discourage mindless box-stuffing): up to 0.65
 *  - Deep Focus Sprint (>= 15 min clean session): +0.20
 *  - Urges Surfed via Cognitive Pause (max 3/day): +0.05 each (max +0.15)
 */
export function calculateCompositePerformanceV2(params: {
  completedHabitCount: number;
  dailyTarget: number;
  focusMinutes?: number;
  urgesSurfed?: number;
}): CompositePerformanceResult {
  const safeTarget = Math.max(1, Math.floor(params.dailyTarget));
  const rawCompleted = Math.max(0, Math.floor(params.completedHabitCount || 0));
  const habitCap = safeTarget + 1;
  const creditedHabits = Math.min(rawCompleted, habitCap);
  const habitScore = round2(clamp((creditedHabits / habitCap) * WEIGHT_HABITS_V2, 0, WEIGHT_HABITS_V2));

  const focusMinutes = Math.max(0, Number.isFinite(params.focusMinutes) ? (params.focusMinutes ?? 0) : 0);
  const didFocus = focusMinutes >= DEEP_FOCUS_MIN_MINUTES;
  const focusScore = didFocus ? WEIGHT_DEEP_FOCUS_V2 : 0;

  const rawUrges = Math.max(0, Math.floor(params.urgesSurfed || 0));
  const creditedUrges = Math.min(MAX_CREDITED_URGES_PER_DAY, rawUrges);
  const urgeScore = round2(creditedUrges * WEIGHT_PER_URGE_SURFED);

  const compositeScore = round2(clamp(habitScore + focusScore + urgeScore, 0, 1));
  return {
    compositeScore,
    habitScore,
    focusScore,
    urgeScore,
    creditedHabits,
    creditedUrges,
    didFocus,
  };
}

/**
 * Smooth EMA Honor Integrity Score (10-100%):
 *  targetHonor = clamp(40 + habitRatio * 35 + (didFocus ? 15 : 0) + urgeWinRate * 15 + (bothSacredBookends ? 5 : 0), 0, 100)
 *  nextHonor   = clamp(prevHonor * 0.90 + targetHonor * 0.10 - lockBypasses * 4.0 - honestSlipsNoCargo * 1.5, 10, 100)
 */
export function calculateHonorIntegrityV2(params: {
  prevHonor: number;
  habitRatio: number;
  didFocus: boolean;
  urgesSurfed?: number;
  urgesTotal?: number;
  bothSacredBookends?: boolean;
  lockBypasses?: number;
  honestSlipsNoCargo?: number;
}): { honorTarget: number; nextHonor: number } {
  const safePrev = clamp(Number.isFinite(params.prevHonor) ? params.prevHonor : STARTING_HONOR, MIN_HONOR_V2, MAX_HONOR_V2);
  const safeHabitRatio = clamp(Number.isFinite(params.habitRatio) ? params.habitRatio : 0, 0, 1);
  const urgesSurfed = Math.max(0, Math.floor(params.urgesSurfed || 0));
  const urgesTotal = Math.max(urgesSurfed, Math.floor(params.urgesTotal || 0));
  const urgeWinRate = urgesTotal > 0 ? clamp(urgesSurfed / urgesTotal, 0, 1) : 1;

  const honorTarget = round2(
    clamp(
      40 +
        safeHabitRatio * 35 +
        (params.didFocus ? 15 : 0) +
        urgeWinRate * 15 +
        (params.bothSacredBookends ? 5 : 0),
      0,
      MAX_HONOR_V2
    )
  );

  const bypassPenalty = Math.max(0, Math.floor(params.lockBypasses || 0)) * Math.abs(LOCK_BYPASS_CHEAT_HONOR);
  const noCargoPenalty =
    Math.max(0, Math.floor(params.honestSlipsNoCargo || 0)) * Math.abs(HONEST_SLIP_NO_CARGO_HONOR);

  const nextHonor = round2(
    clamp(safePrev * HONOR_EMA_KEEP + honorTarget * HONOR_EMA_NEW - bypassPenalty - noCargoPenalty, MIN_HONOR_V2, MAX_HONOR_V2)
  );

  return { honorTarget, nextHonor };
}

/**
 * Random Intermittent "Flow Surge" (Huberman RIR):
 * On clean days (metDailyGoal && baseDelta > 0), evaluates a 22% chance for a 1.45x multiplier.
 * Uses either an injected PRNG or a deterministic seed string so results are reproducible.
 */
export function evaluateFlowSurge(
  metDailyGoal: boolean,
  baseDelta: number,
  options?: { rng?: () => number; seed?: string }
): FlowSurgeResult {
  if (!metDailyGoal || !Number.isFinite(baseDelta) || baseDelta <= 0) {
    return { flowSurgeTriggered: false, surgeBonus: 0, multiplier: 1 };
  }
  const rng = options?.rng ?? createSeededRng(options?.seed ?? 'elohabit-default-surge');
  const roll = rng();
  if (roll < FLOW_SURGE_CHANCE) {
    const surgedTotal = round2(baseDelta * FLOW_SURGE_MULTIPLIER);
    const surgeBonus = round2(Math.max(0, surgedTotal - baseDelta));
    return {
      flowSurgeTriggered: true,
      surgeBonus,
      multiplier: FLOW_SURGE_MULTIPLIER,
    };
  }
  return { flowSurgeTriggered: false, surgeBonus: 0, multiplier: 1 };
}

/** Pure check whether `dateKey` is protected by Habitica-style "Rest in the Inn". */
export function isDateInInnMode(
  innMode: InnModeState | undefined,
  dateKey: string
): boolean {
  if (!innMode || !innMode.active) return false;
  if (innMode.startDate && dateKey < innMode.startDate) return false;
  if (innMode.endDate && dateKey > innMode.endDate) return false;
  return true;
}

/** Enable, configure, or disable "Rest in the Inn" vacation/illness pause mode. */
export function setInnMode(state: UserState, innMode: InnModeState): UserState {
  const startDate = innMode.startDate ?? null;
  const endDate =
    innMode.endDate && startDate && innMode.endDate < startDate ? startDate : innMode.endDate ?? null;
  return {
    ...state,
    innMode: {
      active: Boolean(innMode.active),
      startDate,
      endDate,
      reason: innMode.reason?.trim() || undefined,
    },
  };
}

/** Return the calibrated ELO & Honor impact for a logged slip or bypass event. */
export function getSlipImpact(type: SlipEventType): { eloDelta: number; honorDelta: number } {
  switch (type) {
    case 'honestSlipWithCargo':
      return { eloDelta: HONEST_SLIP_WITH_CARGO_ELO, honorDelta: HONEST_SLIP_WITH_CARGO_HONOR };
    case 'honestSlipNoCargo':
      return { eloDelta: HONEST_SLIP_NO_CARGO_ELO, honorDelta: HONEST_SLIP_NO_CARGO_HONOR };
    case 'lockBypassCheat':
      return { eloDelta: LOCK_BYPASS_CHEAT_ELO, honorDelta: LOCK_BYPASS_CHEAT_HONOR };
  }
}

/**
 * Record an honest slip (with/without Positive Replacement Cargo) or lock bypass immediately
 * on the UserState. Enforces ELO floor (400) and Honor floor (10).
 */
export function recordSlipEvent(
  state: UserState,
  input: {
    id: string;
    type: SlipEventType;
    positiveCargo?: string;
    trigger?: string;
    timestamp?: string;
  }
): UserState {
  // Downgrade cargo claim if user left positiveCargo empty
  const resolvedType: SlipEventType =
    input.type === 'honestSlipWithCargo' && !input.positiveCargo?.trim()
      ? 'honestSlipNoCargo'
      : input.type;

  const impact = getSlipImpact(resolvedType);
  const nextElo = round2(Math.max(ELO_FLOOR_V2, state.elo + impact.eloDelta));
  const nextHonor = round2(clamp(state.honor + impact.honorDelta, MIN_HONOR_V2, MAX_HONOR_V2));
  const appliedEloDelta = round2(nextElo - state.elo);
  const appliedHonorDelta = round2(nextHonor - state.honor);
  const entry: SlipLogEntry = {
    id: input.id,
    date: state.today.date,
    timestamp: input.timestamp ?? new Date().toISOString(),
    type: resolvedType,
    positiveCargo: input.positiveCargo?.trim() || undefined,
    trigger: input.trigger?.trim() || undefined,
    eloDelta: appliedEloDelta,
    honorDelta: appliedHonorDelta,
  };

  return {
    ...state,
    elo: nextElo,
    honor: nextHonor,
    today: {
      ...state.today,
      honestSlipsWithCargo:
        (state.today.honestSlipsWithCargo ?? 0) + (resolvedType === 'honestSlipWithCargo' ? 1 : 0),
      honestSlipsNoCargo:
        (state.today.honestSlipsNoCargo ?? 0) + (resolvedType === 'honestSlipNoCargo' ? 1 : 0),
      lockBypasses: (state.today.lockBypasses ?? 0) + (resolvedType === 'lockBypassCheat' ? 1 : 0),
    },
    slipLogs: [entry, ...(state.slipLogs ?? [])].slice(0, 300),
  };
}

/**
 * Pure tracker for daily aMCC Micro-Suck resistance ratings (1..5).
 * Prompts graduation automatically once resistance <= 1/5 for 14 consecutive calendar days.
 */
export function updateMicroSuckTracker(
  tracker: MicroSuckTracker | undefined,
  habitId: string,
  resistance: LimbicFriction,
  dateKey: string
): MicroSuckTracker {
  const base = tracker ?? DEFAULT_MICRO_SUCK_TRACKER;
  const isNewHabit = base.habitId !== habitId;
  const clampedResistance = clamp(Math.round(resistance), 1, 5) as LimbicFriction;

  if (clampedResistance > MICRO_SUCK_LOW_RESISTANCE_THRESHOLD) {
    return {
      habitId,
      consecutiveLowResistanceDays: 0,
      lastRatedDate: dateKey,
      lastResistance: clampedResistance,
      graduationPrompted: false,
    };
  }

  // Same-day re-rating is idempotent
  if (!isNewHabit && base.lastRatedDate === dateKey) {
    const count =
      base.lastResistance !== null && base.lastResistance <= MICRO_SUCK_LOW_RESISTANCE_THRESHOLD
        ? base.consecutiveLowResistanceDays
        : Math.max(1, base.consecutiveLowResistanceDays);
    return {
      habitId,
      consecutiveLowResistanceDays: count,
      lastRatedDate: dateKey,
      lastResistance: clampedResistance,
      graduationPrompted: count >= MICRO_SUCK_GRADUATION_DAYS,
    };
  }

  const isConsecutive =
    !isNewHabit && base.lastRatedDate !== null && diffCalendarDays(base.lastRatedDate, dateKey) === 1;
  const nextCount = isConsecutive ? base.consecutiveLowResistanceDays + 1 : 1;

  return {
    habitId,
    consecutiveLowResistanceDays: nextCount,
    lastRatedDate: dateKey,
    lastResistance: clampedResistance,
    graduationPrompted: nextCount >= MICRO_SUCK_GRADUATION_DAYS,
  };
}

/** Record today's aMCC Micro-Suck completion and resistance rating (1..5). */
export function recordMicroSuckResistance(
  state: UserState,
  habitId: string,
  resistance: LimbicFriction,
  dateKey: string = state.today.date
): UserState {
  const nextTracker = updateMicroSuckTracker(state.microSuckTracker, habitId, resistance, dateKey);
  return {
    ...state,
    microSuckTracker: nextTracker,
    today: {
      ...state.today,
      microSuckDone: true,
      microSuckResistance: nextTracker.lastResistance,
    },
  };
}

/**
 * Unified Calibrated Daily Scoring Engine (Elo v2).
 * Integrates:
 *  - 4-of-6 Permission-to-Fail threshold
 *  - Dynamic K-factor (28 / 22 / 16) with 400 ELO floor
 *  - Composite Performance Score (0.65 habits capped at target+1, 0.20 focus >= 15m, 0.15 urges max 3)
 *  - Daily aMCC Micro-Suck flat +4 ELO bonus
 *  - Honest Slip + Positive Cargo (-1.5 ELO, 0 Honor) vs No Cargo (-3.0 ELO, -1.5 Honor) vs Lock Bypass (-5.0 ELO, -4.0 Honor)
 *  - Random Intermittent Flow Surge (22% chance, 1.45x multiplier on clean positive days)
 *  - Smooth EMA Honor Integrity Score (10-100%)
 *  - Save Shields (max 5, +1 every 7 clean streak days, missed day loss cap -5.0 when shield consumed)
 *  - Rest in the Inn immunity (no shield spent, no streak break, no ELO/Honor decay)
 */
export function calculateDailyScoreV2(input: DailyScoringV2Input): DailyScoringV2Result {
  const safePrevElo = Math.max(ELO_FLOOR_V2, Number.isFinite(input.prevElo) ? input.prevElo : 850);
  const safePrevHonor = clamp(
    Number.isFinite(input.prevHonor) ? input.prevHonor : STARTING_HONOR,
    MIN_HONOR_V2,
    MAX_HONOR_V2
  );
  const safePrevStreak = Math.max(0, Math.floor(input.prevStreak || 0));
  const safePrevLongest = Math.max(safePrevStreak, Math.floor(input.prevLongestStreak ?? safePrevStreak));
  const safePrevFreezes = clamp(Math.floor(input.prevFreezes || 0), 0, MAX_FREEZES);

  const dailyTarget = getDailyTarget(input.activeHabitCount, input.dailyTarget);
  const completedCount = Math.max(0, Math.floor(input.completedHabitCount || 0));
  const metDailyGoal = completedCount >= dailyTarget;
  const innProtected = isDateInInnMode(input.innMode, input.date);

  const kFactor = getDynamicKFactorV2(safePrevElo);
  const challengeElo = Number.isFinite(input.challengeElo)
    ? (input.challengeElo as number)
    : DEFAULT_DAILY_CHALLENGE_ELO;
  const expectedScore = calculateExpectedScore(safePrevElo, challengeElo);

  const perf = calculateCompositePerformanceV2({
    completedHabitCount: completedCount,
    dailyTarget,
    focusMinutes: input.focusMinutes,
    urgesSurfed: input.urgesSurfed,
  });

  const microSuckBonus = input.microSuckDone ? MICRO_SUCK_FLAT_ELO_BONUS : 0;
  const cargoSlips = Math.max(0, Math.floor(input.honestSlipsWithCargo || 0));
  const noCargoSlips = Math.max(0, Math.floor(input.honestSlipsNoCargo || 0));
  const lockBypasses = Math.max(0, Math.floor(input.lockBypasses || 0));
  const slipEloDelta = round2(
    cargoSlips * HONEST_SLIP_WITH_CARGO_ELO +
      noCargoSlips * HONEST_SLIP_NO_CARGO_ELO +
      lockBypasses * LOCK_BYPASS_CHEAT_ELO
  );

  // Raw Elo performance delta before surge, shield cap, and Inn immunity
  let baseDelta = round2(kFactor * (perf.compositeScore - expectedScore));

  // Streak & Save Shield resolution
  let nextStreak = safePrevStreak;
  let nextLongestStreak = safePrevLongest;
  let nextFreezes = safePrevFreezes;
  let freezeConsumed = false;
  let freezeAwarded = false;
  let outcome: DayScoringOutcome = 'consistent';

  if (innProtected) {
    outcome = 'inn';
    // Inn Mode: no shield consumed, streak preserved, optional habits only give gentle positive progress
    baseDelta = Math.max(0, baseDelta);
  } else if (metDailyGoal) {
    outcome = 'consistent';
    nextStreak += 1;
    nextLongestStreak = Math.max(nextLongestStreak, nextStreak);
    // Freezes are earned strictly as rewards from moderate & hard Missions (not automatic rollovers).
  } else if (safePrevFreezes > 0) {
    outcome = 'freeze';
    freezeConsumed = true;
    nextFreezes = safePrevFreezes - 1;
    // Save Shield caps missed-day ELO loss at -5.0
    if (baseDelta < SHIELD_MISSED_DAY_LOSS_CAP) {
      baseDelta = SHIELD_MISSED_DAY_LOSS_CAP;
    }
  } else {
    outcome = 'missed';
    nextStreak = 0;
  }

  // Random Intermittent Flow Surge on clean days (never on Inn/freeze/missed)
  const surge = evaluateFlowSurge(metDailyGoal && !innProtected, baseDelta, {
    rng: input.rng,
    seed: input.surgeSeed ?? `${input.date}:${safePrevStreak}:${Math.round(safePrevElo)}`,
  });

  // Inn mode prevents ELO decay from missed habits and slips
  const effectiveSlipElo = innProtected ? 0 : slipEloDelta;
  const rawTotalDelta = round2(baseDelta + surge.surgeBonus + microSuckBonus + effectiveSlipElo);
  const unclampedElo = round2(safePrevElo + rawTotalDelta);
  const eloAfter = innProtected
    ? Math.max(safePrevElo, unclampedElo)
    : Math.max(ELO_FLOOR_V2, unclampedElo);
  const totalEloDelta = round2(eloAfter - safePrevElo);

  // Smooth EMA Honor Integrity (10-100%)
  const habitRatioForHonor = clamp(completedCount / dailyTarget, 0, 1);
  const honorCalc = calculateHonorIntegrityV2({
    prevHonor: safePrevHonor,
    habitRatio: habitRatioForHonor,
    didFocus: perf.didFocus,
    urgesSurfed: input.urgesSurfed,
    urgesTotal: input.urgesTotal,
    bothSacredBookends: input.bothSacredBookends,
    lockBypasses: innProtected ? 0 : lockBypasses,
    honestSlipsNoCargo: innProtected ? 0 : noCargoSlips,
  });
  const nextHonor = innProtected ? Math.max(safePrevHonor, honorCalc.nextHonor) : honorCalc.nextHonor;

  return {
    date: input.date,
    dailyTarget,
    metDailyGoal,
    innProtected,
    outcome,
    kFactor,
    expectedScore: round2(expectedScore),
    compositeScore: perf.compositeScore,
    baseDelta,
    flowSurgeTriggered: surge.flowSurgeTriggered,
    surgeBonus: surge.surgeBonus,
    surgeMultiplier: surge.multiplier,
    microSuckBonus,
    slipEloDelta: effectiveSlipElo,
    totalEloDelta,
    eloAfter,
    honorTarget: honorCalc.honorTarget,
    nextHonor,
    nextStreak,
    nextLongestStreak,
    nextFreezes,
    freezeConsumed,
    freezeAwarded,
  };
}

type DayScoringOutcome = DailyScoringV2Result['outcome'];

/**
 * Apply a full calibrated Elo v2 daily rollover to `UserState` for `state.today.date`.
 * Preserves Day 0 warmup zero-penalty behavior when `state.isWarmupDay === true`.
 */
export function applyDailyRolloverV2(
  state: UserState,
  nextDate?: string,
  options?: { rng?: () => number; surgeSeed?: string; challengeElo?: number }
): UserState {
  if (state.isWarmupDay) {
    return processDayRollover(state, nextDate);
  }

  const closedDate = state.today.date;
  const targetNextDate = nextDate ?? addDays(closedDate, 1);
  const assignedSet = new Set(state.assignedHabitIds);
  const completedMainIds = Object.keys(state.today.completedDeltas).filter((id) =>
    assignedSet.has(id)
  );

  const toLocalDateKey = (iso: string): string => {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return '';
    return formatDateKey(parsed);
  };

  // Derive deep focus minutes from today's FocusSessionRecords if today.deepFocusMinutes wasn't explicitly set
  const focusMinutesFromSessions = state.focusSessions
    .filter((s) => s.status !== 'abandoned' && s.kind !== 'nsdr' && toLocalDateKey(s.completedAt) === closedDate)
    .reduce((sum, s) => sum + s.durationMinutes, 0);
  const focusMinutes = state.today.deepFocusMinutes ?? focusMinutesFromSessions;

  // Derive urge counts from today's UrgeLogEntry records if not explicitly set on today
  const urgesToday = state.urgeLogs.filter((u) => toLocalDateKey(u.timestamp) === closedDate);
  const urgesSurfed =
    state.today.urgesSurfed ??
    urgesToday.filter((u) => (u.eventOutcome ? u.eventOutcome === 'surfed' : u.outcome === 'surfed')).length;
  const urgesTotal = state.today.urgesTotal ?? urgesToday.length;

  const hasMorningDone = completedMainIds.some(
    (id) => state.catalog.find((h) => h.id === id)?.timeWindow === 'morning'
  );
  const hasEveningDone = completedMainIds.some(
    (id) => state.catalog.find((h) => h.id === id)?.timeWindow === 'evening'
  );
  const bothSacredBookends = Boolean(
    (state.today.sacredMorningDone ?? hasMorningDone) &&
      (state.today.sacredEveningDone ?? hasEveningDone)
  );

  const hasMicroSuckCompleted =
    Boolean(state.today.microSuckDone) ||
    completedMainIds.some((id) => {
      const h = state.catalog.find((c) => c.id === id);
      return Boolean(h?.isMicroSuck || h?.isMicroSuckCandidate || state.microSuckTracker?.habitId === id);
    });

  // Preserve random challenge bonus earned today while excluding it from habit baseline math
  const randomBonusToday = state.today.randomChallengeCompleted
    ? state.today.randomChallengeBonusDelta ?? RANDOM_CHALLENGE_BONUS_ELO
    : 0;

  // Starting baseline excludes any slip deltas already applied directly to state.elo/state.honor today
  // so we don't double-count slip penalties during rollover.
  const todaySlips = (state.slipLogs ?? []).filter((s) => s.date === closedDate);
  const slipEloAlreadyApplied = todaySlips.reduce((sum, s) => sum + s.eloDelta, 0);
  const slipHonorAlreadyApplied = todaySlips.reduce((sum, s) => sum + s.honorDelta, 0);
  const eloBeforeTodayHabits = Math.max(ELO_FLOOR_V2, getTodayStartElo(state) - slipEloAlreadyApplied);
  const honorBeforeTodaySlips = clamp(
    state.honor - slipHonorAlreadyApplied,
    MIN_HONOR_V2,
    MAX_HONOR_V2
  );

  const result = calculateDailyScoreV2({
    date: closedDate,
    prevElo: eloBeforeTodayHabits,
    prevHonor: honorBeforeTodaySlips,
    prevStreak: state.streak,
    prevLongestStreak: state.longestStreak,
    prevFreezes: state.freezes,
    activeHabitCount: state.assignedHabitIds.length,
    completedHabitCount: completedMainIds.length,
    dailyTarget: state.dailyTargetOverride,
    challengeElo: options?.challengeElo,
    focusMinutes,
    urgesSurfed,
    urgesTotal,
    bothSacredBookends,
    microSuckDone: hasMicroSuckCompleted,
    honestSlipsWithCargo: state.today.honestSlipsWithCargo ?? 0,
    honestSlipsNoCargo: state.today.honestSlipsNoCargo ?? 0,
    lockBypasses: state.today.lockBypasses ?? 0,
    innMode: state.innMode,
    rng: options?.rng,
    surgeSeed: options?.surgeSeed,
  });

  const finalElo = round2(Math.max(ELO_FLOOR_V2, result.eloAfter + randomBonusToday));
  const finalDelta = round2(result.totalEloDelta + randomBonusToday);

  const entry: DayHistoryEntry = {
    date: closedDate,
    outcome: result.outcome,
    eloStart: eloBeforeTodayHabits,
    eloEnd: finalElo,
    eloDelta: finalDelta,
    honorEnd: result.nextHonor,
    streakEnd: result.nextStreak,
    freezesEnd: result.nextFreezes,
    kFactorUsed: result.kFactor,
    completedHabitIds: completedMainIds,
    randomChallengeCompletedId: state.today.randomChallengeCompleted
      ? state.today.randomChallengeHabitId
      : null,
    freezeAwarded: result.freezeAwarded,
    compositeScore: result.compositeScore,
    flowSurgeTriggered: result.flowSurgeTriggered,
    surgeBonus: result.surgeBonus,
    microSuckBonus: result.microSuckBonus,
    innProtected: result.innProtected,
  };

  return {
    ...state,
    isWarmupDay: false,
    simulatedHour: null,
    elo: finalElo,
    honor: result.nextHonor,
    streak: result.nextStreak,
    longestStreak: result.nextLongestStreak,
    freezes: result.nextFreezes,
    daysElapsed: state.daysElapsed + 1,
    history: [...state.history, entry],
    eloSeries: [...state.eloSeries, { date: closedDate, elo: finalElo }],
    lastActiveDate: targetNextDate,
    today: {
      date: targetNextDate,
      completedDeltas: {},
      randomChallengeHabitId: null,
      randomChallengeBonusDelta: null,
      randomChallengeCompleted: false,
    },
  };
}
