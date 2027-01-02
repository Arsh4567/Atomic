import { MAX_CREDITED_URGES_PER_DAY } from './eloEngine';
import type {
  CoinLedgerEntry,
  MissionDefinition,
  ProgressionState,
  UserState,
} from '../types';

export const HABIT_SESSION_XP = 25;
export const HABIT_SESSION_COINS = 8;
const URGE_SURFED_XP = 10;
const URGE_SURFED_COINS = 5;
const QUIT_STEP_XP = 20;
const QUIT_CLEAN_DAY_XP = 15;
const QUIT_STEP_COINS = 6;
const QUIT_CLEAN_DAY_COINS = 4;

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

interface CoinShopItem {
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

/** Unlock a Profile Studio cosmetic (banner, frame, or live effect) using EloHabit Coins. */
export function purchaseProfileCosmetic(
  state: UserState,
  unlockKey: string,
  itemName: string,
  cost: number,
  nowIso: string = new Date().toISOString()
): { state: UserState; purchased: boolean; error?: string } {
  const prog = getProgression(state);
  if (!Number.isFinite(cost)) {
    return { state, purchased: false, error: 'Invalid item cost.' };
  }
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
