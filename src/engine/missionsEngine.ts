import { formatDateKey, MAX_CREDITED_URGES_PER_DAY, MAX_FREEZES } from './eloEngine';
import type {
  CoinLedgerEntry,
  LeaderboardEntry,
  MissionDefinition,
  ProgressionState,
  UserState,
} from '../types';

export const HABIT_SESSION_XP = 25;
export const HABIT_SESSION_COINS = 8;
export const CONSISTENCY_DAILY_XP = 50;
export const CONSISTENCY_DAILY_COINS = 20;
export const URGE_SURFED_XP = 10;
export const URGE_SURFED_COINS = 5;

export const DEFAULT_PROGRESSION_STATE: ProgressionState = {
  xp: 0,
  level: 1,
  coins: 0,
  claimedMissionIds: [],
  lastConsistencyCoinDate: null,
  unlockedItems: [],
  coinLedger: [],
  leaderboardOptIn: false,
};

export interface CoinShopItem {
  id: string;
  name: string;
  description: string;
  cost: number;
  category: 'consumable' | 'crest' | 'title';
}

export const COIN_SHOP_ITEMS: CoinShopItem[] = [
  {
    id: 'save_shield',
    name: 'Save Shield (+1 Freeze)',
    description: 'Protects your streak on a sick or busy day (up to 5 held).',
    cost: 100,
    category: 'consumable',
  },
  {
    id: 'crest_architect',
    name: 'System Architect',
    description: 'A crest for your profile.',
    cost: 120,
    category: 'crest',
  },
  {
    id: 'crest_monolith',
    name: 'Obsidian Monolith',
    description: 'A crest for your profile.',
    cost: 240,
    category: 'crest',
  },
  {
    id: 'crest_ascendant',
    name: 'Quiet Ascendant',
    description: 'The rarest crest for your profile.',
    cost: 400,
    category: 'crest',
  },
];

export const MISSIONS_CATALOG: MissionDefinition[] = [
  // Easy (XP + Coins only)
  {
    id: 'daily_session_1',
    title: 'Finish a timed habit',
    description: 'Finish one habit with its timer today.',
    difficulty: 'easy',
    cadence: 'daily',
    metric: 'sessions_today',
    target: 1,
    xpReward: 35,
    coinReward: 15,
    freezeReward: 0,
  },
  {
    id: 'daily_focus_15',
    title: '15 minutes of focus',
    description: 'Use the Focus timer for 15 minutes today.',
    difficulty: 'easy',
    cadence: 'daily',
    metric: 'focus_minutes_today',
    target: 15,
    xpReward: 40,
    coinReward: 20,
    freezeReward: 0,
  },
  {
    id: 'daily_urge_1',
    title: 'Beat one urge',
    description: 'Resist an urge and log it in Rewire.',
    difficulty: 'easy',
    cadence: 'daily',
    metric: 'urges_surfed_today',
    target: 1,
    xpReward: 30,
    coinReward: 15,
    freezeReward: 0,
  },
  // Moderate (+1 Freeze reward)
  {
    id: 'milestone_streak_3',
    title: '3-day streak',
    description: 'Do a habit 3 days in a row.',
    difficulty: 'moderate',
    cadence: 'milestone',
    metric: 'streak_days',
    target: 3,
    xpReward: 120,
    coinReward: 50,
    freezeReward: 1,
  },
  {
    id: 'milestone_focus_60',
    title: 'One hour of focus',
    description: '60 minutes in the Focus timer this week.',
    difficulty: 'moderate',
    cadence: 'weekly',
    metric: 'focus_minutes_week',
    target: 60,
    xpReward: 140,
    coinReward: 60,
    freezeReward: 1,
  },
  {
    id: 'milestone_urges_3',
    title: 'Beat three urges',
    description: 'Log 3 resisted urges in Rewire.',
    difficulty: 'moderate',
    cadence: 'milestone',
    metric: 'urges_surfed_total',
    target: 3,
    xpReward: 130,
    coinReward: 55,
    freezeReward: 1,
  },
  // Hard (+1 to +2 Freeze reward)
  {
    id: 'milestone_streak_7',
    title: '7-day streak',
    description: 'Do a habit 7 days in a row.',
    difficulty: 'hard',
    cadence: 'milestone',
    metric: 'streak_days',
    target: 7,
    xpReward: 280,
    coinReward: 120,
    freezeReward: 2,
  },
  {
    id: 'milestone_focus_180',
    title: 'Three hours of focus',
    description: '180 minutes in the Focus timer this week.',
    difficulty: 'hard',
    cadence: 'weekly',
    metric: 'focus_minutes_week',
    target: 180,
    xpReward: 260,
    coinReward: 110,
    freezeReward: 1,
  },
  {
    id: 'milestone_clean_7',
    title: 'A clean week',
    description: '7 steady days in a row without skipping a pause.',
    difficulty: 'hard',
    cadence: 'milestone',
    metric: 'clean_days_no_bypass',
    target: 7,
    xpReward: 300,
    coinReward: 140,
    freezeReward: 2,
  },
];

export function computeLevelFromXp(xp: number): number {
  const safeXp = Math.max(0, Math.floor(Number.isFinite(xp) ? xp : 0));
  return Math.floor(Math.sqrt(safeXp / 100)) + 1;
}

export function getLevelProgress(xp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPct: number;
} {
  const safeXp = Math.max(0, Math.floor(Number.isFinite(xp) ? xp : 0));
  const level = computeLevelFromXp(safeXp);
  const currentLevelXp = (level - 1) * (level - 1) * 100;
  const nextLevelXp = level * level * 100;
  const span = Math.max(100, nextLevelXp - currentLevelXp);
  return {
    level,
    currentLevelXp,
    nextLevelXp,
    progressPct: Math.min(100, Math.max(0, Math.round(((safeXp - currentLevelXp) / span) * 100))),
  };
}

export function getProgression(state: UserState): ProgressionState {
  const base = state.progression ?? DEFAULT_PROGRESSION_STATE;
  const xp = Math.max(0, Math.floor(Number.isFinite(base.xp) ? base.xp : 0));
  return {
    xp,
    level: computeLevelFromXp(xp),
    coins: Math.max(0, Math.floor(Number.isFinite(base.coins) ? base.coins : 0)),
    claimedMissionIds: Array.isArray(base.claimedMissionIds) ? base.claimedMissionIds : [],
    lastConsistencyCoinDate: base.lastConsistencyCoinDate ?? null,
    unlockedItems: Array.isArray(base.unlockedItems) ? base.unlockedItems : [],
    coinLedger: Array.isArray(base.coinLedger) ? base.coinLedger.slice(0, 40) : [],
    leaderboardOptIn: base.leaderboardOptIn === true,
  };
}

function getIsoWeekKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  const dayNum = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((dt.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getMissionClaimKey(mission: MissionDefinition, dateKey: string): string {
  if (mission.cadence === 'daily') return `daily:${dateKey}:${mission.id}`;
  if (mission.cadence === 'weekly') return `weekly:${getIsoWeekKey(dateKey)}:${mission.id}`;
  return `milestone:${mission.id}`;
}

export function getMissionProgress(state: UserState, mission: MissionDefinition): number {
  const today = state.today.date;
  const toLocalDateKey = (iso: string): string => {
    const dt = new Date(iso);
    return Number.isNaN(dt.getTime()) ? '' : formatDateKey(dt);
  };

  switch (mission.metric) {
    case 'sessions_today':
      return Object.keys(state.today.completedDeltas).length;
    case 'focus_minutes_today':
      return state.focusSessions
        .filter((s) => s.status !== 'abandoned' && s.kind !== 'nsdr' && toLocalDateKey(s.completedAt) === today)
        .reduce((sum, s) => sum + s.durationMinutes, 0);
    case 'focus_minutes_week': {
      const week = getIsoWeekKey(today);
      return state.focusSessions
        .filter((s) => {
          if (s.status === 'abandoned' || s.kind === 'nsdr') return false;
          const day = toLocalDateKey(s.completedAt);
          return day !== '' && getIsoWeekKey(day) === week;
        })
        .reduce((sum, s) => sum + s.durationMinutes, 0);
    }
    case 'ship_logs_today':
      return (state.dailyRhythms?.shipLogs ?? []).filter((s) => s.date === today).length;
    case 'morning_ritual_today':
      return state.dailyRhythms?.dailyRituals?.[today]?.morningCompleted ? 1 : 0;
    case 'streak_days':
      return state.streak;
    case 'urges_surfed_today':
      return state.today.urgesSurfed ?? 0;
    case 'urges_surfed_total':
      return state.urgeLogs.filter((u) => (u.eventOutcome ? u.eventOutcome === 'surfed' : u.outcome === 'surfed')).length;
    case 'clean_days_no_bypass': {
      if ((state.today.lockBypasses ?? 0) > 0) return 0;
      const bypassDates = new Set(
        (state.slipLogs ?? []).filter((l) => l.type === 'lockBypassCheat').map((l) => l.date)
      );
      // Count back from the latest closed day and stop at the first break
      let run = 0;
      for (let i = state.history.length - 1; i >= 0; i--) {
        const day = state.history[i];
        if (day.outcome !== 'consistent' || bypassDates.has(day.date)) break;
        run += 1;
      }
      return run;
    }
  }
}

function appendLedger(
  ledger: CoinLedgerEntry[],
  amount: number,
  reason: string,
  source: CoinLedgerEntry['source'],
  nowIso: string
): CoinLedgerEntry[] {
  const entry: CoinLedgerEntry = {
    id: `cn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: nowIso,
    amount,
    reason,
    source,
  };
  return [entry, ...ledger].slice(0, 40);
}

/** Award XP and Coins after completing a guided habit session (plus daily consistency bonus once/day). */
export function awardSessionRewards(
  state: UserState,
  habitName: string,
  nowIso: string = new Date().toISOString()
): { state: UserState; xpEarned: number; coinsEarned: number; consistencyBonus: boolean } {
  const prog = getProgression(state);
  let xpEarned = HABIT_SESSION_XP;
  let coinsEarned = HABIT_SESSION_COINS;
  let ledger = appendLedger(prog.coinLedger, HABIT_SESSION_COINS, `Completed ${habitName}`, 'habit', nowIso);
  let lastConsistencyCoinDate = prog.lastConsistencyCoinDate ?? null;
  let consistencyBonus = false;

  const doneCount = Object.keys(state.today.completedDeltas).length;
  const activeCount = state.assignedHabitIds.length;
  const neededForConsistency = activeCount > 0 ? Math.min(activeCount, Math.max(1, Math.ceil(activeCount * 0.65))) : 1;

  if (activeCount > 0 && doneCount >= neededForConsistency && lastConsistencyCoinDate !== state.today.date) {
    xpEarned += CONSISTENCY_DAILY_XP;
    coinsEarned += CONSISTENCY_DAILY_COINS;
    lastConsistencyCoinDate = state.today.date;
    consistencyBonus = true;
    ledger = appendLedger(ledger, CONSISTENCY_DAILY_COINS, 'Daily consistency bonus', 'consistency', nowIso);
  }

  const nextXp = prog.xp + xpEarned;
  return {
    state: {
      ...state,
      progression: {
        ...prog,
        xp: nextXp,
        level: computeLevelFromXp(nextXp),
        coins: prog.coins + coinsEarned,
        lastConsistencyCoinDate,
        coinLedger: ledger,
      },
    },
    xpEarned,
    coinsEarned,
    consistencyBonus,
  };
}

/** Claim a completed mission reward idempotently (awards XP, Coins, and optional Freeze Shields). */
export function claimMissionReward(
  state: UserState,
  missionId: string,
  nowIso: string = new Date().toISOString()
): {
  state: UserState;
  claimed: boolean;
  xpEarned: number;
  coinsEarned: number;
  freezesEarned: number;
} {
  const mission = MISSIONS_CATALOG.find((m) => m.id === missionId);
  if (!mission) {
    return { state, claimed: false, xpEarned: 0, coinsEarned: 0, freezesEarned: 0 };
  }
  const prog = getProgression(state);
  const claimKey = getMissionClaimKey(mission, state.today.date);
  if (prog.claimedMissionIds.includes(claimKey)) {
    return { state, claimed: false, xpEarned: 0, coinsEarned: 0, freezesEarned: 0 };
  }
  const progress = getMissionProgress(state, mission);
  if (progress < mission.target) {
    return { state, claimed: false, xpEarned: 0, coinsEarned: 0, freezesEarned: 0 };
  }

  const nextXp = prog.xp + mission.xpReward;
  const nextCoins = prog.coins + mission.coinReward;
  const nextFreezes = Math.min(MAX_FREEZES, state.freezes + mission.freezeReward);
  const freezesEarned = nextFreezes - state.freezes;

  return {
    state: {
      ...state,
      freezes: nextFreezes,
      progression: {
        ...prog,
        xp: nextXp,
        level: computeLevelFromXp(nextXp),
        coins: nextCoins,
        claimedMissionIds: [claimKey, ...prog.claimedMissionIds].slice(0, 120),
        coinLedger: appendLedger(
          prog.coinLedger,
          mission.coinReward,
          `Mission: ${mission.title}`,
          'mission',
          nowIso
        ),
      },
    },
    claimed: true,
    xpEarned: mission.xpReward,
    coinsEarned: mission.coinReward,
    freezesEarned,
  };
}

/** Missions that are finished and still waiting to be claimed. */
export function countClaimableMissions(state: UserState): number {
  const claimed = new Set(getProgression(state).claimedMissionIds);
  return MISSIONS_CATALOG.filter(
    (m) =>
      !claimed.has(getMissionClaimKey(m, state.today.date)) && getMissionProgress(state, m) >= m.target
  ).length;
}

/** Award XP and Coins for beating an urge (first 3 a day, matching the daily Elo cap). */
export function awardUrgeSurfedRewards(
  state: UserState,
  nowIso: string = new Date().toISOString()
): { state: UserState; xpEarned: number; coinsEarned: number } {
  if ((state.today.urgesSurfed ?? 0) > MAX_CREDITED_URGES_PER_DAY) {
    return { state, xpEarned: 0, coinsEarned: 0 };
  }
  const prog = getProgression(state);
  const nextXp = prog.xp + URGE_SURFED_XP;
  return {
    state: {
      ...state,
      progression: {
        ...prog,
        xp: nextXp,
        level: computeLevelFromXp(nextXp),
        coins: prog.coins + URGE_SURFED_COINS,
        coinLedger: appendLedger(
          prog.coinLedger,
          URGE_SURFED_COINS,
          'Rewired a bad habit loop',
          'habit',
          nowIso
        ),
      },
    },
    xpEarned: URGE_SURFED_XP,
    coinsEarned: URGE_SURFED_COINS,
  };
}

export const QUIT_STEP_XP = 20;
export const QUIT_CLEAN_DAY_XP = 15;
export const QUIT_STEP_COINS = 6;
export const QUIT_CLEAN_DAY_COINS = 4;

/** XP and Coins for the quit roadmap. Elo is left alone, so nobody is ranked on their recovery. */
export function awardQuitRewards(
  state: UserState,
  kind: 'step' | 'clean-day',
  nowIso: string = new Date().toISOString()
): { state: UserState; xpEarned: number; coinsEarned: number } {
  const prog = getProgression(state);
  const xpEarned = kind === 'step' ? QUIT_STEP_XP : QUIT_CLEAN_DAY_XP;
  const coinsEarned = kind === 'step' ? QUIT_STEP_COINS : QUIT_CLEAN_DAY_COINS;
  const xp = prog.xp + xpEarned;
  return {
    state: {
      ...state,
      progression: {
        ...prog,
        xp,
        level: computeLevelFromXp(xp),
        coins: prog.coins + coinsEarned,
        coinLedger: appendLedger(
          prog.coinLedger,
          coinsEarned,
          kind === 'step' ? 'Roadmap step' : 'Clean day',
          'habit',
          nowIso
        ),
      },
    },
    xpEarned,
    coinsEarned,
  };
}

/** Spend Coins on Save Shields (up to MAX_FREEZES) or cosmetic profile crests. */
export function purchaseCoinShopItem(
  state: UserState,
  itemId: string,
  nowIso: string = new Date().toISOString()
): { state: UserState; purchased: boolean; itemName?: string; error?: string } {
  const item = COIN_SHOP_ITEMS.find((i) => i.id === itemId);
  if (!item) return { state, purchased: false, error: 'Item not found.' };
  const prog = getProgression(state);

  if (item.category === 'consumable' && item.id === 'save_shield') {
    if (state.freezes >= MAX_FREEZES) {
      return { state, purchased: false, error: `You already hold the max ${MAX_FREEZES} Save Shields.` };
    }
    if (prog.coins < item.cost) {
      return { state, purchased: false, error: `Need ${item.cost - prog.coins} more Coins.` };
    }
    return {
      state: {
        ...state,
        freezes: Math.min(MAX_FREEZES, state.freezes + 1),
        progression: {
          ...prog,
          coins: prog.coins - item.cost,
          coinLedger: appendLedger(prog.coinLedger, -item.cost, 'Bought Save Shield', 'shop', nowIso),
        },
      },
      purchased: true,
      itemName: item.name,
    };
  }

  if (prog.unlockedItems.includes(item.id)) {
    return { state, purchased: false, error: 'Already unlocked.' };
  }
  if (prog.coins < item.cost) {
    return { state, purchased: false, error: `Need ${item.cost - prog.coins} more Coins.` };
  }
  return {
    state: {
      ...state,
      progression: {
        ...prog,
        coins: prog.coins - item.cost,
        unlockedItems: [...prog.unlockedItems, item.id],
        coinLedger: appendLedger(prog.coinLedger, -item.cost, `Unlocked ${item.name}`, 'shop', nowIso),
      },
    },
    purchased: true,
    itemName: item.name,
  };
}

/** Build a calm, clearly labeled local benchmark leaderboard merged with the user's real stats. */
export function buildPreviewLeaderboard(
  state: UserState,
  displayName: string
): LeaderboardEntry[] {
  const prog = getProgression(state);
  const current: LeaderboardEntry = {
    userId: 'me',
    displayName: displayName || 'You',
    elo: Math.round(state.elo),
    xp: prog.xp,
    level: prog.level,
    streak: state.streak,
    isCurrentUser: true,
  };
  const benchmarks: LeaderboardEntry[] = [
    { userId: 'bench_1', displayName: 'Cohort Anchor A', elo: 1240, xp: 1450, level: 4, streak: 14, isPreview: true },
    { userId: 'bench_2', displayName: 'Cohort Anchor B', elo: 1090, xp: 780, level: 3, streak: 7, isPreview: true },
    { userId: 'bench_3', displayName: 'Cohort Anchor C', elo: 940, xp: 320, level: 2, streak: 4, isPreview: true },
  ];
  return [...benchmarks, current].sort((a, b) => b.xp - a.xp || b.elo - a.elo);
}

/** Unlock a Profile Studio cosmetic (banner, frame, or live effect) using EloHabit Coins. */
export function purchaseProfileCosmetic(
  state: UserState,
  unlockKey: string,
  itemName: string,
  cost: number,
  nowIso: string = new Date().toISOString()
): { state: UserState; purchased: boolean; error?: string } {
  const prog = getProgression(state);
  if (cost <= 0 || prog.unlockedItems.includes(unlockKey)) {
    return { state, purchased: true };
  }
  if (prog.coins < cost) {
    return { state, purchased: false, error: `Need ${cost - prog.coins} more Coins.` };
  }
  return {
    state: {
      ...state,
      progression: {
        ...prog,
        coins: prog.coins - cost,
        unlockedItems: [...prog.unlockedItems, unlockKey],
        coinLedger: appendLedger(prog.coinLedger, -cost, `Unlocked ${itemName}`, 'shop', nowIso),
      },
    },
    purchased: true,
  };
}
