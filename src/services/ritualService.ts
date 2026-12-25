import { addDays, formatDateKey } from '../engine/eloEngine';
import type {
  DailyRitualRecord,
  DailyRhythmsState,
  FailureResumeEntry,
  Habit,
  MorningPriority,
  ShipLogCategory,
  ShipLogEntry,
  UserState,
} from '../types';

export const OVERWORK_DEEP_FOCUS_LIMIT_MINUTES = 270; // 4.5 hours deliberate-practice limit
export const SHIP_SHARE_STREAK_REQUIRED = 7;
export const IGNITION_DURATION_SECONDS = 30;
export const BASELINE_HABIT_THRESHOLD = 4;

export const SHIP_LOG_CATEGORIES: readonly ShipLogCategory[] = [
  'Work/Study',
  'Body',
  'Craft',
  'Connection',
] as const;

export const DEFAULT_DAILY_RHYTHMS: DailyRhythmsState = {
  shipLogs: [],
  failureResumes: [],
  dailyRituals: {},
};

export function createEmptyDailyRitual(dateKey: string): DailyRitualRecord {
  return {
    date: dateKey,
    morningCompleted: false,
    priorities: [],
    microSuckHabitId: null,
    availableHours: 4,
    phoneConsumeMinutes: 45,
    shutdownCompleted: false,
    tomorrowInbox: '',
  };
}

export function getDailyRhythms(state: Pick<UserState, 'dailyRhythms'>): DailyRhythmsState {
  return state.dailyRhythms ?? DEFAULT_DAILY_RHYTHMS;
}

export function getDailyRitualForDate(
  state: Pick<UserState, 'dailyRhythms'>,
  dateKey: string
): DailyRitualRecord {
  const existing = state.dailyRhythms?.dailyRituals?.[dateKey];
  if (existing) return existing;
  return createEmptyDailyRitual(dateKey);
}

/** Resolve biological phase (1, 2, or 3) for a habit using circadianPhase or timeWindow fallback. */
export function getHabitBiologicalPhase(habit: Habit): 1 | 2 | 3 {
  if (habit.circadianPhase === 1 || habit.circadianPhase === 2 || habit.circadianPhase === 3) {
    return habit.circadianPhase;
  }
  if (habit.timeWindow === 'morning') return 1;
  if (habit.timeWindow === 'evening') return 3;
  return 2;
}

export function parseHabitMinutes(timeNeeded: string): number {
  const m = /(\d+)/.exec(timeNeeded || '');
  if (!m) return 10;
  return Math.max(1, Math.min(180, Number(m[1])));
}

export interface OverworkGuardrailResult {
  totalMinutes: number;
  totalHours: number;
  availableMinutes: number;
  exceedsCap: boolean;
  exceedsAvailable: boolean;
  isOverworked: boolean;
  warning: string | null;
}

/** Sunsama-style calm Overwork Guardrail: flags plans > 4.5h deep focus or > available hours. */
export function evaluateOverworkGuardrail(
  priorities: MorningPriority[],
  availableHours: number
): OverworkGuardrailResult {
  const totalMinutes = priorities.reduce(
    (sum, p) => sum + (Number.isFinite(p.estimatedMinutes) && p.estimatedMinutes > 0 ? Math.round(p.estimatedMinutes) : 0),
    0
  );
  const safeHours = Math.max(0.5, Math.min(16, Number.isFinite(availableHours) ? availableHours : 4));
  const availableMinutes = Math.round(safeHours * 60);
  const exceedsCap = totalMinutes > OVERWORK_DEEP_FOCUS_LIMIT_MINUTES;
  const exceedsAvailable = totalMinutes > availableMinutes;
  const totalHours = Math.round((totalMinutes / 60) * 10) / 10;

  let warning: string | null = null;
  if (exceedsCap && exceedsAvailable) {
    warning = `Planned work (${totalHours}h) exceeds both the 4.5h deep-focus ceiling and your ${safeHours}h available window. Trim one item to protect quality.`;
  } else if (exceedsCap) {
    warning = `Planned work (${totalHours}h) exceeds 4.5h of deliberate focus. Consider moving one priority to tomorrow.`;
  } else if (exceedsAvailable) {
    warning = `Planned work (${totalHours}h) exceeds your ${safeHours}h available window today. Leave breathing room.`;
  }

  return {
    totalMinutes,
    totalHours,
    availableMinutes,
    exceedsCap,
    exceedsAvailable,
    isOverworked: exceedsCap || exceedsAvailable,
    warning,
  };
}

export interface ProducerConsumerRatio {
  producerMinutes: number;
  consumerMinutes: number;
  totalMinutes: number;
  producerPct: number;
  consumerPct: number;
  label: string;
}

/** Compute clean horizontal Producer vs. Consumer ratio meter values. */
export function calculateProducerConsumerRatio(params: {
  focusMinutes: number;
  habitCreationMinutes: number;
  consumerMinutes: number;
}): ProducerConsumerRatio {
  const safeFocus = Number.isFinite(params.focusMinutes) ? params.focusMinutes : 0;
  const safeHabit = Number.isFinite(params.habitCreationMinutes) ? params.habitCreationMinutes : 0;
  const safeConsumer = Number.isFinite(params.consumerMinutes) ? params.consumerMinutes : 0;
  const producer = Math.max(0, Math.round(safeFocus + safeHabit));
  const consumer = Math.max(0, Math.round(safeConsumer));
  const total = producer + consumer;

  if (total === 0) {
    return {
      producerMinutes: 0,
      consumerMinutes: 0,
      totalMinutes: 0,
      producerPct: 50,
      consumerPct: 50,
      label: 'No minutes logged yet',
    };
  }

  const producerPct = Math.round((producer / total) * 100);
  const consumerPct = 100 - producerPct;
  return {
    producerMinutes: producer,
    consumerMinutes: consumer,
    totalMinutes: total,
    producerPct,
    consumerPct,
    label: `${producerPct}% Producer · ${consumerPct}% Consumer`,
  };
}

/** Count consecutive calendar days with at least 1 Ship Log entry. */
export function getConsecutiveShipStreak(
  shipLogs: ShipLogEntry[],
  todayDate: string = formatDateKey()
): number {
  const shippedDates = new Set(shipLogs.map((entry) => entry.date));
  let cursor = todayDate;
  if (!shippedDates.has(cursor)) {
    // Allow yesterday's streak to stay alive until today is logged
    const yesterday = addDays(todayDate, -1);
    if (!shippedDates.has(yesterday)) {
      return 0;
    }
    cursor = yesterday;
  }

  let streak = 0;
  while (shippedDates.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export interface ProofShareStatus {
  unlocked: boolean;
  streakDays: number;
  requiredDays: number;
  remainingDays: number;
  label: string;
}

/** Proof-Gated Sharing: unlock minimalist share card ONLY after 7 consecutive shipped days. */
export function isProofShareUnlocked(
  shipLogs: ShipLogEntry[],
  todayDate: string = formatDateKey()
): ProofShareStatus {
  const streakDays = getConsecutiveShipStreak(shipLogs, todayDate);
  const unlocked = streakDays >= SHIP_SHARE_STREAK_REQUIRED;
  const remainingDays = Math.max(0, SHIP_SHARE_STREAK_REQUIRED - streakDays);

  return {
    unlocked,
    streakDays,
    requiredDays: SHIP_SHARE_STREAK_REQUIRED,
    remainingDays,
    label: unlocked
      ? `${streakDays} consecutive days shipped · Sharing unlocked`
      : `${streakDays}/${SHIP_SHARE_STREAK_REQUIRED} days shipped to unlock sharing`,
  };
}

/** Toggle Sacred 30-Minute Phone-Free Wake or Sleep bookend directly inside state.today. */
export function toggleSacredBookend(
  state: UserState,
  which: 'morning' | 'evening'
): UserState {
  if (which === 'morning') {
    return {
      ...state,
      today: {
        ...state.today,
        sacredMorningDone: !state.today.sacredMorningDone,
      },
    };
  }
  return {
    ...state,
    today: {
      ...state.today,
      sacredEveningDone: !state.today.sacredEveningDone,
    },
  };
}

/** Save Sunsama Morning Planning Ritual & bind today's aMCC Micro-Suck habit ID. */
export function completeMorningRitual(
  state: UserState,
  input: {
    priorities: MorningPriority[];
    microSuckHabitId: string | null;
    availableHours: number;
  }
): UserState {
  const dateKey = state.today.date;
  const rhythms = getDailyRhythms(state);
  const current = getDailyRitualForDate(state, dateKey);

  const nextRitual: DailyRitualRecord = {
    ...current,
    date: dateKey,
    morningCompleted: true,
    priorities: input.priorities
      .filter((p) => p.title.trim().length > 0)
      .slice(0, 3)
      .map((p) => ({
        id: p.id,
        title: p.title.trim().slice(0, 120),
        estimatedMinutes: Math.max(
          5,
          Math.min(240, Math.round(Number.isFinite(p.estimatedMinutes) ? p.estimatedMinutes : 25))
        ),
      })),
    microSuckHabitId: input.microSuckHabitId,
    availableHours: Math.max(
      0.5,
      Math.min(16, Number.isFinite(input.availableHours) ? input.availableHours : 4)
    ),
  };

  const prevTracker = state.microSuckTracker;
  const switchedHabit = prevTracker?.habitId !== input.microSuckHabitId;

  return {
    ...state,
    microSuckTracker: {
      habitId: input.microSuckHabitId,
      consecutiveLowResistanceDays: switchedHabit ? 0 : prevTracker?.consecutiveLowResistanceDays ?? 0,
      lastRatedDate: switchedHabit ? null : prevTracker?.lastRatedDate ?? null,
      lastResistance: switchedHabit ? null : prevTracker?.lastResistance ?? null,
      graduationPrompted: switchedHabit ? false : prevTracker?.graduationPrompted ?? false,
    },
    dailyRhythms: {
      ...rhythms,
      dailyRituals: {
        ...rhythms.dailyRituals,
        [dateKey]: nextRitual,
      },
    },
  };
}

/** Append a daily proof-of-work Ship Log entry ("Build, Don't Talk"). */
export function addShipLogEntry(
  state: UserState,
  input: {
    summary: string;
    category: ShipLogCategory;
    minutesLogged?: number;
    now?: Date;
  }
): UserState {
  const trimmed = input.summary.trim().slice(0, 220);
  if (!trimmed) return state;
  const now = input.now ?? new Date();
  const dateKey = state.today.date;
  const rhythms = getDailyRhythms(state);

  const entry: ShipLogEntry = {
    id: `ship-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
    date: dateKey,
    timestamp: now.toISOString(),
    summary: trimmed,
    category: input.category,
    minutesLogged:
      typeof input.minutesLogged === 'number' && Number.isFinite(input.minutesLogged) && input.minutesLogged > 0
        ? Math.round(input.minutesLogged)
        : undefined,
  };

  return {
    ...state,
    dailyRhythms: {
      ...rhythms,
      shipLogs: [entry, ...rhythms.shipLogs].slice(0, 365),
    },
  };
}

/** Update today's estimated or logged phone consumption minutes. */
export function updateTodayConsumerMinutes(state: UserState, minutes: number): UserState {
  const dateKey = state.today.date;
  const rhythms = getDailyRhythms(state);
  const current = getDailyRitualForDate(state, dateKey);
  const safeMins = Math.max(0, Math.min(960, Math.round(Number.isFinite(minutes) ? minutes : 0)));

  return {
    ...state,
    dailyRhythms: {
      ...rhythms,
      dailyRituals: {
        ...rhythms.dailyRituals,
        [dateKey]: {
          ...current,
          phoneConsumeMinutes: safeMins,
        },
      },
    },
  };
}

/** Append a structured Failure Resume entry (Date | Trigger | Loophole | Rule Upgrade). */
export function addFailureResumeEntry(
  state: UserState,
  input: {
    trigger: string;
    loophole: string;
    ruleUpgrade: string;
    now?: Date;
  }
): UserState {
  const trigger = input.trigger.trim().slice(0, 200);
  const loophole = input.loophole.trim().slice(0, 240);
  const ruleUpgrade = input.ruleUpgrade.trim().slice(0, 240);
  if (!trigger || !ruleUpgrade) return state;

  const now = input.now ?? new Date();
  const rhythms = getDailyRhythms(state);
  const entry: FailureResumeEntry = {
    id: `fr-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
    date: state.today.date,
    timestamp: now.toISOString(),
    trigger,
    loophole: loophole || 'Unlogged environment friction',
    ruleUpgrade,
  };

  return {
    ...state,
    dailyRhythms: {
      ...rhythms,
      failureResumes: [entry, ...rhythms.failureResumes].slice(0, 200),
    },
  };
}

/** Filter private Failure Resume ledger cleanly across all fields. */
export function searchFailureResumes(
  entries: FailureResumeEntry[],
  query: string
): FailureResumeEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return entries;
  return entries.filter(
    (e) =>
      e.date.toLowerCase().includes(q) ||
      e.trigger.toLowerCase().includes(q) ||
      e.loophole.toLowerCase().includes(q) ||
      e.ruleUpgrade.toLowerCase().includes(q)
  );
}

/** Complete End-of-Day Shutdown Ritual & gently enter Phase-3 Dusk mode. */
export function completeShutdownRitual(
  state: UserState,
  input: { tomorrowInbox: string; now?: Date }
): UserState {
  const dateKey = state.today.date;
  const now = input.now ?? new Date();
  const rhythms = getDailyRhythms(state);
  const current = getDailyRitualForDate(state, dateKey);

  return {
    ...state,
    circadian: {
      ...state.circadian,
      shutdownDuskDate: dateKey,
    },
    dailyRhythms: {
      ...rhythms,
      dailyRituals: {
        ...rhythms.dailyRituals,
        [dateKey]: {
          ...current,
          shutdownCompleted: true,
          tomorrowInbox: input.tomorrowInbox.trim().slice(0, 500),
          closedAt: now.toISOString(),
        },
      },
    },
  };
}

/** Pure state transitions for inline 30-second ignition micro-timer. */
export type IgnitionPhase = 'idle' | 'running' | 'complete';

export function nextIgnitionState(
  phase: IgnitionPhase,
  action: 'start' | 'tick' | 'reset',
  secondsLeft: number
): { phase: IgnitionPhase; secondsLeft: number } {
  if (action === 'reset') {
    return { phase: 'idle', secondsLeft: IGNITION_DURATION_SECONDS };
  }
  if (action === 'start') {
    return { phase: 'running', secondsLeft: IGNITION_DURATION_SECONDS };
  }
  if (phase !== 'running') {
    return { phase, secondsLeft };
  }
  const nextSec = Math.max(0, secondsLeft - 1);
  if (nextSec === 0) {
    return { phase: 'complete', secondsLeft: 0 };
  }
  return { phase: 'running', secondsLeft: nextSec };
}

/** Build minimalist proof-of-work text card (gated by 7-day Ship Log streak). */
export function buildProofOfWorkShareText(
  latestShip: ShipLogEntry,
  streakDays: number,
  elo: number
): string {
  return [
    `EloHabit · ${streakDays}-Day Proof of Work`,
    `Shipped (${latestShip.category}): ${latestShip.summary}`,
    `Rating: ${Math.round(elo)} · Build, don't talk.`,
  ].join('\n');
}
