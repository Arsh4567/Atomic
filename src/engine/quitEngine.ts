import { buildRoadmap, QUIT_LENGTH_DAYS, QUIT_MILESTONES, QUIT_STAGES, QUIT_STEP_IDS, type QuitStage, type QuitStep } from '../data/quitRoadmap';
import { getQuitTarget, isQuitTargetId } from '../data/quitTargets';
import type { QuitDayMark, QuitPlan, QuitSlip, QuitStepRecord, QuitTargetId } from '../types';
import { addDays, diffCalendarDays, formatDateKey } from './eloEngine';

/**
 * The rules of the quit roadmap, without any screen or storage code.
 *
 * Progress is the total number of clean days, not the current streak. A slip means one day does not
 * count. It never takes away days, steps or the place on the path.
 */

export const MAX_QUIT_PLANS = 12;
const MAX_DAY_ENTRIES = 1100;
const MAX_SLIPS = 200;

export interface QuitPlanInput {
  targetId: QuitTargetId;
  customName?: string;
  startDate: string;
  rule: string;
  why: string;
  triggers: string[];
  swap?: string;
  minutesPerDay: number;
  moneyPerDay: number;
  currency: string;
}

const newId = (prefix: string): string =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

export function createQuitPlan(input: QuitPlanInput, nowIso: string = new Date().toISOString()): QuitPlan {
  const target = getQuitTarget(input.targetId);
  const customName = input.targetId === 'custom' ? input.customName?.trim().slice(0, 40) : undefined;
  return {
    id: newId('quit'),
    targetId: input.targetId,
    ...(customName ? { customName } : {}),
    startDate: input.startDate,
    rule: input.rule.trim().slice(0, 200) || target.rule,
    why: input.why.trim().slice(0, 280),
    triggers: input.triggers.slice(0, 6),
    swap: input.swap?.trim().slice(0, 80) ?? '',
    minutesPerDay: clamp(Math.round(input.minutesPerDay) || 0, 0, 960),
    moneyPerDay: clamp(Math.round((input.moneyPerDay || 0) * 100) / 100, 0, 1_000_000),
    currency: input.currency.slice(0, 4) || '$',
    days: {},
    steps: {},
    slips: [],
    celebrated: 0,
    createdAt: nowIso,
  };
}

/** The newest plan that has not been ended. */
export function getActiveQuitPlan(plans: QuitPlan[] | undefined): QuitPlan | null {
  let active: QuitPlan | null = null;
  for (const plan of plans ?? []) {
    if (!plan.endedAt && (!active || plan.createdAt > active.createdAt)) active = plan;
  }
  return active;
}

/** Adds a plan and closes the one that was active, so there is only one walk at a time. */
export function startQuitPlan(plans: QuitPlan[] | undefined, plan: QuitPlan): QuitPlan[] {
  const closed = (plans ?? []).map((p) => (p.endedAt ? p : { ...p, endedAt: plan.createdAt }));
  return [plan, ...closed].slice(0, MAX_QUIT_PLANS);
}

export function updateQuitPlan(plans: QuitPlan[] | undefined, id: string, fn: (p: QuitPlan) => QuitPlan): QuitPlan[] {
  return (plans ?? []).map((p) => (p.id === id ? fn(p) : p));
}

export function endQuitPlan(plan: QuitPlan, nowIso: string = new Date().toISOString()): QuitPlan {
  return { ...plan, endedAt: nowIso };
}

/** Picks an old walk up again. Time in between is not judged: those days are simply asked about. */
export function resumeQuitPlan(plans: QuitPlan[] | undefined, id: string, nowIso: string = new Date().toISOString()): QuitPlan[] {
  const today = formatDateKey(new Date(nowIso));
  return (plans ?? []).map((p) => {
    if (p.id !== id) return p.endedAt ? p : { ...p, endedAt: nowIso };
    const { endedAt: _ended, ...rest } = p;
    // The pause does not count for or against anyone, so the calendar starts again from today
    return { ...rest, createdAt: nowIso, startDate: today };
  });
}

export function quitPlanName(plan: Pick<QuitPlan, 'targetId' | 'customName'>): string {
  return plan.targetId === 'custom' && plan.customName ? plan.customName : getQuitTarget(plan.targetId).name;
}

export function quitPlanShortName(plan: Pick<QuitPlan, 'targetId' | 'customName'>): string {
  return plan.targetId === 'custom' && plan.customName ? plan.customName : getQuitTarget(plan.targetId).short;
}

export type QuitStepStatus = 'done' | 'open' | 'locked';

export interface QuitStepView extends QuitStep {
  status: QuitStepStatus;
  record?: QuitStepRecord;
}

export interface QuitStats {
  started: boolean;
  daysUntilStart: number;
  /** All clean days so far, today included once it is marked */
  cleanTotal: number;
  /** The clean day the person is on right now (1 = first day) */
  currentDay: number;
  /** Clean days in a row up to the last answered day */
  run: number;
  bestRun: number;
  todayMark: QuitDayMark | null;
  /** Past days nobody answered for, oldest first */
  unanswered: string[];
  /** 0 = midnight, 1 = morning */
  light: number;
  stage: QuitStage;
  steps: QuitStepView[];
  stepsDone: number;
  /** First open step that is not done */
  nextStep: QuitStepView | null;
  /** First step that is still locked */
  upcoming: QuitStepView | null;
  minutesBack: number;
  moneyBack: number;
  nextMilestone: number | null;
  arrived: boolean;
}

/** Early days move the sky more than late ones, because early days are harder. */
export function lightForCleanDays(cleanDays: number): number {
  return Math.pow(clamp(cleanDays / QUIT_LENGTH_DAYS, 0, 1), 0.62);
}

export function stageForDay(day: number): QuitStage {
  let current = QUIT_STAGES[0];
  for (const stage of QUIT_STAGES) if (day >= stage.from) current = stage;
  return current;
}

function longestRun(days: Record<string, QuitDayMark>): number {
  let best = 0;
  let run = 0;
  let prev = '';
  for (const date of Object.keys(days).sort()) {
    if (days[date] !== 'clean') run = 0;
    else run = prev && run > 0 && diffCalendarDays(prev, date) === 1 ? run + 1 : 1;
    prev = date;
    best = Math.max(best, run);
  }
  return best;
}

export function getQuitStats(plan: QuitPlan, today: string = formatDateKey()): QuitStats {
  const age = diffCalendarDays(plan.startDate, today);
  const started = age >= 0;
  const todayMark = plan.days[today] ?? null;

  const cleanTotal = Object.values(plan.days).filter((m) => m === 'clean').length;
  const cleanBefore = cleanTotal - (todayMark === 'clean' ? 1 : 0);
  const currentDay = started ? cleanBefore + 1 : 0;

  const unanswered: string[] = [];
  for (let i = 0; i < Math.min(age, MAX_DAY_ENTRIES); i += 1) {
    const date = addDays(plan.startDate, i);
    if (!plan.days[date]) unanswered.push(date);
  }

  let run = 0;
  let cursor = todayMark ? today : addDays(today, -1);
  while (plan.days[cursor] === 'clean') {
    run += 1;
    cursor = addDays(cursor, -1);
  }

  const steps: QuitStepView[] = buildRoadmap(getQuitTarget(plan.targetId)).map((step) => {
    const record = plan.steps[step.id];
    const open = step.day === 0 || (started && currentDay >= step.day);
    return { ...step, ...(record ? { record } : {}), status: record ? 'done' : open ? 'open' : 'locked' };
  });

  const minutesBack = cleanTotal * plan.minutesPerDay;
  return {
    started,
    daysUntilStart: Math.max(0, -age),
    cleanTotal,
    currentDay,
    run,
    bestRun: longestRun(plan.days),
    todayMark,
    unanswered,
    light: lightForCleanDays(cleanTotal),
    stage: stageForDay(currentDay),
    steps,
    stepsDone: steps.filter((s) => s.status === 'done').length,
    nextStep: steps.find((s) => s.status === 'open') ?? null,
    upcoming: steps.find((s) => s.status === 'locked') ?? null,
    minutesBack,
    moneyBack: Math.round(cleanTotal * plan.moneyPerDay * 100) / 100,
    nextMilestone: QUIT_MILESTONES.find((m) => m.day > cleanTotal)?.day ?? null,
    arrived: cleanTotal >= QUIT_LENGTH_DAYS,
  };
}

export function markQuitDay(plan: QuitPlan, date: string, mark: QuitDayMark): QuitPlan {
  if (plan.days[date] === mark || diffCalendarDays(plan.startDate, date) < 0) return plan;
  return { ...plan, days: { ...plan.days, [date]: mark } };
}

/** Takes back the answer for a day, and the slip notes that belong to it. */
export function clearQuitDay(plan: QuitPlan, date: string): QuitPlan {
  if (!plan.days[date]) return plan;
  const { [date]: _removed, ...days } = plan.days;
  return { ...plan, days, slips: plan.slips.filter((s) => s.date !== date) };
}

export function recordQuitSlip(
  plan: QuitPlan,
  input: { date: string; trigger: string; lesson: string },
  nowIso: string = new Date().toISOString()
): QuitPlan {
  const slip: QuitSlip = {
    id: newId('slip'),
    date: input.date,
    at: nowIso,
    trigger: input.trigger.trim().slice(0, 80),
    lesson: input.lesson.trim().slice(0, 240),
  };
  return { ...markQuitDay(plan, input.date, 'slip'), slips: [slip, ...plan.slips].slice(0, MAX_SLIPS) };
}

/** Answers for days the person was away: everything was clean except `slipDates`. */
export function fillQuitGap(plan: QuitPlan, dates: string[], slipDates: string[]): QuitPlan {
  const slips = new Set(slipDates);
  const days = { ...plan.days };
  for (const date of dates) if (!days[date]) days[date] = slips.has(date) ? 'slip' : 'clean';
  return { ...plan, days };
}

export function completeQuitStep(
  plan: QuitPlan,
  stepId: string,
  note?: string,
  nowIso: string = new Date().toISOString()
): QuitPlan {
  if (!QUIT_STEP_IDS.has(stepId)) return plan;
  const text = note?.trim().slice(0, 600);
  const doneAt = plan.steps[stepId]?.doneAt ?? nowIso;
  return { ...plan, steps: { ...plan.steps, [stepId]: { doneAt, ...(text ? { note: text } : {}) } } };
}

/** Highest milestone reached that has not had its moment yet, or null. */
export function pendingMilestone(plan: QuitPlan, cleanTotal: number): number | null {
  let hit: number | null = null;
  for (const m of QUIT_MILESTONES) if (m.day <= cleanTotal && m.day > plan.celebrated) hit = m.day;
  return hit;
}

export function formatTimeBack(minutes: number): string {
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const hours = Math.round(minutes / 6) / 10;
  if (hours < 48) return `${hours} h`;
  return `${Math.round((hours / 24) * 10) / 10} days`;
}

export function formatMoneyBack(amount: number, currency: string): string {
  const value = amount >= 100 || Number.isInteger(amount) ? Math.round(amount).toLocaleString() : amount.toFixed(2);
  return `${currency}${value}`;
}

/** Message the person can send to someone they trust. It does not name the habit unless they add it. */
export function buildTellMessage(startDate: string, today: string): string {
  const when = startDate > today ? 'soon' : 'now';
  return `Hey, I am quitting something that has been taking too much of my time, starting ${when}. You do not have to do anything. Just ask me how it is going now and then?`;
}

// ---------------------------------------------------------------------------------------------
// Reading saved data (this device, the cloud or a backup file)
// ---------------------------------------------------------------------------------------------

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isRecord = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const isDate = (v: unknown): v is string => typeof v === 'string' && DATE_RE.test(v) && !Number.isNaN(Date.parse(v));
const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v: unknown, max: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, 0, max) : 0;

export function normalizeQuitPlans(raw: unknown): QuitPlan[] {
  if (!Array.isArray(raw)) return [];
  const plans: QuitPlan[] = [];
  for (const item of raw) {
    if (!isRecord(item) || typeof item.id !== 'string' || !item.id) continue;
    if (!isQuitTargetId(item.targetId) || !isDate(item.startDate)) continue;

    const days: Record<string, QuitDayMark> = {};
    if (isRecord(item.days)) {
      for (const date of Object.keys(item.days).filter(isDate).sort().slice(-MAX_DAY_ENTRIES)) {
        const mark = item.days[date];
        if (mark === 'clean' || mark === 'slip') days[date] = mark;
      }
    }
    const steps: Record<string, QuitStepRecord> = {};
    if (isRecord(item.steps)) {
      for (const id of QUIT_STEP_IDS) {
        const rec = Object.prototype.hasOwnProperty.call(item.steps, id) ? item.steps[id] : null;
        if (!isRecord(rec) || typeof rec.doneAt !== 'string') continue;
        const note = text(rec.note, 600);
        steps[id] = { doneAt: rec.doneAt, ...(note ? { note } : {}) };
      }
    }
    const slips: QuitSlip[] = (Array.isArray(item.slips) ? item.slips : [])
      .filter((s): s is Record<string, unknown> => isRecord(s) && typeof s.id === 'string' && isDate(s.date))
      .slice(0, MAX_SLIPS)
      .map((s) => ({
        id: s.id as string,
        date: s.date as string,
        at: typeof s.at === 'string' ? s.at : `${s.date as string}T12:00:00.000Z`,
        trigger: text(s.trigger, 80),
        lesson: text(s.lesson, 240),
      }));

    const customName = text(item.customName, 40).trim();
    plans.push({
      id: item.id.slice(0, 80),
      targetId: item.targetId,
      ...(customName ? { customName } : {}),
      startDate: item.startDate,
      rule: text(item.rule, 200) || getQuitTarget(item.targetId).rule,
      why: text(item.why, 280),
      triggers: (Array.isArray(item.triggers) ? item.triggers : [])
        .filter((t): t is string => typeof t === 'string')
        .map((t) => t.slice(0, 80))
        .slice(0, 6),
      swap: text(item.swap, 80),
      minutesPerDay: Math.round(num(item.minutesPerDay, 960)),
      moneyPerDay: num(item.moneyPerDay, 1_000_000),
      currency: text(item.currency, 4) || '$',
      days,
      steps,
      slips,
      celebrated: Math.floor(num(item.celebrated, QUIT_LENGTH_DAYS)),
      createdAt: typeof item.createdAt === 'string' ? item.createdAt : `${item.startDate}T00:00:00.000Z`,
      ...(typeof item.endedAt === 'string' ? { endedAt: item.endedAt } : {}),
    });
  }
  return plans.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, MAX_QUIT_PLANS);
}
