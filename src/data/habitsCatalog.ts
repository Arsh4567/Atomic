import type {
  BiologicalPhase,
  CreatorOrigin,
  Habit,
  HabitContextTag,
  HabitElo,
  HabitPackDefinition,
  HabitPillar,
  HabitSystemStep,
  HabitTier,
  HabitTierLabel,
  HabitTimeWindow,
  LimbicFriction,
  SystemMeta,
} from '../types';

export const HABIT_PILLARS: HabitPillar[] = [
  'Body & Energy',
  'Focus & Mind',
  'Discipline & Order',
  'Social & Voice',
  'Skill & Growth',
];

export const TIER_TO_ELO: Record<HabitTier, HabitElo> = {
  1: 600,
  2: 1000,
  3: 1400,
  4: 1800,
};

export const TIER_TO_LABEL: Record<HabitTier, HabitTierLabel> = {
  1: 'Tiny',
  2: 'Standard',
  3: 'Hard',
  4: 'Elite',
};

/**
 * Built-in catalog removed by design — users load their own high-productivity System file.
 */
export const DEFAULT_HABITS_CATALOG: Habit[] = [];

/**
 * Curated packs populate dynamically once a System file supplies packs or habits.
 */
export const CURATED_HABIT_PACKS: HabitPackDefinition[] = [];

const VALID_PILLARS = new Set<string>(HABIT_PILLARS);
const VALID_TAGS = new Set<string>(['Solo', 'Daily', 'Study', 'Work', 'Public']);
const VALID_WINDOWS = new Set<string>(['morning', 'evening', 'anytime']);
const VALID_ORIGINS = new Set<string>(['huberman', 'shamani', 'giang', 'core']);
const FORBIDDEN_IDS = new Set<string>(['__proto__', 'constructor', 'prototype']);

export interface CatalogValidationResult {
  valid: boolean;
  habits?: Habit[];
  systemMeta?: SystemMeta;
  error?: string;
}

function parseMinutesFallback(timeNeeded: string): number {
  const m = timeNeeded.match(/(\d+)/);
  return m ? Math.max(1, Number(m[1])) : 10;
}

/** Resolve total guided session duration in seconds for any Habit. */
export function getHabitSessionSeconds(habit: Habit): number {
  if (
    Array.isArray(habit.steps) &&
    habit.steps.length > 0
  ) {
    const sum = habit.steps.reduce(
      (acc, s) => acc + (Number.isFinite(s.durationSeconds) && s.durationSeconds > 0 ? Math.round(s.durationSeconds) : 0),
      0
    );
    if (sum >= 15) return sum;
  }
  if (typeof habit.durationSeconds === 'number' && Number.isFinite(habit.durationSeconds) && habit.durationSeconds >= 15) {
    return Math.round(habit.durationSeconds);
  }
  if (typeof habit.estimatedMinutes === 'number' && Number.isFinite(habit.estimatedMinutes) && habit.estimatedMinutes > 0) {
    return Math.round(habit.estimatedMinutes * 60);
  }
  const parsedMin = parseMinutesFallback(habit.timeNeeded || '');
  return Math.max(60, Math.min(4 * 3600, parsedMin * 60));
}

function normalizeSteps(rawSteps: unknown, habitId: string): HabitSystemStep[] | undefined {
  if (!Array.isArray(rawSteps) || rawSteps.length === 0) return undefined;
  const steps: HabitSystemStep[] = [];
  for (let idx = 0; idx < Math.min(rawSteps.length, 30); idx++) {
    const entry = rawSteps[idx];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const rawId = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `${habitId}_s${idx + 1}`;
    if (FORBIDDEN_IDS.has(rawId)) continue;
    const title = typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim().slice(0, 100) : `Step ${idx + 1}`;
    const instruction =
      typeof obj.instruction === 'string' && obj.instruction.trim()
        ? obj.instruction.trim().slice(0, 600)
        : title;
    const rawDur = Number(obj.durationSeconds ?? obj.seconds ?? (Number(obj.minutes) > 0 ? Number(obj.minutes) * 60 : 60));
    const durationSeconds = Number.isFinite(rawDur) ? Math.min(7200, Math.max(10, Math.round(rawDur))) : 60;
    steps.push({ id: rawId.slice(0, 60), title, instruction, durationSeconds });
  }
  return steps.length > 0 ? steps : undefined;
}

/**
 * Validates and normalizes an imported System / Habit JSON payload.
 * Accepts either a plain Habit[] array or `{ name/systemName, description, targetDailyCount, habits: Habit[] }`.
 * Strictly enforces numeric tier (1–4) -> habitElo (600/1000/1400/1800) and rejects prototype-pollution IDs.
 */
export function validateHabitsCatalogJson(rawJson: string): CatalogValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    return { valid: false, error: `Invalid JSON syntax: ${err instanceof Error ? err.message : 'parse error'}` };
  }

  let items: unknown[];
  let wrapperName = '';
  let wrapperDesc = '';
  let wrapperTarget: number | undefined;

  if (Array.isArray(parsed)) {
    items = parsed;
  } else if (parsed && typeof parsed === 'object' && Array.isArray((parsed as Record<string, unknown>).habits)) {
    const w = parsed as Record<string, unknown>;
    items = w.habits as unknown[];
    if (typeof w.systemName === 'string') wrapperName = w.systemName.trim().slice(0, 80);
    else if (typeof w.name === 'string') wrapperName = w.name.trim().slice(0, 80);
    if (typeof w.description === 'string') wrapperDesc = w.description.trim().slice(0, 240);
    const t = Number(w.targetDailyCount);
    if (Number.isFinite(t) && t >= 1 && t <= 20) wrapperTarget = Math.round(t);
  } else {
    return { valid: false, error: 'Root JSON must be an array of habit objects or a { name, habits } System object.' };
  }

  if (items.length < 1) {
    return { valid: false, error: 'System file must contain at least 1 habit.' };
  }
  if (items.length > 500) {
    return { valid: false, error: 'System file cannot exceed 500 habits.' };
  }

  const seenIds = new Set<string>();
  const habits: Habit[] = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item || typeof item !== 'object') {
      return { valid: false, error: `Item at index ${i} must be an object.` };
    }
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim() : '';
    if (!id || FORBIDDEN_IDS.has(id)) {
      return { valid: false, error: `Item at index ${i} has an invalid or missing string "id".` };
    }
    if (seenIds.has(id)) {
      return { valid: false, error: `Duplicate habit id "${id}" at index ${i}.` };
    }
    seenIds.add(id);

    const pillar = typeof obj.pillar === 'string' ? obj.pillar.trim() : '';
    if (!VALID_PILLARS.has(pillar)) {
      return {
        valid: false,
        error: `Habit "${id}" has invalid pillar "${pillar}". Expected one of: ${HABIT_PILLARS.join(', ')}.`,
      };
    }

    if (
      typeof obj.tier !== 'number' ||
      (obj.tier !== 1 && obj.tier !== 2 && obj.tier !== 3 && obj.tier !== 4)
    ) {
      return { valid: false, error: `Habit "${id}" has invalid tier "${String(obj.tier)}". Expected numeric 1, 2, 3, or 4.` };
    }
    const tier = obj.tier as HabitTier;
    const expectedElo = TIER_TO_ELO[tier];
    const expectedLabel = TIER_TO_LABEL[tier];

    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    if (!name) {
      return { valid: false, error: `Habit "${id}" is missing "name".` };
    }

    const actionSpec = typeof obj.actionSpec === 'string' ? obj.actionSpec.trim() : '';
    if (!actionSpec) {
      return { valid: false, error: `Habit "${id}" is missing "actionSpec".` };
    }

    const timeNeeded = typeof obj.timeNeeded === 'string' && obj.timeNeeded.trim() ? obj.timeNeeded.trim() : '10 min';
    const coreBenefit = typeof obj.coreBenefit === 'string' ? obj.coreBenefit.trim() : '';
    const fixesProblem = typeof obj.fixesProblem === 'string' ? obj.fixesProblem.trim() : '';
    const rawTag = typeof obj.contextTag === 'string' ? obj.contextTag.trim() : 'Solo';
    const contextTag: HabitContextTag = VALID_TAGS.has(rawTag) ? (rawTag as HabitContextTag) : 'Solo';

    const rawWindow = typeof obj.timeWindow === 'string' ? obj.timeWindow.trim().toLowerCase() : '';
    const timeWindow: HabitTimeWindow = VALID_WINDOWS.has(rawWindow)
      ? (rawWindow as HabitTimeWindow)
      : 'anytime';

    const habit: Habit = {
      id,
      pillar: pillar as HabitPillar,
      tier,
      tierLabel: expectedLabel,
      habitElo: expectedElo,
      name,
      actionSpec,
      timeNeeded,
      coreBenefit,
      fixesProblem,
      contextTag,
      timeWindow,
    };

    if (obj.circadianPhase === 1 || obj.circadianPhase === 2 || obj.circadianPhase === 3) {
      habit.circadianPhase = obj.circadianPhase as BiologicalPhase;
    }
    if (
      typeof obj.defaultLimbicFriction === 'number' &&
      obj.defaultLimbicFriction >= 1 &&
      obj.defaultLimbicFriction <= 5
    ) {
      habit.defaultLimbicFriction = Math.round(obj.defaultLimbicFriction) as LimbicFriction;
    }
    if (typeof obj.isMicroSuckCandidate === 'boolean') {
      habit.isMicroSuckCandidate = obj.isMicroSuckCandidate;
    }
    if (typeof obj.scrollReplacement === 'boolean') {
      habit.scrollReplacement = obj.scrollReplacement;
    }
    if (typeof obj.estimatedMinutes === 'number' && Number.isFinite(obj.estimatedMinutes) && obj.estimatedMinutes >= 0) {
      habit.estimatedMinutes = Math.round(obj.estimatedMinutes);
    } else if (typeof obj.circadianPhase === 'number') {
      habit.estimatedMinutes = parseMinutesFallback(timeNeeded);
    }
    if (typeof obj.creatorOrigin === 'string' && VALID_ORIGINS.has(obj.creatorOrigin)) {
      habit.creatorOrigin = obj.creatorOrigin as CreatorOrigin;
    }
    if (typeof obj.category === 'string' && obj.category.trim()) {
      habit.category = obj.category.trim();
    }
    if (typeof obj.systemTag === 'string' && obj.systemTag.trim()) {
      habit.systemTag = obj.systemTag.trim().slice(0, 60);
    }
    const rawDurationSeconds = Number(obj.durationSeconds);
    if (Number.isFinite(rawDurationSeconds) && rawDurationSeconds >= 15 && rawDurationSeconds <= 14400) {
      habit.durationSeconds = Math.round(rawDurationSeconds);
    }
    const steps = normalizeSteps(obj.steps, id);
    if (steps) {
      habit.steps = steps;
    }

    habits.push(habit);
  }

  const systemMeta: SystemMeta = {
    id: `sys_${Date.now().toString(36)}`,
    name: wrapperName || 'Imported System',
    description: wrapperDesc || `${habits.length} high-productivity protocol${habits.length === 1 ? '' : 's'} loaded.`,
    source: 'imported',
    loadedAt: new Date().toISOString(),
    ...(wrapperTarget ? { targetDailyCount: wrapperTarget } : {}),
  };

  return { valid: true, habits, systemMeta };
}
