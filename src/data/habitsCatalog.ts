import type { Habit, HabitContextTag, HabitElo, HabitPillar, HabitTier, HabitTierLabel } from '../types';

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

/**
 * 20 pre-populated, free, solo-friendly, equipment-free habits:
 * 1 habit per tier (1..4) for each of the 5 pillars.
 * Users can replace this with their full 200-habit JSON catalog in Settings.
 */
export const DEFAULT_HABITS_CATALOG: Habit[] = [
  // Pillar 1: Body & Energy
  {
    id: 'H001',
    pillar: 'Body & Energy',
    tier: 1,
    tierLabel: 'Tiny',
    habitElo: 600,
    name: 'Drink Water On Wake',
    actionSpec: 'Drink one full glass (300ml+) of plain water within 5 minutes of waking.',
    timeNeeded: '1 min',
    coreBenefit: 'Restores baseline hydration and triggers morning alertness.',
    fixesProblem: 'Morning sluggishness and dehydration fog.',
    contextTag: 'Daily',
  },
  {
    id: 'H002',
    pillar: 'Body & Energy',
    tier: 2,
    tierLabel: 'Standard',
    habitElo: 1000,
    name: 'Daily Brisk Walk',
    actionSpec: 'Walk continuously outside at a brisk pace for 20 minutes without checking your phone.',
    timeNeeded: '20 min',
    coreBenefit: 'Improves cardiovascular endurance and clears mental fatigue.',
    fixesProblem: 'Sedentary stagnation and midday energy crashes.',
    contextTag: 'Solo',
  },
  {
    id: 'H003',
    pillar: 'Body & Energy',
    tier: 3,
    tierLabel: 'Hard',
    habitElo: 1400,
    name: 'Pushup & Squat Circuit',
    actionSpec: 'Complete 3 strict sets to 2 reps shy of failure for pushups, bodyweight squats, and planks.',
    timeNeeded: '25 min',
    coreBenefit: 'Builds functional strength and upper/lower body resilience with zero gear.',
    fixesProblem: 'Physical weakness and inconsistent training.',
    contextTag: 'Solo',
  },
  {
    id: 'H004',
    pillar: 'Body & Energy',
    tier: 4,
    tierLabel: 'Elite',
    habitElo: 1800,
    name: 'Full 45-Min Conditioning',
    actionSpec: 'Perform 45 minutes of structured calisthenics or interval running at sustained high effort.',
    timeNeeded: '45 min',
    coreBenefit: 'Pushes anaerobic capacity, work ethic, and recovery discipline.',
    fixesProblem: 'Hitting a fitness plateau or avoiding physical discomfort.',
    contextTag: 'Solo',
  },

  // Pillar 2: Focus & Mind
  {
    id: 'H005',
    pillar: 'Focus & Mind',
    tier: 1,
    tierLabel: 'Tiny',
    habitElo: 600,
    name: 'Ten Slow Breaths',
    actionSpec: 'Sit upright, close your eyes, and count 10 slow inhale-exhale cycles before checking feeds.',
    timeNeeded: '2 min',
    coreBenefit: 'Interrupts autopilot reactivity and lowers baseline tension.',
    fixesProblem: 'Waking up anxious or reaching immediately for a screen.',
    contextTag: 'Daily',
  },
  {
    id: 'H006',
    pillar: 'Focus & Mind',
    tier: 2,
    tierLabel: 'Standard',
    habitElo: 1000,
    name: 'Phone-Free First Hour',
    actionSpec: 'Keep your phone out of reach in another room for the first 30 minutes of your deep task.',
    timeNeeded: '30 min',
    coreBenefit: 'Protects peak morning attention from fragmented scrolling.',
    fixesProblem: 'Doomscrolling and fractured attention span.',
    contextTag: 'Work',
  },
  {
    id: 'H007',
    pillar: 'Focus & Mind',
    tier: 3,
    tierLabel: 'Hard',
    habitElo: 1400,
    name: 'Single-Task Deep Block',
    actionSpec: 'Execute 60 uninterrupted minutes on one high-leverage task with notifications completely off.',
    timeNeeded: '60 min',
    coreBenefit: 'Rebuilds sustained cognitive stamina and output quality.',
    fixesProblem: 'Procrastination, tab switching, and shallow work.',
    contextTag: 'Study',
  },
  {
    id: 'H008',
    pillar: 'Focus & Mind',
    tier: 4,
    tierLabel: 'Elite',
    habitElo: 1800,
    name: 'Two-Hour Monastic Sprint',
    actionSpec: 'Complete two consecutive 50-minute deep work blocks separated by a screen-free 10-minute break.',
    timeNeeded: '110 min',
    coreBenefit: 'Delivers rare high-output work and extreme impulse control.',
    fixesProblem: 'Chronic unfinished projects and low execution volume.',
    contextTag: 'Work',
  },

  // Pillar 3: Discipline & Order
  {
    id: 'H009',
    pillar: 'Discipline & Order',
    tier: 1,
    tierLabel: 'Tiny',
    habitElo: 600,
    name: 'Make Bed Immediately',
    actionSpec: 'Straighten sheets and pillows completely within 5 minutes of standing up.',
    timeNeeded: '2 min',
    coreBenefit: 'Creates one completed visual standard to start the day.',
    fixesProblem: 'Chaotic mornings and low personal standards.',
    contextTag: 'Daily',
  },
  {
    id: 'H010',
    pillar: 'Discipline & Order',
    tier: 2,
    tierLabel: 'Standard',
    habitElo: 1000,
    name: 'Nightly Desk Reset',
    actionSpec: 'Clear all dishes, trash, and loose papers from your workspace before sleeping.',
    timeNeeded: '10 min',
    coreBenefit: 'Removes starting friction for the following morning.',
    fixesProblem: 'Cluttered environment and morning procrastination.',
    contextTag: 'Daily',
  },
  {
    id: 'H011',
    pillar: 'Discipline & Order',
    tier: 3,
    tierLabel: 'Hard',
    habitElo: 1400,
    name: 'Hard Digital Curfew',
    actionSpec: 'Plug in phone outside arm’s reach and shut down entertainment screens 45 minutes before bed.',
    timeNeeded: '45 min',
    coreBenefit: 'Protects sleep onset and stops late-night self-sabotage.',
    fixesProblem: 'Revenge bedtime procrastination and late mornings.',
    contextTag: 'Daily',
  },
  {
    id: 'H012',
    pillar: 'Discipline & Order',
    tier: 4,
    tierLabel: 'Elite',
    habitElo: 1800,
    name: 'Zero-Drift Written Plan',
    actionSpec: 'Time-block tomorrow’s 3 non-negotiable tasks on paper and audit every hour missed today.',
    timeNeeded: '20 min',
    coreBenefit: 'Eliminates guesswork and forces honest self-accountability.',
    fixesProblem: 'Wasted days, vague goals, and drifting priorities.',
    contextTag: 'Work',
  },

  // Pillar 4: Social & Voice
  {
    id: 'H013',
    pillar: 'Social & Voice',
    tier: 1,
    tierLabel: 'Tiny',
    habitElo: 600,
    name: 'Posture & Eye Contact',
    actionSpec: 'Stand tall with shoulders back and hold steady eye contact during one everyday interaction.',
    timeNeeded: '2 min',
    coreBenefit: 'Builds quiet physical presence and composure around others.',
    fixesProblem: 'Shrinking posture and avoiding gaze in public.',
    contextTag: 'Public',
  },
  {
    id: 'H014',
    pillar: 'Social & Voice',
    tier: 2,
    tierLabel: 'Standard',
    habitElo: 1000,
    name: 'Read Aloud For Cadence',
    actionSpec: 'Read one page of sharp nonfiction aloud slowly, projecting from the diaphragm with zero rushing.',
    timeNeeded: '5 min',
    coreBenefit: 'Improves articulation, pace, and vocal confidence solo.',
    fixesProblem: 'Mumbling, rushing speech, or weak projection.',
    contextTag: 'Solo',
  },
  {
    id: 'H015',
    pillar: 'Social & Voice',
    tier: 3,
    tierLabel: 'Hard',
    habitElo: 1400,
    name: 'Unscripted Two-Minute Talk',
    actionSpec: 'Record a 2-minute unedited voice memo explaining one concept clearly without filler words.',
    timeNeeded: '10 min',
    coreBenefit: 'Sharpens structured thinking and eliminates verbal hesitation.',
    fixesProblem: 'Rambling, filler words, and freezing when speaking.',
    contextTag: 'Solo',
  },
  {
    id: 'H016',
    pillar: 'Social & Voice',
    tier: 4,
    tierLabel: 'Elite',
    habitElo: 1800,
    name: 'Initiate Direct Conversation',
    actionSpec: 'Start one unprompted, meaningful conversation with a peer, mentor, or stranger with zero script.',
    timeNeeded: '15 min',
    coreBenefit: 'Compounds real-world boldness and social fluency under pressure.',
    fixesProblem: 'Social hesitation and overthinking before speaking.',
    contextTag: 'Public',
  },

  // Pillar 5: Skill & Growth
  {
    id: 'H017',
    pillar: 'Skill & Growth',
    tier: 1,
    tierLabel: 'Tiny',
    habitElo: 600,
    name: 'Read Five Pages Daily',
    actionSpec: 'Read 5 physical or digital pages of a non-fiction or craft book without switching apps.',
    timeNeeded: '10 min',
    coreBenefit: 'Keeps daily intellectual intake alive even on busy days.',
    fixesProblem: 'Zero reading habit and stagnant mental models.',
    contextTag: 'Study',
  },
  {
    id: 'H018',
    pillar: 'Skill & Growth',
    tier: 2,
    tierLabel: 'Standard',
    habitElo: 1000,
    name: 'Active Recall Notes',
    actionSpec: 'Write 5 bullet points from memory explaining what you learned today before checking sources.',
    timeNeeded: '15 min',
    coreBenefit: 'Converts passive consumption into durable, usable skill.',
    fixesProblem: 'Forgetting what you read or watch immediately.',
    contextTag: 'Study',
  },
  {
    id: 'H019',
    pillar: 'Skill & Growth',
    tier: 3,
    tierLabel: 'Hard',
    habitElo: 1400,
    name: 'Deliberate Skill Drill',
    actionSpec: 'Practice the hardest weak link of your core craft for 40 minutes with immediate error review.',
    timeNeeded: '40 min',
    coreBenefit: 'Drives measurable competence faster than comfortable repetition.',
    fixesProblem: 'Practicing only what feels easy and stalling growth.',
    contextTag: 'Study',
  },
  {
    id: 'H020',
    pillar: 'Skill & Growth',
    tier: 4,
    tierLabel: 'Elite',
    habitElo: 1800,
    name: 'Ship Public Proof Work',
    actionSpec: 'Create and finish one tangible artifact (code, essay, sketch, prototype) before the day ends.',
    timeNeeded: '90 min',
    coreBenefit: 'Builds a visible body of work and overcomes perfectionism.',
    fixesProblem: 'Endless planning without ever shipping output.',
    contextTag: 'Work',
  },
];

export interface CatalogValidationResult {
  valid: boolean;
  habits?: Habit[];
  error?: string;
}

/**
 * Validates and normalizes an imported Habit JSON array (e.g., user's 200-habit catalog).
 * Strictly enforces tier -> habitElo (600/1000/1400/1800) and required fields.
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
    });
  }

  return { valid: true, habits };
}
