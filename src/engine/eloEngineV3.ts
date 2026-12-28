/**
 * Unified Elo Engine v3 & Advanced Habit Tracker Core
 * ---------------------------------------------------
 * Design guarantees:
 * 1. ZERO double-counting: Intraday Elo gains from habits, deep focus, and urge
 *    surfing lock in immediately and are NEVER erased or rewritten at midnight.
 * 2. Exact mathematical reversibility: Undoing a habit subtracts its exact stored
 *    delta and removes its ledger entry with zero rounding drift.
 * 3. Fair anti-farming scaling: Per-habit K scales cleanly across today's scheduled
 *    habits, trivial habits far below user rating yield 0, and daily Focus/Rewire
 *    Elo bonuses are strictly capped.
 * 4. Transparent Elo Ledger: Every single + and - Elo movement is logged with
 *    timestamp, label, delta, and resulting Elo.
 * 5. Per-Habit Mastery & Auto-Leveling: Tracks individual habit streaks, 14-day
 *    mastery %, and unlocks difficulty tier promotions at >= 85% mastery.
 */

import type {
  DayHistoryEntry,
  EloLedgerEntry,
  Habit,
  HabitElo,
  HabitStat,
  HabitTier,
  HabitTierLabel,
  UserState,
} from '../types';
import {
  addDays,
  calculateExpectedScore,
  clamp,
  diffCalendarDays,
  ELO_FLOOR_V2,
  formatDateKey,
  FREEZE_STREAK_INTERVAL,
  getKFactor,
  HONOR_EMA_KEEP,
  HONOR_EMA_NEW,
  isDateInInnMode,
  isHabitLockedForToday,
  MAX_FREEZES,
  MAX_HONOR_V2,
  MIN_HONOR_V2,
  parseDateKey,
  round2,
  SHIELD_MISSED_DAY_LOSS_CAP,
} from './eloEngine';

export const MAX_DAILY_FOCUS_ELO = 8;
export const MAX_DAILY_URGE_ELO = 9;
export const URGE_SURFED_ELO = 3;
export const MAX_LEDGER_ENTRIES = 120;
export const HABIT_MASTERY_LEVELUP_PCT = 85;
export const HABIT_MASTERY_MIN_COMPLETIONS = 10;

export interface RankTierInfo {
  title: 'Rising' | 'Steady' | 'Sharp' | 'Master' | 'Grandmaster';
  minElo: number;
  nextTitle: string | null;
  nextMinElo: number | null;
  progressPct: number;
}

const RANK_TIERS: Array<{ title: RankTierInfo['title']; min: number }> = [
  { title: 'Rising', min: 400 },
  { title: 'Steady', min: 1050 },
  { title: 'Sharp', min: 1300 },
  { title: 'Master', min: 1600 },
  { title: 'Grandmaster', min: 1900 },
];

export function getRankTier(elo: number): RankTierInfo {
  const r = Math.round(elo);
  let idx = 0;
  for (let i = RANK_TIERS.length - 1; i >= 0; i--) {
    if (r >= RANK_TIERS[i].min) {
      idx = i;
      break;
    }
  }
  const current = RANK_TIERS[idx];
  const next = RANK_TIERS[idx + 1] ?? null;
  const progressPct = next
    ? clamp(Math.round(((r - current.min) / Math.max(1, next.min - current.min)) * 100), 0, 100)
    : 100;
  return {
    title: current.title,
    minElo: current.min,
    nextTitle: next ? next.title : null,
    nextMinElo: next ? next.min : null,
    progressPct,
  };
}

/**
 * Returns true if `habit` is scheduled on `dateKey` (YYYY-MM-DD).
 * Empty or omitted `scheduleDays` means every day (Mon-Sun).
 */
export function isHabitScheduledForDate(
  habit: Pick<Habit, 'scheduleDays'>,
  dateKey: string
): boolean {
  if (!habit.scheduleDays || habit.scheduleDays.length === 0) return true;
  const dt = parseDateKey(dateKey);
  return habit.scheduleDays.includes(dt.getDay());
}

/** Returns all assigned habits that are scheduled and unlocked for today. */
export function getScheduledHabitsForToday(
  state: Pick<UserState, 'assignedHabitIds' | 'catalog' | 'today' | 'isWarmupDay' | 'simulatedHour'>,
  habitMap?: Map<string, Habit>
): Habit[] {
  const out: Habit[] = [];
  for (const id of state.assignedHabitIds) {
    const habit = habitMap ? habitMap.get(id) : state.catalog.find((h) => h.id === id);
    if (!habit) continue;
    if (!isHabitScheduledForDate(habit, state.today.date)) continue;
    const isDone = Object.prototype.hasOwnProperty.call(state.today.completedDeltas, habit.id);
    if (!isDone && isHabitLockedForToday(state, habit)) continue;
    out.push(habit);
  }
  return out;
}

/**
 * Unified fair per-habit Elo gain:
 * - Scales K fairly across the user's scheduled habits today (2..6 divisor) so
 *   adding extra easy habits cannot farm infinite Elo.
 * - Uses true Elo expected score E = 1 / (1 + 10^((habitElo - userElo) / 400)).
 * - Anti-farming: habits > 300 Elo below the user yield 0; habits within range
 *   yield at least +1 when rounded down to 0 so challenging work feels rewarding.
 */
export function calculateUnifiedHabitGain(
  userElo: number,
  habitElo: number,
  honor: number,
  daysElapsed: number,
  scheduledCount: number
): number {
  const baseK = getKFactor(honor, daysElapsed);
  const divisor = clamp(scheduledCount, 2, 6);
  const perHabitK = (baseK * 1.45) / divisor;
  const expected = calculateExpectedScore(userElo, habitElo);
  const raw = perHabitK * (1 - expected);
  const rounded = Math.round(raw);
  if (rounded > 0) return rounded;
  // Fair +1 floor ONLY if the habit is still genuinely relevant (within 280 Elo of user)
  return habitElo >= userElo - 280 ? 1 : 0;
}

function makeLedgerId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function appendLedger(
  existing: EloLedgerEntry[] | undefined,
  entry: EloLedgerEntry
): EloLedgerEntry[] {
  return [entry, ...(existing ?? [])].slice(0, MAX_LEDGER_ENTRIES);
}

function computeMasteryPct(recent14: Array<0 | 1>): number {
  if (recent14.length === 0) return 0;
  const done = recent14.reduce<number>((sum, v) => sum + v, 0);
  return Math.round((done / recent14.length) * 100);
}

export function isHabitReadyToLevelUp(habit: Habit, stat?: HabitStat): boolean {
  if (!stat || habit.tier >= 4) return false;
  return (
    stat.totalCompletions >= HABIT_MASTERY_MIN_COMPLETIONS &&
    stat.masteryPct >= HABIT_MASTERY_LEVELUP_PCT
  );
}

/**
 * Complete an assigned habit with Unified Elo v3:
 * - Idempotent (never double-counts if already completed today).
 * - Locks in exact fair Elo delta immediately and logs it in `eloLedger`.
 * - Updates live per-habit completion count & streak preview.
 */
export function completeHabitV3(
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

  const scheduledToday = getScheduledHabitsForToday(state);
  const gain = calculateUnifiedHabitGain(
    state.elo,
    habit.habitElo,
    state.honor,
    state.daysElapsed,
    Math.max(1, scheduledToday.length)
  );
  const nextElo = round2(Math.max(ELO_FLOOR_V2, state.elo + gain));

  // Update per-habit stats optimistically for today
  const prevStat: HabitStat = state.habitStats?.[habitId] ?? {
    currentStreak: 0,
    bestStreak: 0,
    totalCompletions: 0,
    lastCompletedDate: null,
    recent14: [],
    masteryPct: 0,
  };
  const nextStreak = prevStat.lastCompletedDate === state.today.date
    ? prevStat.currentStreak
    : prevStat.currentStreak + 1;
  const nextRecent = [...prevStat.recent14, 1 as const].slice(-14);
  const nextStat: HabitStat = {
    currentStreak: nextStreak,
    bestStreak: Math.max(prevStat.bestStreak, nextStreak),
    totalCompletions: prevStat.totalCompletions + 1,
    lastCompletedDate: state.today.date,
    recent14: nextRecent,
    masteryPct: computeMasteryPct(nextRecent),
  };

  const ledgerEntry: EloLedgerEntry = {
    id: makeLedgerId('hab'),
    date: state.today.date,
    timestamp: new Date().toISOString(),
    type: 'habit',
    label: habit.name,
    delta: gain,
    eloAfter: nextElo,
    habitId: habit.id,
  };

  const nextProgress =
    habit.trackingMode === 'counter' && habit.targetCount && habit.targetCount > 0
      ? { ...(state.today.habitProgress ?? {}), [habitId]: habit.targetCount }
      : state.today.habitProgress;

  return {
    state: {
      ...state,
      elo: nextElo,
      today: {
        ...state.today,
        completedDeltas: {
          ...state.today.completedDeltas,
          [habitId]: gain,
        },
        ...(nextProgress ? { habitProgress: nextProgress } : {}),
      },
      habitStats: {
        ...(state.habitStats ?? {}),
        [habitId]: nextStat,
      },
      eloLedger: appendLedger(state.eloLedger, ledgerEntry),
    },
    newlyCompleted: true,
    eloGain: gain,
  };
}

/**
 * Exact reversible undo for a habit completed today:
 * - Subtracts the EXACT stored delta (zero drift).
 * - Removes the matching today ledger entry for that habit.
 * - Rolls back today's optimistic per-habit stat increment.
 */
export function undoHabitV3(
  state: UserState,
  habitId: string,
  options?: { preserveCounterProgress?: boolean }
): { state: UserState; undone: boolean; eloReversed: number } {
  if (!Object.prototype.hasOwnProperty.call(state.today.completedDeltas, habitId)) {
    return { state, undone: false, eloReversed: 0 };
  }
  const exactDelta = state.today.completedDeltas[habitId];
  const nextDeltas = { ...state.today.completedDeltas };
  delete nextDeltas[habitId];

  const nextElo = round2(Math.max(ELO_FLOOR_V2, state.elo - exactDelta));

  // Remove the most recent ledger entry for this habit on today's date
  const prevLedger = state.eloLedger ?? [];
  const removeIdx = prevLedger.findIndex(
    (e) => e.type === 'habit' && e.habitId === habitId && e.date === state.today.date
  );
  const nextLedger =
    removeIdx >= 0
      ? [...prevLedger.slice(0, removeIdx), ...prevLedger.slice(removeIdx + 1)]
      : prevLedger;

  // Roll back optimistic habit stat if recorded today (including bestStreak if today set it)
  const nextHabitStats = { ...(state.habitStats ?? {}) };
  const prevStat = nextHabitStats[habitId];
  if (prevStat && prevStat.lastCompletedDate === state.today.date) {
    const trimmedRecent = prevStat.recent14.slice(0, -1);
    const rolledStreak = Math.max(0, prevStat.currentStreak - 1);
    const rolledBest =
      prevStat.bestStreak === prevStat.currentStreak
        ? Math.max(rolledStreak, prevStat.bestStreak - 1)
        : prevStat.bestStreak;
    nextHabitStats[habitId] = {
      ...prevStat,
      currentStreak: rolledStreak,
      bestStreak: Math.max(0, rolledBest),
      totalCompletions: Math.max(0, prevStat.totalCompletions - 1),
      lastCompletedDate: null,
      recent14: trimmedRecent,
      masteryPct: computeMasteryPct(trimmedRecent),
    };
  }

  // If undone directly on a counter habit, step counter below target so UI stays consistent
  let nextProgress = state.today.habitProgress;
  if (!options?.preserveCounterProgress) {
    const habit = state.catalog.find((h) => h.id === habitId);
    if (habit && habit.trackingMode === 'counter' && habit.targetCount && habit.targetCount > 0) {
      const current = state.today.habitProgress?.[habitId] ?? habit.targetCount;
      if (current >= habit.targetCount) {
        nextProgress = {
          ...(state.today.habitProgress ?? {}),
          [habitId]: Math.max(0, habit.targetCount - 1),
        };
      }
    }
  }

  return {
    state: {
      ...state,
      elo: nextElo,
      today: {
        ...state.today,
        completedDeltas: nextDeltas,
        ...(nextProgress ? { habitProgress: nextProgress } : {}),
      },
      habitStats: nextHabitStats,
      eloLedger: nextLedger,
    },
    undone: true,
    eloReversed: exactDelta,
  };
}

/**
 * Increment or decrement a measurable counter habit (e.g. 20 pushups, 8 glasses).
 * Auto-completes with Unified Elo v3 upon hitting targetCount, and auto-undoes cleanly
 * if decremented below targetCount.
 */
export function updateHabitCounterV3(
  state: UserState,
  habitId: string,
  delta: number
): { state: UserState; newlyCompleted: boolean; eloGain: number } {
  const habit = state.catalog.find((h) => h.id === habitId);
  if (!habit || habit.trackingMode !== 'counter' || !habit.targetCount || habit.targetCount <= 0) {
    return { state, newlyCompleted: false, eloGain: 0 };
  }
  const current = state.today.habitProgress?.[habitId] ?? 0;
  const target = habit.targetCount;
  const nextCount = clamp(current + delta, 0, target * 2);

  let working: UserState = {
    ...state,
    today: {
      ...state.today,
      habitProgress: {
        ...(state.today.habitProgress ?? {}),
        [habitId]: nextCount,
      },
    },
  };

  const isDone = Object.prototype.hasOwnProperty.call(working.today.completedDeltas, habitId);
  if (nextCount >= target && !isDone) {
    const res = completeHabitV3(working, habitId);
    // Keep exact nextCount (in case user logged > target)
    return {
      ...res,
      state: {
        ...res.state,
        today: {
          ...res.state.today,
          habitProgress: {
            ...(res.state.today.habitProgress ?? {}),
            [habitId]: nextCount,
          },
        },
      },
    };
  }
  if (nextCount < target && isDone) {
    const res = undoHabitV3(working, habitId, { preserveCounterProgress: true });
    return { state: res.state, newlyCompleted: false, eloGain: -res.eloReversed };
  }
  return { state: working, newlyCompleted: false, eloGain: 0 };
}

/**
 * Award fair capped Elo when a real Focus session finishes (>= 15 min).
 * Strictly capped at MAX_DAILY_FOCUS_ELO (+8/day) to prevent farming.
 */
export function awardFocusEloV3(
  state: UserState,
  durationMinutes: number,
  intention: string
): { state: UserState; eloGain: number } {
  if (durationMinutes < 15) return { state, eloGain: 0 };
  const already = state.today.focusEloAwarded ?? 0;
  const remainingCap = Math.max(0, MAX_DAILY_FOCUS_ELO - already);
  if (remainingCap <= 0) return { state, eloGain: 0 };

  const rawGain = durationMinutes >= 60 ? 6 : durationMinutes >= 30 ? 4 : 2;
  const gain = Math.min(rawGain, remainingCap);
  const nextElo = round2(Math.max(ELO_FLOOR_V2, state.elo + gain));

  const label = intention.trim()
    ? `Focus (${durationMinutes}m): ${intention.trim().slice(0, 32)}`
    : `Deep Focus (${durationMinutes}m)`;

  return {
    state: {
      ...state,
      elo: nextElo,
      today: {
        ...state.today,
        focusEloAwarded: already + gain,
      },
      eloLedger: appendLedger(state.eloLedger, {
        id: makeLedgerId('foc'),
        date: state.today.date,
        timestamp: new Date().toISOString(),
        type: 'focus',
        label,
        delta: gain,
        eloAfter: nextElo,
      }),
    },
    eloGain: gain,
  };
}

/**
 * Award fair capped Elo when the user beats an urge in Rewire.
 * Strictly capped at MAX_DAILY_URGE_ELO (+9/day = 3 urges x +3).
 */
export function awardUrgeEloV3(
  state: UserState,
  triggerLabel?: string
): { state: UserState; eloGain: number } {
  const already = state.today.urgeEloAwarded ?? 0;
  const remainingCap = Math.max(0, MAX_DAILY_URGE_ELO - already);
  if (remainingCap <= 0) return { state, eloGain: 0 };

  const gain = Math.min(URGE_SURFED_ELO, remainingCap);
  const nextElo = round2(Math.max(ELO_FLOOR_V2, state.elo + gain));
  const label = triggerLabel?.trim()
    ? `Rewire win: ${triggerLabel.trim().slice(0, 28)}`
    : 'Rewire: Urge beaten';

  return {
    state: {
      ...state,
      elo: nextElo,
      today: {
        ...state.today,
        urgeEloAwarded: already + gain,
      },
      eloLedger: appendLedger(state.eloLedger, {
        id: makeLedgerId('rew'),
        date: state.today.date,
        timestamp: new Date().toISOString(),
        type: 'rewire',
        label,
        delta: gain,
        eloAfter: nextElo,
      }),
    },
    eloGain: gain,
  };
}

/**
 * Promote a mastered habit to the next difficulty tier (+1 tier, higher habitElo).
 */
export function levelUpHabitV3(state: UserState, habitId: string): UserState {
  const idx = state.catalog.findIndex((h) => h.id === habitId);
  if (idx < 0) return state;
  const habit = state.catalog[idx];
  if (habit.tier >= 4) return state;

  const nextTier = (habit.tier + 1) as HabitTier;
  const tierLabels: Record<HabitTier, HabitTierLabel> = {
    1: 'Tiny',
    2: 'Standard',
    3: 'Hard',
    4: 'Elite',
  };
  const tierElos: Record<HabitTier, HabitElo> = {
    1: 600,
    2: 1000,
    3: 1400,
    4: 1800,
  };

  const upgraded: Habit = {
    ...habit,
    tier: nextTier,
    tierLabel: tierLabels[nextTier],
    habitElo: tierElos[nextTier],
  };

  const nextCatalog = [...state.catalog];
  nextCatalog[idx] = upgraded;
  return { ...state, catalog: nextCatalog };
}

/** Remove an assigned habit cleanly, reversing today's Elo + ledger if completed today. */
export function removeAssignedHabitV3(state: UserState, habitId: string): UserState {
  if (state.assignedHabitIds.length <= 1) return state;
  if (!state.assignedHabitIds.includes(habitId)) return state;
  const cleaned = undoHabitV3(state, habitId).state;
  const nextProgress = cleaned.today.habitProgress ? { ...cleaned.today.habitProgress } : undefined;
  if (nextProgress) delete nextProgress[habitId];
  return {
    ...cleaned,
    assignedHabitIds: cleaned.assignedHabitIds.filter((id) => id !== habitId),
    today: {
      ...cleaned.today,
      ...(nextProgress ? { habitProgress: nextProgress } : {}),
    },
  };
}

/** Swap an assigned habit cleanly, reversing today's Elo + ledger if the old habit was completed today. */
export function swapAssignedHabitV3(
  state: UserState,
  oldHabitId: string,
  newHabitId: string
): UserState {
  if (oldHabitId === newHabitId) return state;
  if (!state.assignedHabitIds.includes(oldHabitId)) return state;
  if (state.assignedHabitIds.includes(newHabitId)) return state;
  if (!state.catalog.some((h) => h.id === newHabitId)) return state;
  const cleaned = undoHabitV3(state, oldHabitId).state;
  const nextProgress = cleaned.today.habitProgress ? { ...cleaned.today.habitProgress } : undefined;
  if (nextProgress) delete nextProgress[oldHabitId];
  return {
    ...cleaned,
    assignedHabitIds: cleaned.assignedHabitIds.map((id) => (id === oldHabitId ? newHabitId : id)),
    today: {
      ...cleaned.today,
      ...(nextProgress ? { habitProgress: nextProgress } : {}),
    },
  };
}

/** Safely reorder an active assigned habit up or down. */
export function reorderAssignedHabit(
  state: UserState,
  habitId: string,
  direction: 'up' | 'down'
): UserState {
  const idx = state.assignedHabitIds.indexOf(habitId);
  if (idx < 0) return state;
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= state.assignedHabitIds.length) return state;
  const next = [...state.assignedHabitIds];
  const [item] = next.splice(idx, 1);
  next.splice(targetIdx, 0, item);
  return { ...state, assignedHabitIds: next };
}

/** Update an existing habit's properties in the catalog. */
export function updateHabitDefinition(
  state: UserState,
  habitId: string,
  patch: Partial<
    Pick<
      Habit,
      | 'name'
      | 'actionSpec'
      | 'pillar'
      | 'tier'
      | 'tierLabel'
      | 'habitElo'
      | 'timeWindow'
      | 'timeNeeded'
      | 'durationSeconds'
      | 'trackingMode'
      | 'targetCount'
      | 'targetUnit'
      | 'scheduleDays'
    >
  >
): UserState {
  const idx = state.catalog.findIndex((h) => h.id === habitId);
  if (idx < 0) return state;
  const nextCatalog = [...state.catalog];
  nextCatalog[idx] = { ...nextCatalog[idx], ...patch };
  return { ...state, catalog: nextCatalog };
}

/**
 * Unified Midnight Rollover (Elo Engine v3):
 * - NEVER erases or double-counts intraday Elo gains!
 * - Updates per-habit streaks & 14-day mastery for missed scheduled habits.
 * - On Consistent Day (>= 1 scheduled habit done): keeps 100% of earned Elo,
 *   increments streak, awards +1 Freeze every 7-day streak (up to 5), raises Honor EMA.
 * - On Missed Day (0 scheduled habits done & not Warmup & not Inn Mode):
 *   * With Freeze Shield: consumes 1 Freeze, keeps streak alive, applies capped -5 Elo.
 *   * Without Shield: resets streak to 0, drops Honor smoothly via EMA, applies fair
 *     missed-day Elo decay (-8 to -16 based on K-factor, never below 400).
 */
export function applyUnifiedDailyRollover(
  state: UserState,
  nextDate?: string
): UserState {
  const closedDate = state.today.date;
  const targetNextDate = nextDate ?? addDays(closedDate, 1);

  const scheduledHabits = getScheduledHabitsForToday(state);
  const scheduledIds = new Set(scheduledHabits.map((h) => h.id));
  const completedIds = Object.keys(state.today.completedDeltas).filter((id) =>
    state.assignedHabitIds.includes(id)
  );
  const completedSet = new Set(completedIds);

  // Sum of all Elo already earned today (habits + focus + rewire + random bonus)
  const habitDeltaSum = Object.values(state.today.completedDeltas).reduce((s, d) => s + d, 0);
  const focusDeltaSum = state.today.focusEloAwarded ?? 0;
  const urgeDeltaSum = state.today.urgeEloAwarded ?? 0;
  const randomBonus = state.today.randomChallengeCompleted
    ? state.today.randomChallengeBonusDelta ?? 0
    : 0;
  const earnedToday = habitDeltaSum + focusDeltaSum + urgeDeltaSum + randomBonus;
  const eloStartOfDay = round2(Math.max(ELO_FLOOR_V2, state.elo - earnedToday));

  // Update per-habit stats for any scheduled habit that was NOT completed today
  const nextHabitStats: Record<string, HabitStat> = { ...(state.habitStats ?? {}) };
  const innActive = isDateInInnMode(state.innMode, closedDate);
  if (!state.isWarmupDay && !innActive) {
    for (const h of scheduledHabits) {
      if (!completedSet.has(h.id)) {
        const prev = nextHabitStats[h.id] ?? {
          currentStreak: 0,
          bestStreak: 0,
          totalCompletions: 0,
          lastCompletedDate: null,
          recent14: [],
          masteryPct: 0,
        };
        const nextRecent = [...prev.recent14, 0 as const].slice(-14);
        nextHabitStats[h.id] = {
          ...prev,
          currentStreak: 0,
          recent14: nextRecent,
          masteryPct: computeMasteryPct(nextRecent),
        };
      }
    }
  }

  const kUsed = getKFactor(state.honor, state.daysElapsed);
  let outcome: DayHistoryEntry['outcome'];
  let rolloverEloDelta = 0;
  let nextStreak = state.streak;
  let nextLongestStreak = state.longestStreak;
  let nextFreezes = state.freezes;
  let freezeAwarded = false;
  let nextHonor = state.honor;
  let nextLedger = state.eloLedger ?? [];

  const completionRatio =
    scheduledIds.size > 0
      ? completedIds.filter((id) => scheduledIds.has(id)).length / scheduledIds.size
      : completedIds.length > 0
      ? 1
      : 0;

  if (state.isWarmupDay) {
    outcome = 'warmup';
    if (completedIds.length > 0) {
      nextStreak = Math.max(1, state.streak + 1);
      nextLongestStreak = Math.max(nextLongestStreak, nextStreak);
    }
  } else if (innActive) {
    outcome = 'inn';
  } else if (completedIds.length > 0 || scheduledIds.size === 0) {
    // Consistent day (or rest day with 0 habits scheduled)
    outcome = 'consistent';
    if (completedIds.length > 0) {
      nextStreak = state.streak + 1;
      nextLongestStreak = Math.max(nextLongestStreak, nextStreak);
      if (nextStreak % FREEZE_STREAK_INTERVAL === 0 && nextFreezes < MAX_FREEZES) {
        nextFreezes += 1;
        freezeAwarded = true;
      }
      const dayScore100 = Math.round(clamp(55 + completionRatio * 45, 55, 100));
      nextHonor = round2(
        clamp(state.honor * HONOR_EMA_KEEP + dayScore100 * HONOR_EMA_NEW, MIN_HONOR_V2, MAX_HONOR_V2)
      );
    }
  } else if (state.freezes > 0) {
    // Missed day protected by Streak Freeze Shield
    outcome = 'freeze';
    nextFreezes = state.freezes - 1;
    rolloverEloDelta = SHIELD_MISSED_DAY_LOSS_CAP;
    const afterShieldElo = round2(Math.max(ELO_FLOOR_V2, state.elo + rolloverEloDelta));
    nextLedger = appendLedger(nextLedger, {
      id: makeLedgerId('shd'),
      date: closedDate,
      timestamp: new Date().toISOString(),
      type: 'shield',
      label: 'Freeze Shield protected streak',
      delta: round2(afterShieldElo - state.elo),
      eloAfter: afterShieldElo,
    });
  } else {
    // Unprotected missed day
    outcome = 'missed';
    nextStreak = 0;
    const rawLoss = -Math.round(clamp(kUsed * 0.55, 8, 16));
    rolloverEloDelta = rawLoss;
    nextHonor = round2(clamp(state.honor * HONOR_EMA_KEEP + 0 * HONOR_EMA_NEW, MIN_HONOR_V2, MAX_HONOR_V2));
    const afterMissElo = round2(Math.max(ELO_FLOOR_V2, state.elo + rolloverEloDelta));
    nextLedger = appendLedger(nextLedger, {
      id: makeLedgerId('mis'),
      date: closedDate,
      timestamp: new Date().toISOString(),
      type: 'rollover',
      label: `Missed day (${closedDate})`,
      delta: round2(afterMissElo - state.elo),
      eloAfter: afterMissElo,
    });
  }

  const finalElo = round2(Math.max(ELO_FLOOR_V2, state.elo + rolloverEloDelta));
  const netDayDelta = round2(finalElo - eloStartOfDay);

  const entry: DayHistoryEntry = {
    date: closedDate,
    outcome,
    eloStart: eloStartOfDay,
    eloEnd: finalElo,
    eloDelta: netDayDelta,
    honorEnd: nextHonor,
    streakEnd: nextStreak,
    freezesEnd: nextFreezes,
    kFactorUsed: kUsed,
    completedHabitIds: completedIds,
    randomChallengeCompletedId: state.today.randomChallengeCompleted
      ? state.today.randomChallengeHabitId
      : null,
    freezeAwarded,
    compositeScore: round2(completionRatio),
    innProtected: outcome === 'inn',
  };

  return {
    ...state,
    isWarmupDay: false,
    simulatedHour: null,
    elo: finalElo,
    honor: nextHonor,
    streak: nextStreak,
    longestStreak: nextLongestStreak,
    freezes: nextFreezes,
    daysElapsed: state.daysElapsed + 1,
    history: [...state.history, entry],
    eloSeries:
      state.eloSeries.length > 0 && state.eloSeries[state.eloSeries.length - 1].date === closedDate
        ? [...state.eloSeries.slice(0, -1), { date: closedDate, elo: finalElo }]
        : [...state.eloSeries, { date: closedDate, elo: finalElo }],
    lastActiveDate: targetNextDate,
    habitStats: nextHabitStats,
    eloLedger: nextLedger,
    today: {
      date: targetNextDate,
      completedDeltas: {},
      randomChallengeHabitId: null,
      randomChallengeBonusDelta: null,
      randomChallengeCompleted: false,
      habitProgress: {},
      focusEloAwarded: 0,
      urgeEloAwarded: 0,
      rewardedHabitIds: [],
    },
  };
}

/** Catch up across any missed calendar days using Unified Elo Engine v3. */
export function catchUpMissedDaysV3(
  state: UserState,
  currentDate: string = formatDateKey()
): UserState {
  if (!state.onboarded) {
    return {
      ...state,
      today: { ...state.today, date: currentDate },
      lastActiveDate: currentDate,
    };
  }
  const gap = diffCalendarDays(state.today.date, currentDate);
  if (gap <= 0) return state;
  const safeGap = Math.min(gap, 365);
  let nextState = state;
  for (let i = 0; i < safeGap; i++) {
    const stepNextDate = i === safeGap - 1 ? currentDate : addDays(nextState.today.date, 1);
    nextState = applyUnifiedDailyRollover(nextState, stepNextDate);
  }
  return nextState;
}
