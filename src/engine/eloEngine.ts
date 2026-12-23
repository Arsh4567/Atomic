import type { DayHistoryEntry, Habit, UserState } from '../types';

export const PROVISIONAL_DAYS = 7;
export const PROVISIONAL_K = 32;
export const MAX_FREEZES = 5;
export const STARTING_FREEZES = 5;
export const STARTING_HONOR = 100;
export const MAX_HONOR = 100;
export const MIN_HONOR = 0;
export const HONOR_GAIN_CONSISTENT = 2;
export const HONOR_PENALTY_MISSED = 5;
export const FREEZE_STREAK_INTERVAL = 7;
export const RANDOM_CHALLENGE_BONUS_ELO = 3;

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
    nextState = processDayRollover(nextState, stepNextDate);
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

/** Add an extra catalog habit to assigned main habits (max 5). */
export function addAssignedHabit(state: UserState, habitId: string): UserState {
  if (state.assignedHabitIds.length >= 5) return state;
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
    version: 1,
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
  };
}

/** Build a seeded starter onboarded state (used for ?autostart=1 inspection/testing). */
export function createAutostartDemoState(catalog: Habit[], todayDate: string = formatDateKey()): UserState {
  const startIds = ['H001', 'H006', 'H010', 'H022'].filter((id) => catalog.some((h) => h.id === id));
  const fallbackIds = startIds.length >= 3 ? startIds : catalog.slice(0, 4).map((h) => h.id);
  return {
    version: 1,
    onboarded: true,
    isWarmupDay: false,
    simulatedHour: null,
    primaryBottleneck: 'Inconsistent execution across mornings and focus blocks.',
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
  };
}
