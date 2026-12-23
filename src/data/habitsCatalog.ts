import dailyHabitsJson from './dailyHabits.json' with { type: 'json' };
import type {
  Habit,
  HabitContextTag,
  HabitElo,
  HabitPillar,
  HabitTier,
  HabitTierLabel,
  HabitTimeWindow,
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

const VALID_PILLARS = new Set<string>(HABIT_PILLARS);
const VALID_TAGS = new Set<string>(['Solo', 'Daily', 'Study', 'Work', 'Public']);
const VALID_WINDOWS = new Set<string>(['morning', 'evening', 'anytime']);

/**
 * Default habit catalog loaded from src/data/dailyHabits.json.
 * Users can also replace it at runtime via Settings > Import Habit JSON.
 */
export const DEFAULT_HABITS_CATALOG: Habit[] = dailyHabitsJson as Habit[];

export interface CatalogValidationResult {
  valid: boolean;
  habits?: Habit[];
  error?: string;
}

/**
 * Validates and normalizes an imported Habit JSON array (e.g., user's 100-200 habit catalog).
 * Strictly enforces tier -> habitElo (600/1000/1400/1800).
 * Safely defaults missing `timeWindow` to "anytime".
 */
export function validateHabitsCatalogJson(rawJson: string): CatalogValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    return { valid: false, error: `Invalid JSON syntax: ${err instanceof Error ? err.message : 'parse error'}` };
  }

  if (!Array.isArray(parsed)) {
    return { valid: false, error: 'Root JSON value must be an array of habit objects.' };
  }
  if (parsed.length < 3) {
    return { valid: false, error: 'Catalog must contain at least 3 habits.' };
  }

  const seenIds = new Set<string>();
  const habits: Habit[] = [];

  for (let i = 0; i < parsed.length; i++) {
    const item = parsed[i];
    if (!item || typeof item !== 'object') {
      return { valid: false, error: `Item at index ${i} must be an object.` };
    }
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim() : '';
    if (!id) {
      return { valid: false, error: `Item at index ${i} is missing a non-empty string "id".` };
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

    const tierNum = Number(obj.tier);
    if (tierNum !== 1 && tierNum !== 2 && tierNum !== 3 && tierNum !== 4) {
      return { valid: false, error: `Habit "${id}" has invalid tier "${obj.tier}". Expected 1, 2, 3, or 4.` };
    }
    const tier = tierNum as HabitTier;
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

    habits.push({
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
    });
  }

  return { valid: true, habits };
}
