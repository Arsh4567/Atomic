import { addDays, diffCalendarDays } from './eloEngine';
import type {
  AutopsyInternalState,
  AutopsyLoophole,
  QuitDayMark,
  SlipAutopsyPatch,
} from '../types';

export type { AutopsyInternalState, AutopsyLoophole, SlipAutopsyPatch };

export const AUTOPSY_INTERNAL_STATES: Array<{
  id: AutopsyInternalState;
  label: string;
}> = [
  { id: 'stressed', label: 'Stressed' },
  { id: 'bored', label: 'Bored' },
  { id: 'lonely', label: 'Lonely' },
  { id: 'tired', label: 'Tired' },
  { id: 'anxious', label: 'Anxious' },
  { id: 'overwhelmed', label: 'Overwhelmed' },
  { id: 'celebrating', label: 'Celebrating' },
  { id: 'autopilot', label: 'On autopilot' },
];

export const AUTOPSY_LOOPHOLES: Array<{
  id: AutopsyLoophole;
  label: string;
  hint: string;
}> = [
  { id: 'phone_in_reach', label: 'Phone in reach', hint: 'Within arm’s reach or in bed' },
  { id: 'late_night_alone', label: 'Late night alone', hint: 'Low energy, no one around' },
  { id: 'no_swap_ready', label: 'No backup ready', hint: 'Nothing easy to do instead' },
  { id: 'ignored_first_urge', label: 'Ignored early warning', hint: 'Stayed in the same spot too long' },
  { id: 'social_pressure', label: 'Around other people', hint: 'Friends, party, or group habit' },
  { id: 'skip_after_dip', label: 'Bad day or dip', hint: 'Rough moment made me say “forget it”' },
  { id: 'other', label: 'Something else', hint: 'Different gap in my setup' },
];

/** 10 honest, firm, zero-shame recovery lines (prevents the "I blew it, so why stop?" spiral). */
export const SLIP_RECOVERY_LINES: readonly string[] = [
  'One slip is data, not a reset. Every clean day behind you is still real.',
  'You did not lose your progress. You just found a leak we can seal for the next 72 hours.',
  'Perfection is not the goal. Stopping a slip from turning into two days is.',
  'Old habits look for weak spots. Now you know where the door was left open.',
  'Being honest right away is already a win. Most people hide it and keep sliding.',
  'Your clean days still count. Patch the setup, not your self-worth.',
  'A flat tire does not send you back to the start of the road. Fix it and roll on.',
  'That craving promised relief and delivered less than it advertised. Remember that gap.',
  'You caught it early. Lock in your 3-day fix and let tomorrow be steady.',
  'One rough hour does not erase weeks of effort. Close the loophole and move forward.',
];

export interface CompileAutopsyInput {
  loopholeCode: AutopsyLoophole;
  internalState: AutopsyInternalState;
  contextTag?: string;
}

export interface CompiledAutopsyPatch {
  environmentalFix: string;
  ifThenRule: string;
}

const STATE_CUES: Record<AutopsyInternalState, string> = {
  stressed: 'I feel stressed or tight in my chest',
  bored: 'boredom hits between tasks',
  lonely: 'I feel alone and start reaching for comfort',
  tired: 'my energy drops and my guard slips',
  anxious: 'my thoughts start racing',
  overwhelmed: 'the task in front of me feels too big',
  celebrating: 'I feel like rewarding myself',
  autopilot: 'my hand reaches out before I even think',
};

const LOOPHOLE_FIXES: Record<AutopsyLoophole, { env: string; action: string }> = {
  phone_in_reach: {
    env: 'Charge phone outside the bedroom after 21:30 and use a separate alarm.',
    action: 'place the phone on a desk across the room and take 2 slow double-inhale breaths',
  },
  late_night_alone: {
    env: 'Set a clear lights-out cutoff and leave screens in another room 30 minutes before bed.',
    action: 'stand up, drink a glass of water, and write tomorrow’s first small step on paper',
  },
  no_swap_ready: {
    env: 'Put your backup habit right in sight (water bottle, book, or walking shoes by the door).',
    action: 'switch straight to my 5-minute backup instead of sitting in the same spot',
  },
  ignored_first_urge: {
    env: 'Open the 3-minute wave timer the moment the first pull shows up, before bargaining.',
    action: 'leave the room for 2 minutes and let the wave crest before I decide anything',
  },
  social_pressure: {
    env: 'Decide my polite “no” and my exit plan before walking in.',
    action: 'step outside for 2 minutes or text someone I trust before I say yes',
  },
  skip_after_dip: {
    env: 'Switch to my easy bare-minimum routine on rough days instead of dropping everything.',
    action: 'do one tiny 2-minute reset so one bad hour does not become a bad week',
  },
  other: {
    env: 'Add one clear physical step between me and the habit for the next 72 hours.',
    action: 'pause for 60 seconds, change rooms, and take 2 slow breaths before choosing',
  },
};

/** Deterministically maps loophole + feeling + context into a concrete 72-hour fix and If-Then rule. */
export function compileAutopsyPatch(input: CompileAutopsyInput): CompiledAutopsyPatch {
  const base = LOOPHOLE_FIXES[input.loopholeCode] ?? LOOPHOLE_FIXES.other;
  const stateCue = STATE_CUES[input.internalState] ?? STATE_CUES.autopilot;
  const cleanContext = (input.contextTag ?? '').trim();

  const environmentalFix = cleanContext
    ? `${base.env} (Trigger: ${cleanContext})`
    : base.env;

  const cuePart = cleanContext
    ? `${stateCue} around "${cleanContext}"`
    : stateCue;

  const ifThenRule = `If ${cuePart}, then I ${base.action}.`;
  return { environmentalFix, ifThenRule };
}

/** Build the 3 daily verification dates (date+1, date+2, date+3) for a 72-hour patch. */
export function buildPatchCheckpoints(date: string): Record<string, boolean> {
  return {
    [addDays(date, 1)]: false,
    [addDays(date, 2)]: false,
    [addDays(date, 3)]: false,
  };
}

export function createSlipAutopsyPatch(params: {
  id?: string;
  planId: string;
  date: string;
  createdAt?: string;
  internalState: AutopsyInternalState;
  contextTag: string;
  wantingRatingBefore: number;
  likingRatingAfter: number;
  loopholeCode: AutopsyLoophole;
  environmentalFix?: string;
  ifThenRule?: string;
}): SlipAutopsyPatch {
  const compiled = compileAutopsyPatch({
    loopholeCode: params.loopholeCode,
    internalState: params.internalState,
    contextTag: params.contextTag,
  });
  const clampRating = (n: number) =>
    Number.isFinite(n) ? Math.min(10, Math.max(1, Math.round(n))) : 5;

  return {
    id: params.id ?? `patch_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    planId: params.planId,
    date: params.date,
    createdAt: params.createdAt ?? new Date().toISOString(),
    internalState: params.internalState,
    contextTag: params.contextTag.trim().slice(0, 120),
    wantingRatingBefore: clampRating(params.wantingRatingBefore),
    likingRatingAfter: clampRating(params.likingRatingAfter),
    loopholeCode: params.loopholeCode,
    environmentalFix: (params.environmentalFix ?? compiled.environmentalFix).trim().slice(0, 260),
    ifThenRule: (params.ifThenRule ?? compiled.ifThenRule).trim().slice(0, 260),
    checkpoints: buildPatchCheckpoints(params.date),
    status: 'active',
  };
}

export interface RollingIntegrityResult {
  pct: number;
  cleanDays: number;
  trackedDays: number;
}

/**
 * Counts clean days over a rolling window (default 30 days) ending on `today`.
 * Never punishes with a red Day-0 wipe: every clean day in the window counts.
 */
export function computeRollingIntegrityPct(
  days: Record<string, QuitDayMark>,
  today: string,
  windowDays = 30
): RollingIntegrityResult {
  const safeWindow = Math.max(1, Math.floor(windowDays));
  const startKey = addDays(today, -(safeWindow - 1));
  let cleanDays = 0;
  let trackedDays = 0;

  for (const [dateKey, mark] of Object.entries(days)) {
    if (dateKey < startKey || dateKey > today) continue;
    if (mark === 'clean') {
      cleanDays += 1;
      trackedDays += 1;
    } else if (mark === 'slip') {
      trackedDays += 1;
    }
  }

  if (trackedDays === 0) {
    return { pct: 100, cleanDays: 0, trackedDays: 0 };
  }

  const pct = Math.round((cleanDays / trackedDays) * 100);
  return { pct, cleanDays, trackedDays };
}

export interface SensitizationGapResult {
  avgWanting: number;
  avgLiking: number;
  gap: number;
  count: number;
}

/**
 * Computes average Craving ("wanting" before) vs. Actual Enjoyment ("liking" after)
 * across saved slip check-ins to show the real gap between promise and payoff.
 */
export function computeSensitizationGap(patches: SlipAutopsyPatch[]): SensitizationGapResult {
  if (!patches || patches.length === 0) {
    return { avgWanting: 0, avgLiking: 0, gap: 0, count: 0 };
  }
  let sumWanting = 0;
  let sumLiking = 0;
  for (const p of patches) {
    sumWanting += p.wantingRatingBefore;
    sumLiking += p.likingRatingAfter;
  }
  const count = patches.length;
  const round1 = (n: number) => Math.round(n * 10) / 10;
  const avgWanting = round1(sumWanting / count);
  const avgLiking = round1(sumLiking / count);
  const gap = round1(avgWanting - avgLiking);
  return { avgWanting, avgLiking, gap, count };
}

/**
 * Updates one of the 3 daily checkpoint flags on a 72-hour patch.
 * Marks status `'patch_held'` once all 3 checkpoints are true, or `'needs_stronger_friction'`
 * if explicitly flagged.
 */
export function togglePatchCheckpoint(
  patch: SlipAutopsyPatch,
  dateKey: string,
  held: boolean,
  needsStrongerFriction = false
): SlipAutopsyPatch {
  if (needsStrongerFriction) {
    return {
      ...patch,
      checkpoints: dateKey in patch.checkpoints
        ? { ...patch.checkpoints, [dateKey]: false }
        : { ...patch.checkpoints },
      status: 'needs_stronger_friction',
    };
  }

  const nextCheckpoints = {
    ...patch.checkpoints,
    [dateKey]: held,
  };
  const values = Object.values(nextCheckpoints);
  const allHeld = values.length >= 3 && values.every(Boolean);

  return {
    ...patch,
    checkpoints: nextCheckpoints,
    status: allHeld ? 'patch_held' : 'active',
  };
}

/**
 * Returns patches for `planId` that are currently inside their 72-hour window
 * OR still have unresolved checkpoints (newest first).
 */
export function getActivePatches(
  patches: SlipAutopsyPatch[] | undefined,
  planId: string,
  today: string
): SlipAutopsyPatch[] {
  if (!patches || patches.length === 0) return [];
  return patches
    .filter((p) => {
      if (p.planId !== planId) return false;
      const daysSince = diffCalendarDays(p.date, today);
      const in72hWindow = daysSince >= 0 && daysSince <= 3;
      const hasUnresolvedCheckpoint =
        p.status === 'active' && Object.values(p.checkpoints).some((v) => !v);
      return (p.status === 'active' && (in72hWindow || hasUnresolvedCheckpoint)) ||
        (p.status === 'patch_held' && in72hWindow) ||
        (p.status === 'needs_stronger_friction' && in72hWindow);
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

const VALID_STATES = new Set<AutopsyInternalState>([
  'stressed',
  'bored',
  'lonely',
  'tired',
  'anxious',
  'overwhelmed',
  'celebrating',
  'autopilot',
]);

const VALID_LOOPHOLES = new Set<AutopsyLoophole>([
  'phone_in_reach',
  'late_night_alone',
  'no_swap_ready',
  'ignored_first_urge',
  'social_pressure',
  'skip_after_dip',
  'other',
]);

const VALID_STATUSES = new Set<SlipAutopsyPatch['status']>([
  'active',
  'patch_held',
  'needs_stronger_friction',
]);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Defensive normalizer for localStorage / cloud payloads. Never throws on malformed input. */
export function normalizeSlipAutopsyPatches(raw: unknown): SlipAutopsyPatch[] {
  if (!Array.isArray(raw)) return [];
  const out: SlipAutopsyPatch[] = [];
  const seen = new Set<string>();

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (
      typeof rec.id !== 'string' ||
      !rec.id.trim() ||
      seen.has(rec.id) ||
      typeof rec.planId !== 'string' ||
      !rec.planId.trim() ||
      typeof rec.date !== 'string' ||
      !DATE_RE.test(rec.date)
    ) {
      continue;
    }

    const internalState: AutopsyInternalState =
      typeof rec.internalState === 'string' && VALID_STATES.has(rec.internalState as AutopsyInternalState)
        ? (rec.internalState as AutopsyInternalState)
        : 'autopilot';

    const loopholeCode: AutopsyLoophole =
      typeof rec.loopholeCode === 'string' && VALID_LOOPHOLES.has(rec.loopholeCode as AutopsyLoophole)
        ? (rec.loopholeCode as AutopsyLoophole)
        : 'other';

    const clampRating = (val: unknown, fallback: number) =>
      typeof val === 'number' && Number.isFinite(val)
        ? Math.min(10, Math.max(1, Math.round(val)))
        : fallback;

    const rawCheckpoints =
      rec.checkpoints && typeof rec.checkpoints === 'object' && !Array.isArray(rec.checkpoints)
        ? (rec.checkpoints as Record<string, unknown>)
        : null;

    const checkpoints: Record<string, boolean> = {};
    if (rawCheckpoints) {
      for (const [k, v] of Object.entries(rawCheckpoints)) {
        if (DATE_RE.test(k)) checkpoints[k] = Boolean(v);
      }
    }
    if (Object.keys(checkpoints).length === 0) {
      Object.assign(checkpoints, buildPatchCheckpoints(rec.date));
    }

    const status: SlipAutopsyPatch['status'] =
      typeof rec.status === 'string' && VALID_STATUSES.has(rec.status as SlipAutopsyPatch['status'])
        ? (rec.status as SlipAutopsyPatch['status'])
        : Object.values(checkpoints).length >= 3 && Object.values(checkpoints).every(Boolean)
          ? 'patch_held'
          : 'active';

    const compiled = compileAutopsyPatch({
      loopholeCode,
      internalState,
      contextTag: typeof rec.contextTag === 'string' ? rec.contextTag : '',
    });

    seen.add(rec.id);
    out.push({
      id: rec.id,
      planId: rec.planId,
      date: rec.date,
      createdAt: typeof rec.createdAt === 'string' ? rec.createdAt : `${rec.date}T12:00:00.000Z`,
      internalState,
      contextTag: typeof rec.contextTag === 'string' ? rec.contextTag.slice(0, 120) : '',
      wantingRatingBefore: clampRating(rec.wantingRatingBefore, 7),
      likingRatingAfter: clampRating(rec.likingRatingAfter, 3),
      loopholeCode,
      environmentalFix:
        typeof rec.environmentalFix === 'string' && rec.environmentalFix.trim()
          ? rec.environmentalFix.trim().slice(0, 260)
          : compiled.environmentalFix,
      ifThenRule:
        typeof rec.ifThenRule === 'string' && rec.ifThenRule.trim()
          ? rec.ifThenRule.trim().slice(0, 260)
          : compiled.ifThenRule,
      checkpoints,
      status,
    });
  }

  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 120);
}
