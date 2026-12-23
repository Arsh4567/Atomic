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

export type LimbicFriction = 1 | 2 | 3 | 4 | 5;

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
  /** Optional Elo v2 behavioral metadata */
  circadianPhase?: BiologicalPhase;
  limbicFriction?: LimbicFriction;
  isMicroSuck?: boolean;
  category?: string;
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

export type DayOutcome = 'consistent' | 'freeze' | 'missed' | 'warmup' | 'inn';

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
  /** Optional Elo v2 telemetry for calm insights */
  compositeScore?: number;
  flowSurgeTriggered?: boolean;
  surgeBonus?: number;
  microSuckBonus?: number;
  innProtected?: boolean;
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
  /** Optional Elo v2 daily signals */
  deepFocusMinutes?: number;
  urgesSurfed?: number;
  urgesTotal?: number;
  sacredMorningDone?: boolean;
  sacredEveningDone?: boolean;
  microSuckDone?: boolean;
  microSuckResistance?: LimbicFriction | null;
  honestSlipsWithCargo?: number;
  honestSlipsNoCargo?: number;
  lockBypasses?: number;
  flowSurgeTriggered?: boolean;
  surgeBonus?: number;
}

export interface EloHistoryPoint {
  date: string;
  elo: number;
  label?: string;
}

export type CircadianThemeMode = 'daylight' | 'dusk' | 'monk';
export type ThemePreference = 'auto' | CircadianThemeMode;
export type BiologicalPhase = 1 | 2 | 3;

export interface CircadianPreferences {
  wakeTime: string; // HH:MM (24h local), default '07:00'
  bedTime: string; // HH:MM (24h local), default '22:30'
  autoCircadian: boolean;
  themePreference: ThemePreference;
  monkModeActive: boolean;
}

export interface FocusSessionRecord {
  id: string;
  completedAt: string; // ISO string
  durationMinutes: number;
  intention: string;
}

export type UrgeOutcome = 'surfed' | 'redirected' | 'slipped';

export interface UrgeLogEntry {
  id: string;
  timestamp: string; // ISO string
  trigger: string;
  outcome: UrgeOutcome;
  durationSeconds: number;
}

export interface VoiceNoteMeta {
  id: string;
  createdAt: string; // ISO string
  title: string;
  transcript: string;
  durationSeconds: number;
  hasAudio: boolean;
  mimeType: string;
}

export type SlipEventType = 'honestSlipWithCargo' | 'honestSlipNoCargo' | 'lockBypassCheat';

export interface SlipLogEntry {
  id: string;
  date: string; // YYYY-MM-DD
  timestamp: string; // ISO string
  type: SlipEventType;
  positiveCargo?: string;
  trigger?: string;
  eloDelta: number;
  honorDelta: number;
}

export interface InnModeState {
  active: boolean;
  startDate: string | null; // YYYY-MM-DD
  endDate: string | null; // YYYY-MM-DD
  reason?: string;
}

export interface MicroSuckTracker {
  habitId: string | null;
  consecutiveLowResistanceDays: number;
  lastRatedDate: string | null; // YYYY-MM-DD
  lastResistance: LimbicFriction | null;
  graduationPrompted: boolean;
}

export interface FlowSurgeResult {
  flowSurgeTriggered: boolean;
  surgeBonus: number;
  multiplier: number;
}

export type AkrasiaRuleType =
  | 'screen_time_budget'
  | 'bedtime_curfew'
  | 'min_focus_sprint'
  | 'commitment_contract';

export type AkrasiaStricterDirection = 'lower' | 'higher' | 'boolean';

export interface AkrasiaRule {
  id: string;
  type: AkrasiaRuleType;
  label: string;
  value: number;
  unit: string;
  locked: boolean;
  stricterDirection: AkrasiaStricterDirection;
  createdAt: string; // ISO string
  updatedAt: string; // ISO string
}

export interface AkrasiaPendingChange {
  id: string;
  ruleId: string;
  kind: 'weaken' | 'delete';
  proposedValue?: number;
  requestedAt: string; // ISO string
  effectiveAt: string; // ISO string (requestedAt + 7 days)
  reason?: string;
}

export interface AkrasiaState {
  rules: AkrasiaRule[];
  pendingQueue: AkrasiaPendingChange[];
}

export interface DailyScoringV2Input {
  date: string;
  prevElo: number;
  prevHonor: number;
  prevStreak: number;
  prevLongestStreak?: number;
  prevFreezes: number;
  activeHabitCount: number;
  completedHabitCount: number;
  dailyTarget?: number | null;
  challengeElo?: number;
  focusMinutes?: number;
  urgesSurfed?: number;
  urgesTotal?: number;
  bothSacredBookends?: boolean;
  microSuckDone?: boolean;
  honestSlipsWithCargo?: number;
  honestSlipsNoCargo?: number;
  lockBypasses?: number;
  innMode?: InnModeState;
  rng?: () => number;
  surgeSeed?: string;
}

export interface DailyScoringV2Result {
  date: string;
  dailyTarget: number;
  metDailyGoal: boolean;
  innProtected: boolean;
  outcome: DayOutcome;
  kFactor: number;
  expectedScore: number;
  compositeScore: number;
  baseDelta: number;
  flowSurgeTriggered: boolean;
  surgeBonus: number;
  surgeMultiplier: number;
  microSuckBonus: number;
  slipEloDelta: number;
  totalEloDelta: number;
  eloAfter: number;
  honorTarget: number;
  nextHonor: number;
  nextStreak: number;
  nextLongestStreak: number;
  nextFreezes: number;
  freezeConsumed: boolean;
  freezeAwarded: boolean;
}

export interface UserState {
  version: 1 | 2;
  schemaVersion: 2;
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
  assignedHabitIds: string[]; // up to 6 main priority habits
  today: TodayLog;
  history: DayHistoryEntry[];
  eloSeries: EloHistoryPoint[];
  catalog: Habit[];
  lastActiveDate: string; // YYYY-MM-DD
  circadian: CircadianPreferences;
  focusSessions: FocusSessionRecord[];
  urgeLogs: UrgeLogEntry[];
  voiceNotes: VoiceNoteMeta[];
  /** Optional Elo v2 Anti-Addiction engine state */
  innMode?: InnModeState;
  akrasia?: AkrasiaState;
  microSuckTracker?: MicroSuckTracker;
  slipLogs?: SlipLogEntry[];
  dailyTargetOverride?: number | null;
}
