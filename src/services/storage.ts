import { DEFAULT_HABITS_CATALOG, validateHabitsCatalogJson } from '../data/habitsCatalog';
import {
  catchUpMissedDays,
  createFreshState,
  DEFAULT_CIRCADIAN_PREFS,
  DEFAULT_INN_MODE,
  DEFAULT_MICRO_SUCK_TRACKER,
  formatDateKey,
  MAX_ACTIVE_HABITS,
  MAX_FREEZES,
  MAX_HONOR,
  MIN_HONOR,
} from '../engine/eloEngine';
import { DEFAULT_AKRASIA_STATE } from '../engine/akrasiaEngine';
import type {
  AkrasiaPendingChange,
  AkrasiaRule,
  AkrasiaRuleType,
  AkrasiaState,
  AkrasiaStricterDirection,
  CircadianPreferences,
  DailyRitualRecord,
  DailyRhythmsState,
  FailureResumeEntry,
  FocusSessionRecord,
  Habit,
  InnModeState,
  LimbicFriction,
  MicroSuckTracker,
  MorningPriority,
  ShipLogCategory,
  ShipLogEntry,
  SlipEventType,
  SlipLogEntry,
  ThemePreference,
  UrgeLogEntry,
  UrgeOutcome,
  UserState,
  VoiceNoteMeta,
} from '../types';

export const STORAGE_KEY = 'elohabit.state.v2';
export const LEGACY_STORAGE_KEY_V1 = 'elohabit.state.v1';
export const CATALOG_STORAGE_KEY = 'elohabit.catalog.v1';
export const CURRENT_SCHEMA_VERSION = 2;

const TIME_HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const VALID_THEME_PREFS = new Set<ThemePreference>(['auto', 'daylight', 'dusk', 'monk']);
const VALID_URGE_OUTCOMES = new Set<UrgeOutcome>(['surfed', 'redirected', 'slipped']);
const VALID_SLIP_TYPES = new Set<SlipEventType>([
  'honestSlipWithCargo',
  'honestSlipNoCargo',
  'lockBypassCheat',
]);
const VALID_AKRASIA_TYPES = new Set<AkrasiaRuleType>([
  'screen_time_budget',
  'bedtime_curfew',
  'min_focus_sprint',
  'commitment_contract',
]);
const VALID_AKRASIA_DIRECTIONS = new Set<AkrasiaStricterDirection>(['lower', 'higher', 'boolean']);
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

// Module-level reference cache to avoid redundant JSON serialization of the large catalog on every daily tap.
let lastSavedCatalogRef: Habit[] | null = null;
let lastSavedStateJson: string | null = null;

function getStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

function loadStoredCatalog(storage: Storage): Habit[] | null {
  try {
    const raw = storage.getItem(CATALOG_STORAGE_KEY);
    if (!raw) return null;
    const check = validateHabitsCatalogJson(raw);
    return check.valid && check.habits ? check.habits : null;
  } catch {
    return null;
  }
}

function normalizeCircadian(raw: unknown): CircadianPreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_CIRCADIAN_PREFS };
  }
  const obj = raw as Record<string, unknown>;
  const wakeTime =
    typeof obj.wakeTime === 'string' && TIME_HHMM_RE.test(obj.wakeTime)
      ? obj.wakeTime
      : DEFAULT_CIRCADIAN_PREFS.wakeTime;
  const bedTime =
    typeof obj.bedTime === 'string' && TIME_HHMM_RE.test(obj.bedTime)
      ? obj.bedTime
      : DEFAULT_CIRCADIAN_PREFS.bedTime;
  const autoCircadian =
    typeof obj.autoCircadian === 'boolean'
      ? obj.autoCircadian
      : DEFAULT_CIRCADIAN_PREFS.autoCircadian;
  const themePreference =
    typeof obj.themePreference === 'string' && VALID_THEME_PREFS.has(obj.themePreference as ThemePreference)
      ? (obj.themePreference as ThemePreference)
      : DEFAULT_CIRCADIAN_PREFS.themePreference;
  const monkModeActive =
    typeof obj.monkModeActive === 'boolean'
      ? obj.monkModeActive
      : themePreference === 'monk';

  return {
    wakeTime,
    bedTime,
    autoCircadian,
    themePreference,
    monkModeActive,
  };
}

function normalizeFocusSessions(raw: unknown): FocusSessionRecord[] {
  if (!Array.isArray(raw)) return [];
  const out: FocusSessionRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (
      typeof rec.id === 'string' &&
      typeof rec.completedAt === 'string' &&
      typeof rec.durationMinutes === 'number' &&
      Number.isFinite(rec.durationMinutes) &&
      rec.durationMinutes > 0
    ) {
      const entry: FocusSessionRecord = {
        id: rec.id,
        completedAt: rec.completedAt,
        durationMinutes: Math.round(rec.durationMinutes),
        intention: typeof rec.intention === 'string' ? rec.intention : '',
      };
      if (rec.status === 'completed' || rec.status === 'abandoned') entry.status = rec.status;
      if (rec.kind === 'focus' || rec.kind === 'nsdr') entry.kind = rec.kind;
      if (typeof rec.breakMinutes === 'number' && Number.isFinite(rec.breakMinutes) && rec.breakMinutes >= 0) {
        entry.breakMinutes = Math.round(rec.breakMinutes);
      }
      if (typeof rec.strictMode === 'boolean') entry.strictMode = rec.strictMode;
      if (typeof rec.tabSwitches === 'number' && Number.isFinite(rec.tabSwitches) && rec.tabSwitches >= 0) {
        entry.tabSwitches = Math.floor(rec.tabSwitches);
      }
      if (
        typeof rec.estimatedTaxMinutes === 'number' &&
        Number.isFinite(rec.estimatedTaxMinutes) &&
        rec.estimatedTaxMinutes >= 0
      ) {
        entry.estimatedTaxMinutes = Math.round(rec.estimatedTaxMinutes * 10) / 10;
      }
      if (
        rec.soundPreset === 'none' ||
        rec.soundPreset === 'brown' ||
        rec.soundPreset === 'pink' ||
        rec.soundPreset === 'beta_pulse' ||
        rec.soundPreset === 'gamma_40hz'
      ) {
        entry.soundPreset = rec.soundPreset;
      }
      if (rec.gapMode === 'off' || rec.gapMode === 'skill' || rec.gapMode === 'deep') {
        entry.gapMode = rec.gapMode;
      }
      if (typeof rec.resumeNote === 'string' && rec.resumeNote.trim()) {
        entry.resumeNote = rec.resumeNote.trim().slice(0, 240);
      }
      out.push(entry);
    }
  }
  return out.slice(0, 200);
}

function normalizeUrgeLogs(raw: unknown): UrgeLogEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: UrgeLogEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (
      typeof rec.id === 'string' &&
      typeof rec.timestamp === 'string' &&
      typeof rec.outcome === 'string' &&
      VALID_URGE_OUTCOMES.has(rec.outcome as UrgeOutcome)
    ) {
      out.push({
        id: rec.id,
        timestamp: rec.timestamp,
        trigger: typeof rec.trigger === 'string' ? rec.trigger : 'Unspecified',
        outcome: rec.outcome as UrgeOutcome,
        durationSeconds:
          typeof rec.durationSeconds === 'number' && Number.isFinite(rec.durationSeconds)
            ? Math.max(0, Math.round(rec.durationSeconds))
            : 0,
      });
    }
  }
  return out.slice(0, 300);
}

function normalizeVoiceNotes(raw: unknown): VoiceNoteMeta[] {
  if (!Array.isArray(raw)) return [];
  const out: VoiceNoteMeta[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.id === 'string' && typeof rec.createdAt === 'string') {
      out.push({
        id: rec.id,
        createdAt: rec.createdAt,
        title: typeof rec.title === 'string' && rec.title.trim() ? rec.title.trim() : 'Reflection',
        transcript: typeof rec.transcript === 'string' ? rec.transcript : '',
        durationSeconds:
          typeof rec.durationSeconds === 'number' && Number.isFinite(rec.durationSeconds)
            ? Math.max(0, Math.round(rec.durationSeconds))
            : 0,
        hasAudio: Boolean(rec.hasAudio),
        mimeType: typeof rec.mimeType === 'string' ? rec.mimeType : 'audio/webm',
      });
    }
  }
  return out.slice(0, 200);
}

function normalizeInnMode(raw: unknown): InnModeState {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_INN_MODE };
  }
  const obj = raw as Record<string, unknown>;
  const startDate =
    typeof obj.startDate === 'string' && DATE_KEY_RE.test(obj.startDate) ? obj.startDate : null;
  const endDate =
    typeof obj.endDate === 'string' && DATE_KEY_RE.test(obj.endDate) ? obj.endDate : null;
  const reason = typeof obj.reason === 'string' && obj.reason.trim() ? obj.reason.trim() : '';
  return reason
    ? { active: Boolean(obj.active), startDate, endDate, reason }
    : { active: Boolean(obj.active), startDate, endDate };
}

function normalizeMicroSuckTracker(raw: unknown): MicroSuckTracker {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_MICRO_SUCK_TRACKER };
  }
  const obj = raw as Record<string, unknown>;
  const rawRes = typeof obj.lastResistance === 'number' ? Math.round(obj.lastResistance) : null;
  const lastResistance =
    rawRes !== null && rawRes >= 1 && rawRes <= 5 ? (rawRes as LimbicFriction) : null;
  return {
    habitId: typeof obj.habitId === 'string' ? obj.habitId : null,
    consecutiveLowResistanceDays:
      typeof obj.consecutiveLowResistanceDays === 'number' &&
      Number.isFinite(obj.consecutiveLowResistanceDays)
        ? Math.max(0, Math.floor(obj.consecutiveLowResistanceDays))
        : 0,
    lastRatedDate:
      typeof obj.lastRatedDate === 'string' && DATE_KEY_RE.test(obj.lastRatedDate)
        ? obj.lastRatedDate
        : null,
    lastResistance,
    graduationPrompted: Boolean(obj.graduationPrompted),
  };
}

function normalizeSlipLogs(raw: unknown): SlipLogEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: SlipLogEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (
      typeof rec.id === 'string' &&
      typeof rec.date === 'string' &&
      DATE_KEY_RE.test(rec.date) &&
      typeof rec.timestamp === 'string' &&
      typeof rec.type === 'string' &&
      VALID_SLIP_TYPES.has(rec.type as SlipEventType) &&
      typeof rec.eloDelta === 'number' &&
      Number.isFinite(rec.eloDelta) &&
      typeof rec.honorDelta === 'number' &&
      Number.isFinite(rec.honorDelta)
    ) {
      out.push({
        id: rec.id,
        date: rec.date,
        timestamp: rec.timestamp,
        type: rec.type as SlipEventType,
        positiveCargo: typeof rec.positiveCargo === 'string' ? rec.positiveCargo : undefined,
        trigger: typeof rec.trigger === 'string' ? rec.trigger : undefined,
        eloDelta: rec.eloDelta,
        honorDelta: rec.honorDelta,
      });
    }
  }
  return out.slice(0, 300);
}

function normalizeAkrasia(raw: unknown): AkrasiaState {
  if (!raw || typeof raw !== 'object') {
    return { rules: [], pendingQueue: [] };
  }
  const obj = raw as Record<string, unknown>;
  const rules: AkrasiaRule[] = [];
  if (Array.isArray(obj.rules)) {
    for (const item of obj.rules) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      if (
        typeof rec.id === 'string' &&
        typeof rec.type === 'string' &&
        VALID_AKRASIA_TYPES.has(rec.type as AkrasiaRuleType) &&
        typeof rec.label === 'string' &&
        typeof rec.value === 'number' &&
        Number.isFinite(rec.value) &&
        typeof rec.stricterDirection === 'string' &&
        VALID_AKRASIA_DIRECTIONS.has(rec.stricterDirection as AkrasiaStricterDirection) &&
        typeof rec.createdAt === 'string' &&
        typeof rec.updatedAt === 'string'
      ) {
        rules.push({
          id: rec.id,
          type: rec.type as AkrasiaRuleType,
          label: rec.label,
          value: rec.value,
          unit: typeof rec.unit === 'string' ? rec.unit : '',
          locked: Boolean(rec.locked),
          stricterDirection: rec.stricterDirection as AkrasiaStricterDirection,
          createdAt: rec.createdAt,
          updatedAt: rec.updatedAt,
        });
      }
    }
  }

  const pendingQueue: AkrasiaPendingChange[] = [];
  if (Array.isArray(obj.pendingQueue)) {
    for (const item of obj.pendingQueue) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      if (
        typeof rec.id === 'string' &&
        typeof rec.ruleId === 'string' &&
        (rec.kind === 'weaken' || rec.kind === 'delete') &&
        typeof rec.requestedAt === 'string' &&
        typeof rec.effectiveAt === 'string'
      ) {
        pendingQueue.push({
          id: rec.id,
          ruleId: rec.ruleId,
          kind: rec.kind,
          proposedValue:
            typeof rec.proposedValue === 'number' && Number.isFinite(rec.proposedValue)
              ? rec.proposedValue
              : undefined,
          requestedAt: rec.requestedAt,
          effectiveAt: rec.effectiveAt,
          reason: typeof rec.reason === 'string' ? rec.reason : undefined,
        });
      }
    }
  }

  return rules.length === 0 && pendingQueue.length === 0
    ? { rules: [...DEFAULT_AKRASIA_STATE.rules], pendingQueue: [...DEFAULT_AKRASIA_STATE.pendingQueue] }
    : { rules, pendingQueue };
}

const VALID_SHIP_CATEGORIES = new Set<ShipLogCategory>([
  'Work/Study',
  'Body',
  'Craft',
  'Connection',
]);

function normalizeDailyRhythms(raw: unknown): DailyRhythmsState {
  if (!raw || typeof raw !== 'object') {
    return { shipLogs: [], failureResumes: [], dailyRituals: {} };
  }
  const obj = raw as Record<string, unknown>;

  const shipLogs: ShipLogEntry[] = [];
  if (Array.isArray(obj.shipLogs)) {
    for (const item of obj.shipLogs) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      if (
        typeof rec.id === 'string' &&
        typeof rec.date === 'string' &&
        DATE_KEY_RE.test(rec.date) &&
        typeof rec.summary === 'string' &&
        rec.summary.trim()
      ) {
        const category =
          typeof rec.category === 'string' && VALID_SHIP_CATEGORIES.has(rec.category as ShipLogCategory)
            ? (rec.category as ShipLogCategory)
            : 'Work/Study';
        const entry: ShipLogEntry = {
          id: rec.id,
          date: rec.date,
          timestamp: typeof rec.timestamp === 'string' ? rec.timestamp : new Date().toISOString(),
          summary: rec.summary.trim().slice(0, 220),
          category,
        };
        if (typeof rec.minutesLogged === 'number' && Number.isFinite(rec.minutesLogged) && rec.minutesLogged > 0) {
          entry.minutesLogged = Math.round(rec.minutesLogged);
        }
        shipLogs.push(entry);
      }
    }
  }

  const failureResumes: FailureResumeEntry[] = [];
  if (Array.isArray(obj.failureResumes)) {
    for (const item of obj.failureResumes) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      if (
        typeof rec.id === 'string' &&
        typeof rec.date === 'string' &&
        DATE_KEY_RE.test(rec.date) &&
        typeof rec.trigger === 'string' &&
        typeof rec.ruleUpgrade === 'string'
      ) {
        failureResumes.push({
          id: rec.id,
          date: rec.date,
          timestamp: typeof rec.timestamp === 'string' ? rec.timestamp : new Date().toISOString(),
          trigger: rec.trigger.trim().slice(0, 200),
          loophole: typeof rec.loophole === 'string' ? rec.loophole.trim().slice(0, 240) : '',
          ruleUpgrade: rec.ruleUpgrade.trim().slice(0, 240),
        });
      }
    }
  }

  const dailyRituals: Record<string, DailyRitualRecord> = {};
  if (obj.dailyRituals && typeof obj.dailyRituals === 'object') {
    for (const [k, v] of Object.entries(obj.dailyRituals as Record<string, unknown>)) {
      if (!DATE_KEY_RE.test(k) || !v || typeof v !== 'object') continue;
      const rec = v as Record<string, unknown>;
      const priorities: MorningPriority[] = [];
      if (Array.isArray(rec.priorities)) {
        for (const p of rec.priorities) {
          if (!p || typeof p !== 'object') continue;
          const pr = p as Record<string, unknown>;
          if (typeof pr.id === 'string' && typeof pr.title === 'string') {
            priorities.push({
              id: pr.id,
              title: pr.title.trim().slice(0, 120),
              estimatedMinutes:
                typeof pr.estimatedMinutes === 'number' && Number.isFinite(pr.estimatedMinutes)
                  ? Math.max(5, Math.round(pr.estimatedMinutes))
                  : 30,
            });
          }
        }
      }
      const ritual: DailyRitualRecord = {
        date: k,
        morningCompleted: Boolean(rec.morningCompleted),
        priorities: priorities.slice(0, 3),
        microSuckHabitId: typeof rec.microSuckHabitId === 'string' ? rec.microSuckHabitId : null,
        availableHours:
          typeof rec.availableHours === 'number' && Number.isFinite(rec.availableHours)
            ? Math.max(0.5, Math.min(16, rec.availableHours))
            : 4,
        phoneConsumeMinutes:
          typeof rec.phoneConsumeMinutes === 'number' && Number.isFinite(rec.phoneConsumeMinutes)
            ? Math.max(0, Math.round(rec.phoneConsumeMinutes))
            : 45,
        shutdownCompleted: Boolean(rec.shutdownCompleted),
        tomorrowInbox: typeof rec.tomorrowInbox === 'string' ? rec.tomorrowInbox.slice(0, 500) : '',
      };
      if (typeof rec.closedAt === 'string') ritual.closedAt = rec.closedAt;
      dailyRituals[k] = ritual;
    }
  }

  return {
    shipLogs: shipLogs.slice(0, 365),
    failureResumes: failureResumes.slice(0, 200),
    dailyRituals,
  };
}

export interface ImportSaveResult {
  valid: boolean;
  state?: UserState;
  error?: string;
}

/**
 * Pure, idempotent v1 -> v2 schema migration.
 * Preserves ALL Elo history, habits, shields, streak, Honor, onboarding answers,
 * and catalog while safely initializing v2 circadian & Life OS fields.
 */
export function migrateV1ToV2(
  raw: unknown,
  fallbackCatalog: Habit[] = DEFAULT_HABITS_CATALOG
): ImportSaveResult {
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

  let catalog = fallbackCatalog;
  if (Array.isArray(obj.catalog) && obj.catalog.length >= 3) {
    const check = validateHabitsCatalogJson(JSON.stringify(obj.catalog));
    if (check.valid && check.habits) {
      catalog = check.habits;
    }
  }

  const todayRaw = obj.today as Record<string, unknown>;
  const todayDate =
    typeof todayRaw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(todayRaw.date)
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
    .slice(0, MAX_ACTIVE_HABITS);

  const safeAssigned =
    assignedHabitIds.length >= 3
      ? assignedHabitIds
      : catalog.slice(0, Math.min(4, catalog.length)).map((h) => h.id);

  const state: UserState = {
    version: CURRENT_SCHEMA_VERSION,
    schemaVersion: CURRENT_SCHEMA_VERSION,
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
    startingElo:
      typeof obj.startingElo === 'number' && Number.isFinite(obj.startingElo)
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
        typeof todayRaw.randomChallengeHabitId === 'string'
          ? todayRaw.randomChallengeHabitId
          : null,
      randomChallengeBonusDelta:
        typeof todayRaw.randomChallengeBonusDelta === 'number'
          ? todayRaw.randomChallengeBonusDelta
          : null,
      randomChallengeCompleted: Boolean(todayRaw.randomChallengeCompleted),
      ...(typeof todayRaw.deepFocusMinutes === 'number' && Number.isFinite(todayRaw.deepFocusMinutes)
        ? { deepFocusMinutes: Math.max(0, Math.round(todayRaw.deepFocusMinutes)) }
        : {}),
      ...(typeof todayRaw.urgesSurfed === 'number' && Number.isFinite(todayRaw.urgesSurfed)
        ? { urgesSurfed: Math.max(0, Math.floor(todayRaw.urgesSurfed)) }
        : {}),
      ...(typeof todayRaw.urgesTotal === 'number' && Number.isFinite(todayRaw.urgesTotal)
        ? { urgesTotal: Math.max(0, Math.floor(todayRaw.urgesTotal)) }
        : {}),
      ...(typeof todayRaw.sacredMorningDone === 'boolean'
        ? { sacredMorningDone: todayRaw.sacredMorningDone }
        : {}),
      ...(typeof todayRaw.sacredEveningDone === 'boolean'
        ? { sacredEveningDone: todayRaw.sacredEveningDone }
        : {}),
      ...(typeof todayRaw.microSuckDone === 'boolean'
        ? { microSuckDone: todayRaw.microSuckDone }
        : {}),
      ...(typeof todayRaw.honestSlipsWithCargo === 'number' && Number.isFinite(todayRaw.honestSlipsWithCargo)
        ? { honestSlipsWithCargo: Math.max(0, Math.floor(todayRaw.honestSlipsWithCargo)) }
        : {}),
      ...(typeof todayRaw.honestSlipsNoCargo === 'number' && Number.isFinite(todayRaw.honestSlipsNoCargo)
        ? { honestSlipsNoCargo: Math.max(0, Math.floor(todayRaw.honestSlipsNoCargo)) }
        : {}),
      ...(typeof todayRaw.lockBypasses === 'number' && Number.isFinite(todayRaw.lockBypasses)
        ? { lockBypasses: Math.max(0, Math.floor(todayRaw.lockBypasses)) }
        : {}),
    },
    history: Array.isArray(obj.history) ? (obj.history as UserState['history']) : [],
    eloSeries:
      Array.isArray(obj.eloSeries) && obj.eloSeries.length > 0
        ? (obj.eloSeries as UserState['eloSeries'])
        : [{ date: todayDate, elo: Math.round(obj.elo), label: 'Start' }],
    catalog,
    lastActiveDate: typeof obj.lastActiveDate === 'string' ? obj.lastActiveDate : todayDate,
    circadian: normalizeCircadian(obj.circadian),
    focusSessions: normalizeFocusSessions(obj.focusSessions),
    urgeLogs: normalizeUrgeLogs(obj.urgeLogs),
    voiceNotes: normalizeVoiceNotes(obj.voiceNotes),
    innMode: normalizeInnMode(obj.innMode),
    akrasia: normalizeAkrasia(obj.akrasia),
    microSuckTracker: normalizeMicroSuckTracker(obj.microSuckTracker),
    slipLogs: normalizeSlipLogs(obj.slipLogs),
    dailyTargetOverride:
      typeof obj.dailyTargetOverride === 'number' &&
      Number.isFinite(obj.dailyTargetOverride) &&
      obj.dailyTargetOverride > 0
        ? Math.round(obj.dailyTargetOverride)
        : null,
    dailyRhythms: normalizeDailyRhythms(obj.dailyRhythms),
  };

  return { valid: true, state };
}

/**
 * Isolated local-first storage layer.
 * Reads `elohabit.state.v2` first, falls back cleanly to legacy `elohabit.state.v1`,
 * runs idempotent `migrateV1ToV2`, and keeps the large habit catalog in a separate key.
 */
export function loadUserState(todayDate: string = formatDateKey()): UserState {
  const storage = getStorage();
  if (!storage) {
    return createFreshState(DEFAULT_HABITS_CATALOG, todayDate);
  }
  try {
    const separateCatalog = loadStoredCatalog(storage);
    const rawV2 = storage.getItem(STORAGE_KEY);
    const rawV1 = rawV2 ? null : storage.getItem(LEGACY_STORAGE_KEY_V1);
    const raw = rawV2 ?? rawV1;
    const migratedFromLegacyKey = rawV2 === null && rawV1 !== null;

    if (!raw) {
      return createFreshState(separateCatalog ?? DEFAULT_HABITS_CATALOG, todayDate);
    }

    const parsed = JSON.parse(raw) as unknown;
    const parsedObj =
      parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    const hadEmbeddedCatalog = Boolean(parsedObj && Array.isArray(parsedObj.catalog));
    const wasOldSchema = Boolean(parsedObj && parsedObj.schemaVersion !== CURRENT_SCHEMA_VERSION);

    const migrated = migrateV1ToV2(parsed, separateCatalog ?? DEFAULT_HABITS_CATALOG);
    if (!migrated.valid || !migrated.state) {
      return createFreshState(separateCatalog ?? DEFAULT_HABITS_CATALOG, todayDate);
    }

    if (hadEmbeddedCatalog && !separateCatalog) {
      saveCatalog(migrated.state.catalog);
    }

    const caughtUp = catchUpMissedDays(migrated.state, todayDate);
    if (caughtUp !== migrated.state || hadEmbeddedCatalog || migratedFromLegacyKey || wasOldSchema) {
      saveUserState(caughtUp);
    } else {
      lastSavedCatalogRef = caughtUp.catalog;
    }
    return caughtUp;
  } catch {
    return createFreshState(DEFAULT_HABITS_CATALOG, todayDate);
  }
}

export function saveCatalog(catalog: Habit[]): void {
  const storage = getStorage();
  if (!storage) return;
  if (lastSavedCatalogRef === catalog) return;
  try {
    if (catalog === DEFAULT_HABITS_CATALOG) {
      storage.removeItem(CATALOG_STORAGE_KEY);
    } else {
      storage.setItem(CATALOG_STORAGE_KEY, JSON.stringify(catalog));
    }
    lastSavedCatalogRef = catalog;
  } catch {
    // Ignore storage quota errors in constrained environments
  }
}

export function saveUserState(state: UserState): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    if (lastSavedCatalogRef !== state.catalog) {
      saveCatalog(state.catalog);
    }

    const { catalog: _catalog, ...compactState } = state;
    const stamped = {
      ...compactState,
      version: CURRENT_SCHEMA_VERSION,
      schemaVersion: CURRENT_SCHEMA_VERSION,
    };
    const serialized = JSON.stringify(stamped);
    if (serialized !== lastSavedStateJson) {
      storage.setItem(STORAGE_KEY, serialized);
      lastSavedStateJson = serialized;
    }
  } catch {
    // Ignore storage quota errors in constrained environments
  }
}

export function clearUserState(): void {
  lastSavedCatalogRef = null;
  lastSavedStateJson = null;
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(STORAGE_KEY);
    storage.removeItem(LEGACY_STORAGE_KEY_V1);
    storage.removeItem(CATALOG_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function exportUserStateJson(state: UserState): string {
  return JSON.stringify(
    {
      ...state,
      version: CURRENT_SCHEMA_VERSION,
      schemaVersion: CURRENT_SCHEMA_VERSION,
    },
    null,
    2
  );
}

export function importUserStateJson(rawJson: string): ImportSaveResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    return {
      valid: false,
      error: `Invalid JSON: ${err instanceof Error ? err.message : 'parse error'}`,
    };
  }
  return migrateV1ToV2(parsed, DEFAULT_HABITS_CATALOG);
}
