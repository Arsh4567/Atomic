export type HabitPillar =
  | 'Body & Energy'
  | 'Focus & Mind'
  | 'Discipline & Order'
  | 'Social & Voice'
  | 'Skill & Growth';

export type HabitTier = 1 | 2 | 3 | 4;
export type HabitTierLabel = 'Tiny' | 'Standard' | 'Hard' | 'Elite';
export type HabitElo = 600 | 1000 | 1400 | 1800;
export type HabitContextTag = 'Solo' | 'Daily' | 'Study' | 'Work' | 'Public';
export type HabitTimeWindow = 'morning' | 'evening' | 'anytime';

export interface Habit {
  id: string;
  pillar: HabitPillar;
  tier: HabitTier;
  tierLabel: HabitTierLabel;
  habitElo: HabitElo;
  name: string;
  actionSpec: string;
  timeNeeded: string;
  coreBenefit: string;
  fixesProblem: string;
  contextTag: HabitContextTag;
  timeWindow: HabitTimeWindow;
}

export interface OnboardingAnswers {
  selfDescription: string;
  maxPushups: number;
  hobbiesOrSkills: string;
  strengths: string;
  weaknesses: string;
}

export interface OnboardingResult {
  startingElo: number;
  primaryBottleneck: string;
  selectedHabitIds: string[];
  source: 'gemini' | 'local-fallback';
  fallbackReason?: string;
}

export type DayOutcome = 'consistent' | 'freeze' | 'missed' | 'warmup';

export interface DayHistoryEntry {
  date: string; // YYYY-MM-DD local date
  outcome: DayOutcome;
  eloStart: number;
  eloEnd: number;
  eloDelta: number;
  honorEnd: number;
  streakEnd: number;
  freezesEnd: number;
  kFactorUsed: number;
  completedHabitIds: string[];
  randomChallengeCompletedId: string | null;
  freezeAwarded: boolean;
}

export interface TodayLog {
  date: string; // YYYY-MM-DD
  /** Map of habitId -> exact Elo delta granted when checked today */
  completedDeltas: Record<string, number>;
  /** Random challenge rolled for today */
  randomChallengeHabitId: string | null;
  /** Exact bonus Elo granted if random challenge was completed today (always 3 or absent) */
  randomChallengeBonusDelta: number | null;
  /** Whether a random challenge was completed today (limit 1 per day) */
  randomChallengeCompleted: boolean;
}

export interface EloHistoryPoint {
  date: string;
  elo: number;
  label?: string;
}

export interface UserState {
  version: 1;
  onboarded: boolean;
  /** True on the exact calendar day onboarding finishes (zero-penalty warmup day) */
  isWarmupDay: boolean;
  /** Optional simulated local hour (0-23) for Developer Test Controls */
  simulatedHour: number | null;
  primaryBottleneck: string;
  onboardingSource: 'gemini' | 'local-fallback' | null;
  onboardingAnswers: OnboardingAnswers | null;
  elo: number;
  startingElo: number;
  honor: number; // 0 to 100
  streak: number;
  longestStreak: number;
  freezes: number; // 0 to 5
  /** Number of completed daily rollovers (0..6 = provisional Days 1..7 with K=32 and ?) */
  daysElapsed: number;
  assignedHabitIds: string[]; // 3 to 5 main priority habits
  today: TodayLog;
  history: DayHistoryEntry[];
  eloSeries: EloHistoryPoint[];
  catalog: Habit[];
  lastActiveDate: string; // YYYY-MM-DD
}
