import {
  formatDateKey,
  HONEST_SLIP_NO_CARGO_ELO,
  HONEST_SLIP_WITH_CARGO_ELO,
  MAX_CREDITED_URGES_PER_DAY,
} from '../engine/eloEngine';
import type {
  ParsedInterceptParams,
  PositiveCargoAction,
  ReInterventionReminder,
  UrgeEmotionTrigger,
  UrgeEventOutcome,
  UrgeEventRecord,
  UrgeInterventionType,
  UrgeLogEntry,
  UrgeOutcome,
  UrgeSettings,
} from '../types';

export const URGE_EVENTS_STORAGE_KEY = 'elohabit.urgeEvents.v2';
export const URGE_SETTINGS_STORAGE_KEY = 'elohabit.urgeSettings.v2';
export const URGE_REMINDER_STORAGE_KEY = 'elohabit.urgeReminder.v2';

export const URGE_EMOTION_TRIGGERS: readonly UrgeEmotionTrigger[] = [
  'Bored',
  'Anxious',
  'Overwhelmed',
  'Tired',
  'Lonely',
  'Autopilot Habit',
  'Avoiding Hard Task',
] as const;

export const POSITIVE_CARGO_ACTIONS: readonly PositiveCargoAction[] = [
  '10 Pushups / Squats',
  'Drink Full Glass of Water',
  '2 Physiological Sighs',
  'Walk Outside 2 Min',
  'Write 1 Failure-Resume Line',
] as const;

export const DEFAULT_URGE_SETTINGS: UrgeSettings = {
  basePauseSeconds: 15,
  soundEnabled: true,
  hapticsEnabled: true,
};

export interface UrgeInterventionMeta {
  id: UrgeInterventionType;
  label: string;
  shortLabel: string;
  subtitle: string;
}

export const URGE_INTERVENTIONS: readonly UrgeInterventionMeta[] = [
  {
    id: 'physiological_sigh',
    label: 'Physiological Sigh',
    shortLabel: 'Sigh',
    subtitle: 'Double inhale + long slow exhale to settle your nervous system.',
  },
  {
    id: 'panoramic_vision',
    label: 'Panoramic Vision',
    shortLabel: 'Vision',
    subtitle: 'Soften your gaze wide toward the room corners for 30 seconds.',
  },
  {
    id: 'mirror_checkin',
    label: 'Mirror Check-In',
    shortLabel: 'Mirror',
    subtitle: 'A quiet private glance before choosing how to spend 20 minutes.',
  },
  {
    id: 'intention_typing',
    label: 'Intention Typing',
    shortLabel: 'Type',
    subtitle: 'Name why and how long to break thumb autopilot.',
  },
  {
    id: 'grounding_333',
    label: '3-3-3 & Vent Reset',
    shortLabel: '3-3-3',
    subtitle: 'Ground in the room or release stress in a wipe-clean vent pad.',
  },
] as const;

export const ESCALATION_STEP_SECONDS = 15;
export const MAX_ESCALATED_PAUSE_SECONDS = 60;
export const FULL_COGNITIVE_PAUSE_SECONDS = 60;

const KNOWN_APP_NAMES: Record<string, string> = {
  instagram: 'Instagram',
  ig: 'Instagram',
  reels: 'Instagram Reels',
  youtube: 'YouTube',
  yt: 'YouTube',
  shorts: 'YouTube Shorts',
  tiktok: 'TikTok',
  tt: 'TikTok',
  x: 'X',
  twitter: 'X / Twitter',
  reddit: 'Reddit',
  facebook: 'Facebook',
  fb: 'Facebook',
  snapchat: 'Snapchat',
  twitch: 'Twitch',
  netflix: 'Netflix',
  discord: 'Discord',
  news: 'News Feed',
};

const VALID_OUTCOMES: ReadonlySet<UrgeEventOutcome> = new Set([
  'surfed',
  'honest_slip_cargo',
  'honest_slip_only',
  'bypassed',
]);

const VALID_INTERVENTIONS: ReadonlySet<UrgeInterventionType> = new Set([
  'physiological_sigh',
  'panoramic_vision',
  'mirror_checkin',
  'intention_typing',
  'grounding_333',
]);

const VALID_BASE_DURATIONS: ReadonlySet<number> = new Set([15, 30, 45, 60]);

/** Normalize an app name for consistent same-day escalating friction keys. */
export function normalizeAppKey(appName: string): string {
  const cleaned = appName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
  return cleaned || 'socialapp';
}

/** Format raw app query parameter into a clean, safe human-readable label. */
export function formatAppLabel(rawApp: string): string {
  const cleaned = rawApp.trim().replace(/[<>"{}|\\^`]/g, '').slice(0, 36);
  if (!cleaned) return 'this app';
  const lookupKey = cleaned.toLowerCase().replace(/[^a-z0-9]+/g, '');
  if (KNOWN_APP_NAMES[lookupKey]) return KNOWN_APP_NAMES[lookupKey];
  return cleaned
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/**
 * Parse URL query parameters on `/intercept?app=instagram&source=shortcut`.
 * Safely handles hash query strings (e.g., `/#/intercept?app=tiktok`) as well.
 */
export function parseInterceptQueryParams(
  search: string,
  hash = ''
): ParsedInterceptParams {
  const searchParams = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
  const hashQuery = hash.includes('?') ? hash.slice(hash.indexOf('?')) : '';
  const hashParams = new URLSearchParams(hashQuery);
  const hasAppInSearch = Boolean(searchParams.get('app') ?? searchParams.get('target'));
  const params = hasAppInSearch || !hashQuery ? searchParams : hashParams;
  const rawApp = (params.get('app') ?? params.get('target') ?? '').trim();
  const rawSource = (params.get('source') ?? 'app').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
  const modeParam = (params.get('mode') ?? '').trim().toLowerCase();

  return {
    app: formatAppLabel(rawApp),
    rawApp,
    source: rawSource || 'app',
    suggestedMode: modeParam === '60' || modeParam === 'full' || modeParam === 'full60' ? 'full60' : 'standard',
  };
}

/** Derive local YYYY-MM-DD key from an ISO timestamp safely. */
export function getLocalDateKeyFromIso(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return formatDateKey();
  return formatDateKey(d);
}

/**
 * Filter urge events belonging strictly to the specified local calendar day.
 * Guarantees automatic midnight reset without manual cron cleanup.
 */
export function getEventsForDate(events: UrgeEventRecord[], dateKey: string): UrgeEventRecord[] {
  return events.filter((e) => {
    const eventDate = e.dateKey || getLocalDateKeyFromIso(e.timestamp);
    return eventDate === dateKey;
  });
}

/** Count how many times the user reached for the same target app today. */
export function countTodayAppAttempts(
  events: UrgeEventRecord[],
  targetApp: string,
  dateKey: string = formatDateKey()
): number {
  const key = normalizeAppKey(targetApp);
  return getEventsForDate(events, dateKey).filter(
    (e) => normalizeAppKey(e.targetApp) === key
  ).length;
}

/**
 * ScreenZen-style Escalating Friction schedule:
 * Within the same calendar day, repeated reaches for the same culprit app escalate:
 * base(15s) -> 30s -> 45s -> 60s (capped at 60s).
 * Resets automatically at midnight because only today's events count.
 */
export function computeEscalatedPauseSeconds(
  events: UrgeEventRecord[],
  targetApp: string,
  basePauseSeconds: number = DEFAULT_URGE_SETTINGS.basePauseSeconds,
  dateKey: string = formatDateKey(),
  forceFull60 = false
): number {
  if (forceFull60) return FULL_COGNITIVE_PAUSE_SECONDS;
  const rawBase = Number.isFinite(basePauseSeconds)
    ? basePauseSeconds
    : DEFAULT_URGE_SETTINGS.basePauseSeconds;
  const safeBase = Math.max(15, Math.min(MAX_ESCALATED_PAUSE_SECONDS, Math.round(rawBase)));
  const attemptsToday = countTodayAppAttempts(events, targetApp, dateKey);
  const escalated = safeBase + attemptsToday * ESCALATION_STEP_SECONDS;
  return Math.min(MAX_ESCALATED_PAUSE_SECONDS, escalated);
}

export interface UrgeCreditSummary {
  surfedToday: number;
  creditedToday: number;
  maxCreditedPerDay: number;
  remainingCredits: number;
  canCreditNext: boolean;
}

/**
 * Enforce the anti-farming cap from eloEngine (max 3 credited urges per day).
 */
export function computeUrgeCreditSummary(
  events: UrgeEventRecord[],
  dateKey: string = formatDateKey()
): UrgeCreditSummary {
  const todayEvents = getEventsForDate(events, dateKey);
  const surfedToday = todayEvents.filter((e) => e.outcome === 'surfed').length;
  const creditedToday = Math.min(MAX_CREDITED_URGES_PER_DAY, surfedToday);
  const remainingCredits = Math.max(0, MAX_CREDITED_URGES_PER_DAY - creditedToday);
  return {
    surfedToday,
    creditedToday,
    maxCreditedPerDay: MAX_CREDITED_URGES_PER_DAY,
    remainingCredits,
    canCreditNext: remainingCredits > 0,
  };
}

export function canCreditUrgeForElo(
  events: UrgeEventRecord[],
  dateKey: string = formatDateKey()
): boolean {
  return computeUrgeCreditSummary(events, dateKey).canCreditNext;
}

/** Choose default Stage 2 intervention — auto-surfaces 3-3-3 Grounding for Anxious/Overwhelmed. */
export function pickDefaultIntervention(
  trigger: string,
  previousInterventions: UrgeInterventionType[] = []
): UrgeInterventionType {
  const lower = trigger.trim().toLowerCase();
  if (lower === 'anxious' || lower === 'overwhelmed') {
    return 'grounding_333';
  }
  const last = previousInterventions[0];
  if (last === 'physiological_sigh') return 'panoramic_vision';
  return 'physiological_sigh';
}

/** Map a Phase 4 UrgeEventOutcome onto legacy UrgeOutcome for backward-compatible logs. */
export function toLegacyUrgeOutcome(outcome: UrgeEventOutcome): UrgeOutcome {
  if (outcome === 'surfed') return 'surfed';
  if (outcome === 'bypassed') return 'redirected';
  return 'slipped';
}

/** Build a new validated UrgeEventRecord. */
export function createUrgeEvent(params: {
  targetApp: string;
  source?: string;
  emotionTrigger: string;
  interventionType: UrgeInterventionType;
  waitSeconds: number;
  outcome: UrgeEventOutcome;
  positiveCargoAction?: string;
  note?: string;
  reinterventionMinutes?: number;
  existingEvents: UrgeEventRecord[];
  now?: Date;
}): UrgeEventRecord {
  const now = params.now ?? new Date();
  const dateKey = formatDateKey(now);
  const shouldCredit =
    params.outcome === 'surfed' && canCreditUrgeForElo(params.existingEvents, dateKey);

  return {
    id: `ue-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: now.toISOString(),
    dateKey,
    targetApp: formatAppLabel(params.targetApp),
    source: params.source,
    emotionTrigger: params.emotionTrigger.trim() || 'Autopilot Habit',
    interventionType: params.interventionType,
    waitSeconds: Math.max(0, Math.round(params.waitSeconds)),
    outcome: params.outcome,
    positiveCargoAction: params.positiveCargoAction?.trim() || undefined,
    note: params.note?.trim() || undefined,
    eloCredited: shouldCredit,
    reinterventionMinutes: params.reinterventionMinutes,
  };
}

/** Convert an UrgeEventRecord into a backward-compatible UrgeLogEntry for UserState.urgeLogs. */
export function toLegacyUrgeLogEntry(event: UrgeEventRecord): UrgeLogEntry {
  return {
    id: event.id,
    timestamp: event.timestamp,
    trigger: event.emotionTrigger,
    outcome: toLegacyUrgeOutcome(event.outcome),
    durationSeconds: event.waitSeconds,
    targetApp: event.targetApp,
    interventionType: event.interventionType,
    eventOutcome: event.outcome,
    positiveCargoAction: event.positiveCargoAction,
    note: event.note,
  };
}

function formatHourBucket(hour: number): string {
  const start = Math.floor(hour / 2) * 2;
  const end = (start + 2) % 24;
  const fmt = (h: number) => {
    const suffix = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12} ${suffix}`;
  };
  return `${fmt(start).replace(/ (AM|PM)$/, '')}–${fmt(end)}`;
}

export interface DailyUrgeTelemetry {
  date: string;
  totalEvents: number;
  surfedCount: number;
  creditedSurfedCount: number;
  maxCreditedPerDay: number;
  slipsWithCargo: number;
  slipsOnly: number;
  bypassedCount: number;
  topTrigger: string | null;
  topWindowLabel: string | null;
  summaryText: string;
}

/** Compute compact daily emotional telemetry for Urge SOS & Interceptor. */
export function getDailyUrgeTelemetry(
  events: UrgeEventRecord[],
  dateKey: string = formatDateKey()
): DailyUrgeTelemetry {
  const todayEvents = getEventsForDate(events, dateKey);
  const surfedCount = todayEvents.filter((e) => e.outcome === 'surfed').length;
  const creditedSurfedCount = Math.min(MAX_CREDITED_URGES_PER_DAY, surfedCount);
  const slipsWithCargo = todayEvents.filter((e) => e.outcome === 'honest_slip_cargo').length;
  const slipsOnly = todayEvents.filter((e) => e.outcome === 'honest_slip_only').length;
  const bypassedCount = todayEvents.filter((e) => e.outcome === 'bypassed').length;

  if (todayEvents.length === 0) {
    return {
      date: dateKey,
      totalEvents: 0,
      surfedCount: 0,
      creditedSurfedCount: 0,
      maxCreditedPerDay: MAX_CREDITED_URGES_PER_DAY,
      slipsWithCargo: 0,
      slipsOnly: 0,
      bypassedCount: 0,
      topTrigger: null,
      topWindowLabel: null,
      summaryText: 'Today: 0 urges logged yet',
    };
  }

  const triggerCounts = new Map<string, number>();
  const bucketCounts = new Map<string, number>();
  for (const ev of todayEvents) {
    const trig = ev.emotionTrigger || 'Autopilot Habit';
    triggerCounts.set(trig, (triggerCounts.get(trig) ?? 0) + 1);
    const dt = new Date(ev.timestamp);
    if (!Number.isNaN(dt.getTime())) {
      const bucket = formatHourBucket(dt.getHours());
      bucketCounts.set(bucket, (bucketCounts.get(bucket) ?? 0) + 1);
    }
  }

  let topTrigger: string | null = null;
  let maxTrig = 0;
  for (const [k, count] of triggerCounts.entries()) {
    if (count > maxTrig) {
      maxTrig = count;
      topTrigger = k;
    }
  }

  let topWindowLabel: string | null = null;
  let maxBucket = 0;
  for (const [k, count] of bucketCounts.entries()) {
    if (count > maxBucket) {
      maxBucket = count;
      topWindowLabel = k;
    }
  }

  const noun = surfedCount === 1 ? 'urge' : 'urges';
  const triggerPart = topTrigger
    ? topWindowLabel
      ? `Top trigger: ${topTrigger} (${topWindowLabel})`
      : `Top trigger: ${topTrigger}`
    : '';

  return {
    date: dateKey,
    totalEvents: todayEvents.length,
    surfedCount,
    creditedSurfedCount,
    maxCreditedPerDay: MAX_CREDITED_URGES_PER_DAY,
    slipsWithCargo,
    slipsOnly,
    bypassedCount,
    topTrigger,
    topWindowLabel,
    summaryText: triggerPart
      ? `Today: ${surfedCount} ${noun} surfed · ${triggerPart}`
      : `Today: ${surfedCount} ${noun} surfed`,
  };
}

/** Penalty preview numbers pulled directly from eloEngine constants. */
export const SLIP_PENALTY_WITH_CARGO = HONEST_SLIP_WITH_CARGO_ELO;
export const SLIP_PENALTY_NO_CARGO = HONEST_SLIP_NO_CARGO_ELO;

// ============================================================================
// Safe LocalStorage Persistence (strictly local-first, zero network egress)
// ============================================================================

function getLocalStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadUrgeEvents(): UrgeEventRecord[] {
  const storage = getLocalStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(URGE_EVENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: UrgeEventRecord[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      if (
        typeof rec.id !== 'string' ||
        typeof rec.timestamp !== 'string' ||
        typeof rec.outcome !== 'string' ||
        !VALID_OUTCOMES.has(rec.outcome as UrgeEventOutcome)
      ) {
        continue;
      }
      const intervention =
        typeof rec.interventionType === 'string' &&
        VALID_INTERVENTIONS.has(rec.interventionType as UrgeInterventionType)
          ? (rec.interventionType as UrgeInterventionType)
          : 'physiological_sigh';
      valid.push({
        id: rec.id,
        timestamp: rec.timestamp,
        dateKey:
          typeof rec.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rec.dateKey)
            ? rec.dateKey
            : getLocalDateKeyFromIso(rec.timestamp),
        targetApp: typeof rec.targetApp === 'string' ? rec.targetApp : 'this app',
        source: typeof rec.source === 'string' ? rec.source : undefined,
        emotionTrigger: typeof rec.emotionTrigger === 'string' ? rec.emotionTrigger : 'Autopilot Habit',
        interventionType: intervention,
        waitSeconds:
          typeof rec.waitSeconds === 'number' && Number.isFinite(rec.waitSeconds)
            ? Math.max(0, Math.round(rec.waitSeconds))
            : 0,
        outcome: rec.outcome as UrgeEventOutcome,
        positiveCargoAction:
          typeof rec.positiveCargoAction === 'string' ? rec.positiveCargoAction : undefined,
        note: typeof rec.note === 'string' ? rec.note : undefined,
        eloCredited: typeof rec.eloCredited === 'boolean' ? rec.eloCredited : undefined,
        reinterventionMinutes:
          typeof rec.reinterventionMinutes === 'number' && Number.isFinite(rec.reinterventionMinutes)
            ? rec.reinterventionMinutes
            : undefined,
      });
    }
    return valid.slice(0, 500);
  } catch {
    return [];
  }
}

export function saveUrgeEvents(events: UrgeEventRecord[]): void {
  const storage = getLocalStorage();
  if (!storage) return;
  try {
    storage.setItem(URGE_EVENTS_STORAGE_KEY, JSON.stringify(events.slice(0, 500)));
  } catch {
    // Ignore quota errors
  }
}

export function appendUrgeEvent(event: UrgeEventRecord): UrgeEventRecord[] {
  const existing = loadUrgeEvents();
  const next = [event, ...existing].slice(0, 500);
  saveUrgeEvents(next);
  return next;
}

export function loadUrgeSettings(): UrgeSettings {
  const storage = getLocalStorage();
  if (!storage) return { ...DEFAULT_URGE_SETTINGS };
  try {
    const raw = storage.getItem(URGE_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_URGE_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<UrgeSettings>;
    const base =
      typeof parsed.basePauseSeconds === 'number' && VALID_BASE_DURATIONS.has(parsed.basePauseSeconds)
        ? (parsed.basePauseSeconds as UrgeSettings['basePauseSeconds'])
        : DEFAULT_URGE_SETTINGS.basePauseSeconds;
    return {
      basePauseSeconds: base,
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      hapticsEnabled: typeof parsed.hapticsEnabled === 'boolean' ? parsed.hapticsEnabled : true,
    };
  } catch {
    return { ...DEFAULT_URGE_SETTINGS };
  }
}

export function saveUrgeSettings(settings: UrgeSettings): void {
  const storage = getLocalStorage();
  if (!storage) return;
  try {
    storage.setItem(URGE_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore quota errors
  }
}

export function saveReInterventionReminder(reminder: ReInterventionReminder | null): void {
  const storage = getLocalStorage();
  if (!storage) return;
  try {
    if (!reminder) {
      storage.removeItem(URGE_REMINDER_STORAGE_KEY);
    } else {
      storage.setItem(URGE_REMINDER_STORAGE_KEY, JSON.stringify(reminder));
    }
  } catch {
    // Ignore
  }
}

export function loadActiveReInterventionReminder(nowMs: number = Date.now()): ReInterventionReminder | null {
  const storage = getLocalStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(URGE_REMINDER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ReInterventionReminder>;
    if (
      typeof parsed.app !== 'string' ||
      !parsed.app.trim() ||
      typeof parsed.remindAt !== 'string' ||
      typeof parsed.durationMinutes !== 'number'
    ) {
      return null;
    }
    const exp = new Date(parsed.remindAt).getTime();
    if (Number.isNaN(exp) || exp + 30 * 60_000 < nowMs) {
      storage.removeItem(URGE_REMINDER_STORAGE_KEY);
      return null;
    }
    return {
      app: parsed.app.slice(0, 64),
      durationMinutes:
        parsed.durationMinutes === 5 || parsed.durationMinutes === 10 || parsed.durationMinutes === 15
          ? parsed.durationMinutes
          : 10,
      startedAt: typeof parsed.startedAt === 'string' ? parsed.startedAt : new Date().toISOString(),
      remindAt: parsed.remindAt,
      trigger: typeof parsed.trigger === 'string' ? parsed.trigger.slice(0, 80) : 'Autopilot Habit',
    };
  } catch {
    return null;
  }
}
