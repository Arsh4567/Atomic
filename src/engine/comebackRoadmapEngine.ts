import {
  DAILY_DEEP_CAP_MINUTES,
  DEEP_BLOCK_LADDER,
  getComebackTrack,
  type ComebackAnchorDef,
  type DeepBlockTier,
} from '../data/comebackTracks';
import { addDays, clamp, diffCalendarDays } from './eloEngine';
import type {
  ComebackCalibrationAction,
  ComebackCapstoneMilestone,
  ComebackFrictionRating,
  ComebackRoadmapState,
  ComebackTrackId,
  ComebackWoop,
} from '../types';

export type {
  ComebackCalibrationAction,
  ComebackCapstoneMilestone,
  ComebackFrictionRating,
  ComebackRoadmapState,
  ComebackTrackId,
  ComebackWoop,
};

export interface RoadmapPosition {
  dayNumber: number; // 1..84+
  weekNumber: number; // 1..12
  phase: 1 | 2 | 3 | 4;
  phaseName: string;
  isDeloadWeek: boolean;
}

export interface AutomaticityEstimate {
  pct: number; // 0..100
  stageLabel: string;
  medianNote: string;
  daysPracticed: number;
}

const PHASE_NAMES: Record<1 | 2 | 3 | 4, string> = {
  1: 'Stabilize & Prime',
  2: 'Build Output',
  3: 'Compound & Push',
  4: 'Lock Autonomy',
};

const VALID_TRACK_IDS = new Set<ComebackTrackId>([
  'exam_deep_study',
  'builder_career_sprint',
  'fitness_energy_rebuild',
  'digital_monk',
  'custom_2027',
]);

const TIME_HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Create a brand-new 12-week comeback roadmap from the WOOP onboarding flow. */
export function createComebackRoadmap(params: {
  trackId: ComebackTrackId;
  title?: string;
  startDate: string;
  bedtimeCutoff?: string;
  woop: ComebackWoop;
  capstoneTitle: string;
  capstoneMilestones?: string[];
  workingTier?: number;
}): ComebackRoadmapState {
  const track = getComebackTrack(params.trackId);
  const milestoneLabels =
    params.capstoneMilestones && params.capstoneMilestones.length > 0
      ? params.capstoneMilestones
      : track.defaultMilestones;

  return {
    trackId: track.id,
    title: (params.title?.trim() || track.name).slice(0, 80),
    startDate: DATE_KEY_RE.test(params.startDate) ? params.startDate : '2027-01-01',
    bedtimeCutoff:
      params.bedtimeCutoff && TIME_HHMM_RE.test(params.bedtimeCutoff)
        ? params.bedtimeCutoff
        : '21:30',
    woop: {
      wish: params.woop.wish.trim().slice(0, 180),
      outcome: params.woop.outcome.trim().slice(0, 180),
      innerObstacle: params.woop.innerObstacle.trim().slice(0, 180),
      ifThenPlan: params.woop.ifThenPlan.trim().slice(0, 220),
    },
    capstoneTitle: (params.capstoneTitle.trim() || track.capstoneExample).slice(0, 140),
    capstoneMilestones: milestoneLabels.slice(0, 5).map((label, idx) => ({
      id: `ms_${idx + 1}_${Date.now().toString(36)}`,
      label: label.trim().slice(0, 120),
      done: false,
    })),
    workingTier: clamp(Math.round(params.workingTier ?? 1), 0, 7),
    preDeloadEarnedUpgrade: false,
    chaosFloorActive: false,
    reentryFloorDaysLeft: 0,
    dailyAnchors: {},
    deepMinutesByDate: {},
    frictionRatings: [],
    lastCalibrationWeek: 0,
    plannedRestDates: [],
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Computes day number (1..84+), week number (1..12), phase (1..4), and planned recovery weeks (Week 6 & Week 9).
 */
export function getRoadmapPosition(state: ComebackRoadmapState, today: string): RoadmapPosition {
  const rawDiff = diffCalendarDays(state.startDate, today);
  const dayNumber = Math.max(1, rawDiff + 1);
  const weekNumber = clamp(Math.ceil(dayNumber / 7), 1, 12);
  const phase: 1 | 2 | 3 | 4 =
    weekNumber <= 3 ? 1 : weekNumber <= 6 ? 2 : weekNumber <= 9 ? 3 : 4;
  const isDeloadWeek = weekNumber === 6 || weekNumber === 9;

  return {
    dayNumber,
    weekNumber,
    phase,
    phaseName: PHASE_NAMES[phase],
    isDeloadWeek,
  };
}

/** Returns the active anchors visible for the current week (3 in Weeks 1-3, 4 from Week 4+). */
export function getVisibleAnchors(state: ComebackRoadmapState, today: string): ComebackAnchorDef[] {
  const track = getComebackTrack(state.trackId);
  const pos = getRoadmapPosition(state, today);
  return track.defaultAnchors.filter((a) => a.unlockWeek <= pos.weekNumber);
}

/**
 * Computes the effective Deep Focus tier (0..7) for today:
 * - Chaos Floor or Re-Entry Floor -> Tier 0 (1x25m Easy Restart Floor)
 * - Planned Recovery Week (Week 6 or 9) -> max(0, workingTier - 2)
 * - Normal week -> workingTier
 */
export function getEffectiveTier(state: ComebackRoadmapState, today: string): DeepBlockTier {
  const pos = getRoadmapPosition(state, today);
  let tierIndex: number;
  if (state.chaosFloorActive || state.reentryFloorDaysLeft > 0) {
    tierIndex = 0;
  } else if (pos.isDeloadWeek) {
    tierIndex = Math.max(0, state.workingTier - 2);
  } else {
    tierIndex = clamp(state.workingTier, 0, DEEP_BLOCK_LADDER.length - 1);
  }
  return DEEP_BLOCK_LADDER[tierIndex] ?? DEEP_BLOCK_LADDER[0];
}

function hasAnyCompletedAnchor(dayMap: Record<string, boolean> | undefined): boolean {
  if (!dayMap) return false;
  return Object.values(dayMap).some(Boolean);
}

/**
 * Checks whether the previous 2 calendar days (excluding planned rest days and days before startDate)
 * had zero anchors completed. If so, gently activates a 2-day Easy Restart Floor with zero debt or shame.
 */
export function evaluateReentryFloor(
  state: ComebackRoadmapState,
  today: string
): ComebackRoadmapState {
  if (state.reentryFloorDaysLeft > 0) return state;

  const restSet = new Set(state.plannedRestDates);
  const missedActiveDays: string[] = [];

  for (let offset = 1; offset <= 7 && missedActiveDays.length < 2; offset += 1) {
    const d = addDays(today, -offset);
    if (d < state.startDate) break;
    if (restSet.has(d)) continue;
    if (!hasAnyCompletedAnchor(state.dailyAnchors[d])) {
      missedActiveDays.push(d);
    } else {
      break;
    }
  }

  if (missedActiveDays.length >= 2) {
    return {
      ...state,
      reentryFloorDaysLeft: 2,
      updatedAt: new Date().toISOString(),
    };
  }
  return state;
}

/**
 * Toggles a daily anchor for `date`. Completing anchors on a Re-Entry Floor day
 * decrements `reentryFloorDaysLeft` once per day until normal tier is restored.
 */
export function toggleRoadmapAnchor(
  state: ComebackRoadmapState,
  date: string,
  anchorId: string,
  done?: boolean
): ComebackRoadmapState {
  const prevDay = state.dailyAnchors[date] ?? {};
  const hadAnyBefore = hasAnyCompletedAnchor(prevDay);
  const nextVal = done ?? !prevDay[anchorId];
  const nextDay = { ...prevDay, [anchorId]: nextVal };
  const hasAnyAfter = hasAnyCompletedAnchor(nextDay);

  let reentryFloorDaysLeft = state.reentryFloorDaysLeft;
  if (!hadAnyBefore && hasAnyAfter && reentryFloorDaysLeft > 0) {
    reentryFloorDaysLeft = Math.max(0, reentryFloorDaysLeft - 1);
  }

  return {
    ...state,
    reentryFloorDaysLeft,
    dailyAnchors: {
      ...state.dailyAnchors,
      [date]: nextDay,
    },
    updatedAt: new Date().toISOString(),
  };
}

/** Records completed focus minutes for `date`, capped cleanly at 240m/day for roadmap accounting. */
export function recordRoadmapDeepMinutes(
  state: ComebackRoadmapState,
  date: string,
  addedMinutes: number
): ComebackRoadmapState {
  if (!Number.isFinite(addedMinutes) || addedMinutes <= 0) return state;
  const current = state.deepMinutesByDate[date] ?? 0;
  const nextTotal = Math.min(DAILY_DEEP_CAP_MINUTES, Math.round(current + addedMinutes));
  return {
    ...state,
    deepMinutesByDate: {
      ...state.deepMinutesByDate,
      [date]: nextTotal,
    },
    updatedAt: new Date().toISOString(),
  };
}

/** Computes adherence % over the last 7 calendar days ending on `today` (excluding planned rest days & pre-start days). */
export function computeWeekAdherencePct(state: ComebackRoadmapState, today: string): number {
  const restSet = new Set(state.plannedRestDates);
  const visibleCount = Math.max(1, getVisibleAnchors(state, today).filter((a) => a.id !== 'weekly_calibration').length);
  let earned = 0;
  let possible = 0;

  for (let i = 0; i < 7; i += 1) {
    const d = addDays(today, -i);
    if (d < state.startDate) continue;
    if (restSet.has(d)) continue;
    const dayMap = state.dailyAnchors[d] ?? {};
    const completed = Object.entries(dayMap).filter(([k, v]) => k !== 'weekly_calibration' && v).length;
    earned += Math.min(visibleCount, completed);
    possible += visibleCount;
  }

  if (possible === 0) return 0;
  return Math.round((earned / possible) * 100);
}

/**
 * Sunday 10-Min Check-In deterministic progression logic:
 * - >= 85%: PROGRESS_OVERLOAD (if recovery/deload week, saves `preDeloadEarnedUpgrade = true` instead of jumping mid-deload; otherwise +1 tier up to 7)
 * - 60..84%: CONSOLIDATE_HOLD (apply any banked `preDeloadEarnedUpgrade` if now out of deload)
 * - < 60%: DEESCALATE_AND_AUDIT (-1 tier down to 0, records friction reason)
 */
export function evaluateSundayCalibration(
  state: ComebackRoadmapState,
  weekAdherencePct: number,
  frictionReason?: string,
  today?: string
): { state: ComebackRoadmapState; action: ComebackCalibrationAction } {
  const refDate = today ?? addDays(state.startDate, Math.max(0, state.lastCalibrationWeek * 7));
  const pos = getRoadmapPosition(state, refDate);
  const pct = clamp(Math.round(weekAdherencePct), 0, 100);

  let action: ComebackCalibrationAction;
  let nextWorkingTier = state.workingTier;
  let preDeloadEarnedUpgrade = state.preDeloadEarnedUpgrade;

  if (pct >= 85) {
    action = 'PROGRESS_OVERLOAD';
    if (pos.isDeloadWeek) {
      preDeloadEarnedUpgrade = true;
    } else {
      const bonus = preDeloadEarnedUpgrade ? 1 : 0;
      nextWorkingTier = Math.min(7, state.workingTier + 1 + bonus);
      preDeloadEarnedUpgrade = false;
    }
  } else if (pct >= 60) {
    action = 'CONSOLIDATE_HOLD';
    if (!pos.isDeloadWeek && preDeloadEarnedUpgrade) {
      nextWorkingTier = Math.min(7, state.workingTier + 1);
      preDeloadEarnedUpgrade = false;
    }
  } else {
    action = 'DEESCALATE_AND_AUDIT';
    nextWorkingTier = Math.max(0, state.workingTier - 1);
    preDeloadEarnedUpgrade = false;
  }

  const nextState: ComebackRoadmapState = {
    ...state,
    workingTier: nextWorkingTier,
    preDeloadEarnedUpgrade,
    lastCalibrationWeek: pos.weekNumber,
    lastDecision: {
      week: pos.weekNumber,
      action,
      ...(frictionReason?.trim() ? { frictionReason: frictionReason.trim().slice(0, 120) } : {}),
      at: new Date().toISOString(),
    },
    updatedAt: new Date().toISOString(),
  };

  return { state: nextState, action };
}

/**
 * Estimates habit automaticity from anchor consistency + latest start-difficulty rating (1=easy .. 5=hard).
 * Grounded honestly in the 59-66 day median (range 4-335 days depending on habit complexity), NEVER the "21-day myth".
 */
export function estimateAutomaticity(
  state: ComebackRoadmapState,
  today: string
): AutomaticityEstimate {
  const activeDates = Object.entries(state.dailyAnchors)
    .filter(([date, map]) => date >= state.startDate && date <= today && hasAnyCompletedAnchor(map))
    .map(([date]) => date);

  const daysPracticed = activeDates.length;
  // Asymptotic curve centered around the 59-66 day median: reaches ~65% at day 40, ~82% at day 66
  const practiceCurve = 1 - Math.exp(-daysPracticed / 38);

  const latestFriction =
    state.frictionRatings.length > 0
      ? state.frictionRatings[state.frictionRatings.length - 1].score
      : 3;
  // Lower start-friction (1 = effortless) boosts automaticity; higher friction (5 = heavy) dampens it
  const frictionFactor = 1.12 - (latestFriction - 1) * 0.08; // 1.12 down to 0.80

  const pct = daysPracticed === 0 ? 0 : clamp(Math.round(practiceCurve * frictionFactor * 100), 1, 98);

  const stageLabel =
    pct < 25
      ? 'Building the groove'
      : pct < 55
        ? 'Getting steadier'
        : pct < 80
          ? 'Becoming your normal'
          : 'Feels natural';

  return {
    pct,
    stageLabel,
    medianNote: 'Most daily habits feel automatic around day 59–66 (varies widely by difficulty).',
    daysPracticed,
  };
}

/**
 * Parses HH:MM to minutes since midnight (0..1439).
 */
export function parseTimeHHMM(hhmm: string, fallbackMinutes = 21 * 60 + 30): number {
  if (!TIME_HHMM_RE.test(hhmm)) return fallbackMinutes;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Evening Wind-Down Guardrail:
 * Returns true when `nowMinutes` is within 60 minutes before `bedtimeCutoff` OR later into the night
 * (wrapping cleanly past midnight until 05:00 / 300m).
 */
export function isCircadianGuardrailActive(nowMinutes: number, bedtimeCutoff: string): boolean {
  const safeNow = ((Math.floor(nowMinutes) % 1440) + 1440) % 1440;
  const cutoff = parseTimeHHMM(bedtimeCutoff, 21 * 60 + 30);
  const armStart = ((cutoff - 60) % 1440 + 1440) % 1440;
  const morningEnd = 5 * 60; // 05:00

  if (armStart > morningEnd) {
    // Typical evening cutoff (e.g. cutoff 21:30 -> armStart 20:30 .. 23:59 OR 00:00 .. 04:59)
    return safeNow >= armStart || safeNow < morningEnd;
  }
  // Early-morning bedtime cutoff (e.g. 00:30 -> armStart 23:30..04:59 or 01:30 -> armStart 00:30..04:59)
  return safeNow >= armStart && safeNow < morningEnd;
}

/** Defensive normalizer for localStorage / cloud sync. */
export function normalizeComebackRoadmap(raw: unknown): ComebackRoadmapState | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.startDate !== 'string' || !DATE_KEY_RE.test(obj.startDate)) return undefined;

  const trackId: ComebackTrackId =
    typeof obj.trackId === 'string' && VALID_TRACK_IDS.has(obj.trackId as ComebackTrackId)
      ? (obj.trackId as ComebackTrackId)
      : 'custom_2027';
  const track = getComebackTrack(trackId);

  const rawWoop =
    obj.woop && typeof obj.woop === 'object' ? (obj.woop as Record<string, unknown>) : {};
  const woop: ComebackWoop = {
    wish: typeof rawWoop.wish === 'string' ? rawWoop.wish.slice(0, 180) : '',
    outcome: typeof rawWoop.outcome === 'string' ? rawWoop.outcome.slice(0, 180) : '',
    innerObstacle: typeof rawWoop.innerObstacle === 'string' ? rawWoop.innerObstacle.slice(0, 180) : '',
    ifThenPlan: typeof rawWoop.ifThenPlan === 'string' ? rawWoop.ifThenPlan.slice(0, 220) : '',
  };

  const capstoneMilestones: ComebackCapstoneMilestone[] = Array.isArray(obj.capstoneMilestones)
    ? obj.capstoneMilestones
        .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
        .map((m, idx) => ({
          id: typeof m.id === 'string' && m.id.trim() ? m.id : `ms_${idx + 1}`,
          label: typeof m.label === 'string' ? m.label.slice(0, 120) : `Milestone ${idx + 1}`,
          done: Boolean(m.done),
        }))
        .slice(0, 5)
    : [];

  const dailyAnchors: Record<string, Record<string, boolean>> = {};
  if (obj.dailyAnchors && typeof obj.dailyAnchors === 'object' && !Array.isArray(obj.dailyAnchors)) {
    for (const [dateKey, dayVal] of Object.entries(obj.dailyAnchors as Record<string, unknown>)) {
      if (!DATE_KEY_RE.test(dateKey) || !dayVal || typeof dayVal !== 'object' || Array.isArray(dayVal)) continue;
      const cleanDay: Record<string, boolean> = {};
      for (const [anchorId, done] of Object.entries(dayVal as Record<string, unknown>)) {
        if (anchorId === '__proto__' || anchorId === 'constructor' || anchorId === 'prototype') continue;
        cleanDay[anchorId] = Boolean(done);
      }
      dailyAnchors[dateKey] = cleanDay;
    }
  }

  const deepMinutesByDate: Record<string, number> = {};
  if (
    obj.deepMinutesByDate &&
    typeof obj.deepMinutesByDate === 'object' &&
    !Array.isArray(obj.deepMinutesByDate)
  ) {
    for (const [dateKey, mins] of Object.entries(obj.deepMinutesByDate as Record<string, unknown>)) {
      if (!DATE_KEY_RE.test(dateKey) || typeof mins !== 'number' || !Number.isFinite(mins) || mins < 0) continue;
      deepMinutesByDate[dateKey] = Math.min(DAILY_DEEP_CAP_MINUTES, Math.round(mins));
    }
  }

  const frictionRatings: ComebackFrictionRating[] = Array.isArray(obj.frictionRatings)
    ? obj.frictionRatings
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
        .map((r) => {
          const score =
            typeof r.score === 'number' && Number.isFinite(r.score)
              ? (clamp(Math.round(r.score), 1, 5) as 1 | 2 | 3 | 4 | 5)
              : 3;
          return {
            week:
              typeof r.week === 'number' && Number.isFinite(r.week)
                ? clamp(Math.round(r.week), 1, 12)
                : 1,
            score,
            date: typeof r.date === 'string' && DATE_KEY_RE.test(r.date) ? r.date : obj.startDate as string,
          };
        })
        .slice(-24)
    : [];

  const plannedRestDates = Array.isArray(obj.plannedRestDates)
    ? Array.from(
        new Set(
          obj.plannedRestDates.filter((d): d is string => typeof d === 'string' && DATE_KEY_RE.test(d))
        )
      ).slice(-60)
    : [];

  const rawDecision =
    obj.lastDecision && typeof obj.lastDecision === 'object'
      ? (obj.lastDecision as Record<string, unknown>)
      : null;
  const lastDecision =
    rawDecision &&
    (rawDecision.action === 'PROGRESS_OVERLOAD' ||
      rawDecision.action === 'CONSOLIDATE_HOLD' ||
      rawDecision.action === 'DEESCALATE_AND_AUDIT') &&
    typeof rawDecision.week === 'number' &&
    typeof rawDecision.at === 'string'
      ? {
          week: clamp(Math.round(rawDecision.week), 1, 12),
          action: rawDecision.action as ComebackCalibrationAction,
          ...(typeof rawDecision.frictionReason === 'string' && rawDecision.frictionReason.trim()
            ? { frictionReason: rawDecision.frictionReason.slice(0, 120) }
            : {}),
          at: rawDecision.at,
        }
      : undefined;

  return {
    trackId,
    title: typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim().slice(0, 80) : track.name,
    startDate: obj.startDate,
    bedtimeCutoff:
      typeof obj.bedtimeCutoff === 'string' && TIME_HHMM_RE.test(obj.bedtimeCutoff)
        ? obj.bedtimeCutoff
        : '21:30',
    woop,
    capstoneTitle:
      typeof obj.capstoneTitle === 'string' && obj.capstoneTitle.trim()
        ? obj.capstoneTitle.trim().slice(0, 140)
        : track.capstoneExample,
    capstoneMilestones,
    workingTier:
      typeof obj.workingTier === 'number' && Number.isFinite(obj.workingTier)
        ? clamp(Math.round(obj.workingTier), 0, 7)
        : 1,
    preDeloadEarnedUpgrade: Boolean(obj.preDeloadEarnedUpgrade),
    chaosFloorActive: Boolean(obj.chaosFloorActive),
    reentryFloorDaysLeft:
      typeof obj.reentryFloorDaysLeft === 'number' && Number.isFinite(obj.reentryFloorDaysLeft)
        ? clamp(Math.round(obj.reentryFloorDaysLeft), 0, 2)
        : 0,
    dailyAnchors,
    deepMinutesByDate,
    frictionRatings,
    lastCalibrationWeek:
      typeof obj.lastCalibrationWeek === 'number' && Number.isFinite(obj.lastCalibrationWeek)
        ? clamp(Math.round(obj.lastCalibrationWeek), 0, 12)
        : 0,
    ...(lastDecision ? { lastDecision } : {}),
    plannedRestDates,
    ...(typeof obj.updatedAt === 'string' ? { updatedAt: obj.updatedAt } : {}),
  };
}
