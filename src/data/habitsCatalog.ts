import dailyHabitsJson from './dailyHabits.json' with { type: 'json' };
import type {
  BiologicalPhase,
  CreatorOrigin,
  Habit,
  HabitContextTag,
  HabitElo,
  HabitPackDefinition,
  HabitPillar,
  HabitTier,
  HabitTierLabel,
  HabitTimeWindow,
  LimbicFriction,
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

export const CURATED_HABIT_PACKS: HabitPackDefinition[] = [
  {
    id: 'circadian_sleep',
    title: 'Circadian Sunlight & Sleep Hygiene',
    subtitle: 'Anchor your wake and sleep signals without 5 AM dogma.',
    habitIds: ['H001', 'H006', 'H010', 'H016', 'H025', 'H017'],
  },
  {
    id: 'digital_detox_bookends',
    title: 'Digital Detox Bookends',
    subtitle: 'Protect the first morning hour and last 30 minutes before bed.',
    habitIds: ['H022', 'H038', 'H039', 'H040', 'H044', 'H059'],
  },
  {
    id: 'amcc_micro_sucks',
    title: 'aMCC Micro-Sucks',
    subtitle: 'One small deliberate discomfort daily to train grit.',
    habitIds: ['H002', 'H034', 'H047', 'H055', 'H058', 'H078'],
  },
  {
    id: 'builder_proof_of_work',
    title: 'Builder Proof-of-Work',
    subtitle: 'Deep output sprints before feeds or reactive messages.',
    habitIds: ['H031', 'H036', 'H051', 'H054', 'H056', 'H092'],
  },
  {
    id: 'offline_connection_voice',
    title: 'Vinh Giang Offline Connection & Voice Quests',
    subtitle: 'Build vocal clarity, presence, and calm face-to-face ease.',
    habitIds: ['H064', 'H065', 'H067', 'H074', 'H077', 'H078'],
  },
];

const VALID_PILLARS = new Set<string>(HABIT_PILLARS);
const VALID_TAGS = new Set<string>(['Solo', 'Daily', 'Study', 'Work', 'Public']);
const VALID_WINDOWS = new Set<string>(['morning', 'evening', 'anytime']);
const VALID_ORIGINS = new Set<string>(['huberman', 'shamani', 'giang', 'core']);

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

function parseMinutesFallback(timeNeeded: string): number {
  const m = timeNeeded.match(/(\d+)/);
  return m ? Math.max(1, Number(m[1])) : 10;
}

/**
 * Validates and normalizes an imported Habit JSON array (e.g., user's 100-200 habit catalog).
 * Strictly enforces tier -> habitElo (600/1000/1400/1800).
 * Safely defaults missing `timeWindow` to "anytime" and optional v2 metadata to sensible values.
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
    if (typeof obj.estimatedMinutes === 'number' && Number.isFinite(obj.estimatedMinutes) && obj.estimatedMinutes > 0) {
      habit.estimatedMinutes = Math.round(obj.estimatedMinutes);
    } else if (typeof obj.circadianPhase === 'number') {
      habit.estimatedMinutes = parseMinutesFallback(timeNeeded);
    }
    if (typeof obj.creatorOrigin === 'string' && VALID_ORIGINS.has(obj.creatorOrigin)) {
      habit.creatorOrigin = obj.creatorOrigin as CreatorOrigin;
    }

    habits.push(habit);
  }

  return { valid: true, habits };
}
