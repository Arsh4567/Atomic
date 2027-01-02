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
export type CreatorOrigin = 'huberman' | 'shamani' | 'giang' | 'core';
export type ChronotypeId = 'am_shifted' | 'biphasic' | 'pm_shifted';
export type HabitPackId =
  | 'circadian_sleep'
  | 'digital_detox_bookends'
  | 'amcc_micro_sucks'
  | 'builder_proof_of_work'
  | 'offline_connection_voice';

export interface HabitPackDefinition {
  id: HabitPackId;
  title: string;
  subtitle: string;
  habitIds: string[];
}

export interface HabitSystemStep {
  id: string;
  title: string;
  instruction: string;
  durationSeconds: number;
}

export interface SystemMeta {
  id: string;
  name: string;
  description: string;
  source: 'imported' | 'custom' | 'empty';
  loadedAt: string; // ISO string
  targetDailyCount?: number;
}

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
  /** Optional custom 3D icon path (e.g. /icons/habits/morning-water.webp) */
  icon?: string;
  /** Optional Elo v2 behavioral metadata */
  circadianPhase?: BiologicalPhase;
  limbicFriction?: LimbicFriction;
  defaultLimbicFriction?: LimbicFriction;
  isMicroSuck?: boolean;
  isMicroSuckCandidate?: boolean;
  scrollReplacement?: boolean;
  estimatedMinutes?: number;
  creatorOrigin?: CreatorOrigin;
  category?: string;
  /** Optional System guided session metadata */
  durationSeconds?: number;
  systemTag?: string;
  steps?: HabitSystemStep[];
  /** Advanced Habit Tracker metadata */
  trackingMode?: HabitTrackingMode;
  targetCount?: number;
  targetUnit?: string;
  /** Scheduled days of week: 0=Sun .. 6=Sat. Undefined or empty means every day. */
  scheduleDays?: number[];
}

export type HabitTrackingMode = 'check' | 'timer' | 'counter';

export type EloLedgerEntryType =
  | 'habit'
  | 'focus'
  | 'rewire'
  | 'rollover'
  | 'shield'
  | 'slip'
  | 'bonus';

export interface EloLedgerEntry {
  id: string;
  date: string; // YYYY-MM-DD
  timestamp: string; // ISO string
  type: EloLedgerEntryType;
  label: string;
  delta: number;
  eloAfter: number;
  habitId?: string;
}

export interface HabitStat {
  currentStreak: number;
  bestStreak: number;
  totalCompletions: number;
  lastCompletedDate: string | null;
  /** Up to last 14 scheduled day outcomes: 1 = completed, 0 = missed */
  recent14: Array<0 | 1>;
  /** 0-100 rolling mastery score */
  masteryPct: number;
}

export interface OnboardingAnswers {
  selfDescription: string;
  maxPushups: number;
  hobbiesOrSkills: string;
  strengths: string;
  weaknesses: string;
}

export interface ChronotypeProfile {
  id: ChronotypeId;
  label: string;
  shortLabel: string;
  wakeTime: string;
  bedTime: string;
  phase1Window: string;
  phase2Window: string;
  phase3Window: string;
  peakFocusLabel: string;
  description: string;
}

export interface ReclaimedLifeEstimate {
  dailyHoursCut: number;
  yearlyHours: number;
  booksRead: number;
  deepWorkSessions: number;
  daysReclaimed: number;
}

export interface OnboardingResult {
  startingElo: number;
  primaryBottleneck: string;
  selectedHabitIds: string[];
  source: 'gemini' | 'local-fallback';
  fallbackReason?: string;
  /** Optional Onboarding 2.0 enrichment */
  chronotype?: ChronotypeProfile;
  identityHypothesis?: string;
  culprits?: string[];
  dailyScrollHours?: number;
  dailyHoursCut?: number;
  warmupEnabled?: boolean;
  commitments?: string[];
  habitFrictions?: Record<string, LimbicFriction>;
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
  /** Advanced Habit Tracker: counter progress per habitId for today */
  habitProgress?: Record<string, number>;
  /** Unified Elo v3 daily caps to prevent farming */
  focusEloAwarded?: number;
  urgeEloAwarded?: number;
  /** Habit IDs that already granted XP/Coins today (prevents Done->Undo->Done farming) */
  rewardedHabitIds?: string[];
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
  /** Date-scoped YYYY-MM-DD override so Shutdown Ritual dims to Dusk only for tonight */
  shutdownDuskDate?: string | null;
}

export type FocusSoundPreset = 'none' | 'brown' | 'pink' | 'beta_pulse' | 'gamma_40hz';
export type FocusAudioIntensity = 'low' | 'medium' | 'adhd_boost';
export type FocusGapMode = 'off' | 'skill' | 'deep';
export type FocusChamberPhase = 'setup' | 'gaze_lock' | 'active' | 'cooldown';

export interface FocusTierPreset {
  id: '15_5' | '25_5' | '50_10' | '90_20';
  label: string;
  focusMinutes: number;
  breakMinutes: number;
  subtitle: string;
}

export interface FocusSessionRecord {
  id: string;
  completedAt: string; // ISO string
  durationMinutes: number;
  intention: string;
  /** Optional Phase 5 Ultradian & Living Portfolio fields */
  status?: 'completed' | 'abandoned';
  kind?: 'focus' | 'nsdr';
  breakMinutes?: number;
  strictMode?: boolean;
  tabSwitches?: number;
  estimatedTaxMinutes?: number;
  soundPreset?: FocusSoundPreset;
  gapMode?: FocusGapMode;
  resumeNote?: string;
}

export type UrgeOutcome = 'surfed' | 'redirected' | 'slipped';

export type UrgeEmotionTrigger =
  | 'Bored'
  | 'Anxious'
  | 'Overwhelmed'
  | 'Tired'
  | 'Lonely'
  | 'Autopilot Habit'
  | 'Avoiding Hard Task';

export type UrgeInterventionType =
  | 'physiological_sigh'
  | 'panoramic_vision'
  | 'mirror_checkin'
  | 'intention_typing'
  | 'grounding_333';

export type UrgeEventOutcome =
  | 'surfed'
  | 'honest_slip_cargo'
  | 'honest_slip_only'
  | 'bypassed';

export type PositiveCargoAction =
  | '10 Pushups / Squats'
  | 'Drink Full Glass of Water'
  | '2 Physiological Sighs'
  | 'Walk Outside 2 Min'
  | 'Write 1 Failure-Resume Line';

export interface UrgeEventRecord {
  id: string;
  timestamp: string; // ISO string
  dateKey: string; // YYYY-MM-DD local date
  targetApp: string;
  source?: string;
  emotionTrigger: UrgeEmotionTrigger | string;
  interventionType: UrgeInterventionType;
  waitSeconds: number;
  outcome: UrgeEventOutcome;
  positiveCargoAction?: PositiveCargoAction | string;
  note?: string;
  eloCredited?: boolean;
  reinterventionMinutes?: number;
}

export interface UrgeSettings {
  basePauseSeconds: 15 | 30 | 45 | 60;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
}

export interface ReInterventionReminder {
  app: string;
  durationMinutes: 5 | 10 | 15;
  startedAt: string; // ISO
  remindAt: string; // ISO
  trigger: string;
}

export interface ParsedInterceptParams {
  app: string;
  rawApp: string;
  source: string;
  suggestedMode: 'standard' | 'full60';
}

export interface UrgeLogEntry {
  id: string;
  timestamp: string; // ISO string
  trigger: string;
  outcome: UrgeOutcome;
  durationSeconds: number;
  /** Optional Phase 4 metadata */
  targetApp?: string;
  interventionType?: UrgeInterventionType;
  eventOutcome?: UrgeEventOutcome;
  positiveCargoAction?: string;
  note?: string;
}

export interface VoiceNoteMeta {
  id: string;
  createdAt: string; // ISO string
  title: string;
  transcript: string;
  durationSeconds: number;
  hasAudio: boolean;
  mimeType: string;
  storagePath?: string;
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

export type ShipLogCategory = 'Work/Study' | 'Body' | 'Craft' | 'Connection';

export interface ShipLogEntry {
  id: string;
  date: string; // YYYY-MM-DD
  timestamp: string; // ISO string
  summary: string;
  category: ShipLogCategory;
  minutesLogged?: number;
}

export interface FailureResumeEntry {
  id: string;
  date: string; // YYYY-MM-DD
  timestamp: string; // ISO string
  trigger: string;
  loophole: string;
  ruleUpgrade: string;
}

export interface MorningPriority {
  id: string;
  title: string;
  estimatedMinutes: number;
}

export interface DailyRitualRecord {
  date: string; // YYYY-MM-DD
  morningCompleted: boolean;
  priorities: MorningPriority[];
  microSuckHabitId: string | null;
  availableHours: number;
  phoneConsumeMinutes: number;
  shutdownCompleted: boolean;
  tomorrowInbox: string;
  closedAt?: string; // ISO string
}

export interface DailyRhythmsState {
  shipLogs: ShipLogEntry[];
  failureResumes: FailureResumeEntry[];
  dailyRituals: Record<string, DailyRitualRecord>;
}

export interface OnboardingMeta {
  chronotypeId?: ChronotypeId;
  identityHypothesis?: string;
  culprits?: string[];
  dailyScrollHours?: number;
  dailyHoursCut?: number;
  habitFrictions?: Record<string, LimbicFriction>;
}

export type MissionDifficulty = 'easy' | 'moderate' | 'hard';
export type MissionCadence = 'daily' | 'weekly' | 'milestone';

export type MissionMetric =
  | 'sessions_today'
  | 'focus_minutes_today'
  | 'focus_minutes_week'
  | 'ship_logs_today'
  | 'morning_ritual_today'
  | 'streak_days'
  | 'urges_surfed_today'
  | 'urges_surfed_total'
  | 'clean_days_no_bypass';

export interface MissionDefinition {
  id: string;
  title: string;
  description: string;
  difficulty: MissionDifficulty;
  cadence: MissionCadence;
  metric: MissionMetric;
  target: number;
  xpReward: number;
  coinReward: number;
  freezeReward: number;
}

export interface CoinLedgerEntry {
  id: string;
  timestamp: string; // ISO string
  amount: number; // positive earn or negative spend
  reason: string;
  source: 'habit' | 'consistency' | 'mission' | 'shop';
}

export interface ProgressionState {
  xp: number;
  level: number;
  coins: number;
  claimedMissionIds: string[];
  lastConsistencyCoinDate?: string | null;
  unlockedItems: string[];
  coinLedger: CoinLedgerEntry[];
  leaderboardOptIn: boolean;
}

export interface LeaderboardEntry {
  userId: string;
  displayName: string;
  elo: number;
  xp: number;
  level: number;
  streak: number;
  isCurrentUser?: boolean;
  isPreview?: boolean;
}

export type AiModelId = 'flamingo' | 'comeback';

export interface AiUsageInfo {
  inputTokens: number;
  outputTokens: number;
  thoughtTokens: number;
  cachedTokens?: number;
  totalTokens: number;
}

export interface AiQuotaSnapshot {
  day: string;
  resetAt: string;
  usedPercent: number;
  remainingPercent: number;
  flamingoAvailable: boolean;
  comebackAvailable: boolean;
  poolExhausted: boolean;
  source: 'supabase' | 'memory' | 'fallback';
}

export interface AiRoadmapPreview {
  planId: string;
  targetId: QuitTargetId;
  title: string;
  rule: string;
  why: string;
  triggers: string[];
  swap: string;
  minutesPerDay: number;
  moneyPerDay: number;
  currency: string;
  careNote?: { level: 'note' | 'doctor'; title: string; text: string };
}

export type AiNavTarget = 'sos' | 'focus' | 'voice' | 'profile' | 'settings';
export type AiModalTarget = 'urge_wave' | 'elo_ledger' | 'install_guide';
export type AiComebackAnchorId =
  | 'morning_primer'
  | 'deep_output'
  | 'circadian_shutdown'
  | 'weekly_calibration';

export type AiAppAction =
  | {
      type: 'start_focus';
      minutes: number;
      taskName?: string;
      soundPreset?: FocusSoundPreset;
      autoStart?: boolean;
    }
  | {
      type: 'control_focus';
      command: 'pause' | 'resume' | 'reset';
    }
  | {
      type: 'navigate';
      tab: AiNavTarget;
    }
  | {
      type: 'open_modal';
      target: AiModalTarget;
    }
  | {
      type: 'set_theme';
      theme: 'light' | 'dark';
    }
  | {
      type: 'set_sleep_times';
      wakeTime?: string;
      bedTime?: string;
    }
  | {
      type: 'save_tomorrow_step';
      text: string;
    }
  | {
      type: 'add_note';
      title: string;
      text: string;
    }
  | {
      type: 'toggle_comeback_anchor';
      anchorId: AiComebackAnchorId;
      done?: boolean;
    }
  | {
      type: 'set_comeback_mode';
      chaosFloorActive?: boolean;
      plannedRestToday?: boolean;
      bedtimeCutoff?: string;
      workingTier?: number;
    }
  | {
      type: 'add_capstone_milestone';
      label: string;
    }
  | {
      type: 'create_comeback_plan';
      trackId: ComebackTrackId;
      title?: string;
      wish: string;
      outcome: string;
      innerObstacle: string;
      ifThenPlan: string;
      capstoneTitle?: string;
      bedtimeCutoff?: string;
      workingTier?: number;
    }
  | {
      type: 'mark_quit_clean';
    }
  | {
      type: 'view';
    }
  | {
      type: 'generate_roadmap';
      targetId?: string;
      customName?: string;
      rule?: string;
      why?: string;
      triggers?: string[];
      swap?: string;
      minutesPerDay?: number;
      moneyPerDay?: number;
      currency?: string;
    };

export interface AiActionReceipt {
  id: string;
  kind:
    | 'focus'
    | 'navigate'
    | 'modal'
    | 'theme'
    | 'settings'
    | 'roadmap'
    | 'anchor'
    | 'note'
    | 'clean'
    | 'info'
    | 'skipped';
  label: string;
  detail?: string;
  openTab?: AiNavTarget;
  openModal?: AiModalTarget;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string; // ISO string
  source?: 'gemini' | 'local';
  model?: AiModelId;
  usage?: AiUsageInfo;
  thinkingSummary?: string;
  latencyMs?: number;
  roadmapPreview?: AiRoadmapPreview;
  actionReceipts?: AiActionReceipt[];
  actions?: Array<{
    kind: 'added' | 'edited' | 'deleted' | 'swapped' | 'viewed' | 'roadmap' | 'skipped';
    label: string;
  }>;
}

export interface AiChatThread {
  id: string;
  title: string;
  model: AiModelId;
  messages: AssistantMessage[];
  interactionIds: Partial<Record<AiModelId, string>>;
  createdAt: string;
  updatedAt: string;
}

export type ProfileEffectId =
  | 'none'
  | 'aurora_shimmer'
  | 'rising_embers'
  | 'sakura_drift'
  | 'prism_sparkle'
  | 'neon_pulse'
  | 'starlight_drift'
  | 'frost_shimmer'
  | 'holo_sheen';

export interface ProfileCustomization {
  username: string;
  displayName: string;
  bio: string;
  avatarDataUrl: string | null;
  bannerId: string;
  frameId: string;
  effectId: ProfileEffectId;
}

export interface PublicProfile {
  userId: string;
  username: string | null;
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  bannerId: string;
  frameId: string;
  effectId: ProfileEffectId;
  elo: number;
  streak: number;
  longestStreak: number;
  honor: number;
  level: number;
  topCrest: string | null;
  updatedAt: string;
}

export interface FriendshipRecord {
  id: string;
  requesterId: string;
  addresseeId: string;
  status: 'pending' | 'accepted';
  createdAt: string;
  profile: PublicProfile;
}

export interface DirectMessage {
  id: string;
  senderId: string;
  receiverId: string;
  body: string;
  createdAt: string;
  readAt: string | null;
}

export type DuelMetric = 'focus_minutes' | 'streak_days' | 'elo_gain';
export type DuelDurationDays = 1 | 3 | 7;
export type DuelStatus = 'pending' | 'active' | 'completed' | 'declined';

export interface FriendDuel {
  id: string;
  challengerId: string;
  opponentId: string;
  metric: DuelMetric;
  title: string;
  durationDays: DuelDurationDays;
  status: DuelStatus;
  challengerStart: number;
  challengerCurrent: number;
  opponentStart: number;
  opponentCurrent: number;
  startedAt: string | null;
  endsAt: string | null;
  winnerId: string | null;
  createdAt: string;
  updatedAt: string;
  opponentProfile: PublicProfile;
}

export type SyncStatus = 'guest' | 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export type QuitTargetId =
  | 'scrolling'
  | 'gaming'
  | 'latenight'
  | 'adult'
  | 'nicotine'
  | 'junkfood'
  | 'caffeine'
  | 'gambling'
  | 'shopping'
  | 'cannabis'
  | 'alcohol'
  | 'drugs'
  | 'custom';

export type QuitDayMark = 'clean' | 'slip';

export interface QuitStepRecord {
  doneAt: string;
  note?: string;
}

export interface QuitSlip {
  id: string;
  /** Local day the slip belongs to (YYYY-MM-DD) */
  date: string;
  at: string;
  trigger: string;
  /** What the person will do differently next time */
  lesson: string;
}

/** One walk along the quit roadmap. Only the newest plan without `endedAt` is active. */
export interface QuitPlan {
  id: string;
  targetId: QuitTargetId;
  /** Name written by the person when targetId is 'custom' */
  customName?: string;
  startDate: string;
  /** What counts as a clean day, in the person's words */
  rule: string;
  why: string;
  triggers: string[];
  swap: string;
  minutesPerDay: number;
  moneyPerDay: number;
  currency: string;
  days: Record<string, QuitDayMark>;
  steps: Record<string, QuitStepRecord>;
  slips: QuitSlip[];
  /** Highest clean-day milestone already celebrated */
  celebrated: number;
  createdAt: string;
  endedAt?: string;
}


export type AutopsyInternalState =
  | 'stressed'
  | 'bored'
  | 'lonely'
  | 'tired'
  | 'anxious'
  | 'overwhelmed'
  | 'celebrating'
  | 'autopilot';

export type AutopsyLoophole =
  | 'phone_in_reach'
  | 'late_night_alone'
  | 'no_swap_ready'
  | 'ignored_first_urge'
  | 'social_pressure'
  | 'skip_after_dip'
  | 'other';

export interface SlipAutopsyPatch {
  id: string;
  planId: string;
  date: string; // YYYY-MM-DD
  createdAt: string; // ISO string
  internalState: AutopsyInternalState;
  contextTag: string;
  wantingRatingBefore: number; // 1..10
  likingRatingAfter: number; // 1..10
  loopholeCode: AutopsyLoophole;
  environmentalFix: string;
  ifThenRule: string;
  /** 3 days: date+1, date+2, date+3 -> held? */
  checkpoints: Record<string, boolean>;
  status: 'active' | 'patch_held' | 'needs_stronger_friction';
}

export type ComebackTrackId =
  | 'exam_deep_study'
  | 'builder_career_sprint'
  | 'fitness_energy_rebuild'
  | 'digital_monk'
  | 'custom_2027';

export interface ComebackWoop {
  wish: string;
  outcome: string;
  innerObstacle: string;
  ifThenPlan: string;
}

export interface ComebackCapstoneMilestone {
  id: string;
  label: string;
  done: boolean;
}

export type ComebackCalibrationAction =
  | 'PROGRESS_OVERLOAD'
  | 'CONSOLIDATE_HOLD'
  | 'DEESCALATE_AND_AUDIT';

export interface ComebackFrictionRating {
  week: number;
  score: 1 | 2 | 3 | 4 | 5;
  date: string; // YYYY-MM-DD
}

export interface ComebackCalibrationDecision {
  week: number;
  action: ComebackCalibrationAction;
  frictionReason?: string;
  at: string; // ISO string
}

export interface ComebackRoadmapState {
  trackId: ComebackTrackId;
  title: string;
  startDate: string; // YYYY-MM-DD
  bedtimeCutoff: string; // HH:MM, default '21:30'
  woop: ComebackWoop;
  capstoneTitle: string;
  capstoneMilestones: ComebackCapstoneMilestone[];
  workingTier: number; // 0..7
  preDeloadEarnedUpgrade: boolean;
  chaosFloorActive: boolean;
  reentryFloorDaysLeft: number; // 0..2
  dailyAnchors: Record<string, Record<string, boolean>>;
  deepMinutesByDate: Record<string, number>;
  frictionRatings: ComebackFrictionRating[];
  lastCalibrationWeek: number;
  lastDecision?: ComebackCalibrationDecision;
  plannedRestDates: string[];
  updatedAt?: string; // ISO string for deterministic cloud merge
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
  onboardingMeta?: OnboardingMeta;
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
  /** Optional Phase 6 Daily Rhythms (Ship Log, Failure Resume, Morning/Shutdown Rituals) */
  dailyRhythms?: DailyRhythmsState;
  /** Optional loaded high-productivity System metadata */
  systemMeta?: SystemMeta | null;
  /** Optional side-feature progression (XP, Coins, Missions, Leaderboard opt-in) */
  progression?: ProgressionState;
  /** Optional Profile Studio customization (banner, frame, effect, bio, avatar, username) */
  profileCustomization?: ProfileCustomization;
  /** Unified Elo v3 transparent ledger (newest first, capped at 120 entries) */
  eloLedger?: EloLedgerEntry[];
  /** Per-habit streak and rolling 14-day mastery stats */
  habitStats?: Record<string, HabitStat>;
  /** Quit roadmaps, newest first. Private: never sent to the AI coach or shown to friends */
  quitPlans?: QuitPlan[];
  /** One-time Outstand mascot tutorial completed or skipped (synced so it never repeats) */
  outstandTourDone?: boolean;
  /** Phase 1: 72-hour tactical patches from Slip Autopsy (private, never sent to AI) */
  slipAutopsyPatches?: SlipAutopsyPatch[];
  /** Phase 2: 12-week periodized comeback roadmap state */
  comebackRoadmap?: ComebackRoadmapState;
}
