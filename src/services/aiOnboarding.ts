import type {
  ChronotypeId,
  ChronotypeProfile,
  Habit,
  HabitPillar,
  OnboardingAnswers,
  OnboardingResult,
  ReclaimedLifeEstimate,
} from '../types';
import { getAccessToken } from '../lib/supabase';

const AI_TIMEOUT_MS = 8000;

export const DIGITAL_CULPRITS = [
  'Instagram Reels',
  'YouTube Shorts',
  'TikTok',
  'X / Reddit',
  'Mobile Games',
  'News Feeds',
] as const;

export const COMMITMENT_STATEMENTS = [
  'I commit to parking my phone outside reach during 1 daily focus block.',
  'I commit to logging slips honestly rather than hiding them.',
  'I commit to aiming for 4 of 6 daily habits instead of all-or-nothing perfection.',
  'I commit to closing the app once today’s goal is met.',
] as const;

export interface ChronotypeQuestion {
  id: string;
  question: string;
  options: { label: string; score: number }[];
}

/** 3-question diagnostic (Dr. Sahar Yousef / Raj Shamani FO559) */
export const CHRONOTYPE_QUESTIONS: ChronotypeQuestion[] = [
  {
    id: 'peak',
    question: 'When does your mind feel sharpest for hard problem-solving?',
    options: [
      { label: 'Early morning, soon after waking', score: -1 },
      { label: 'Late morning and early evening (two waves)', score: 0 },
      { label: 'Late afternoon or night', score: 1 },
    ],
  },
  {
    id: 'natural_wake',
    question: 'With no alarms on a free weekend, when do you naturally wake?',
    options: [
      { label: 'Before 7:00 AM', score: -1 },
      { label: 'Between 7:00 AM and 8:30 AM', score: 0 },
      { label: 'After 8:30 AM', score: 1 },
    ],
  },
  {
    id: 'dip',
    question: 'When do you usually feel most drained and tempted to scroll?',
    options: [
      { label: 'Early evening after work or class', score: -1 },
      { label: 'Mid-afternoon dip (1 PM to 3 PM)', score: 0 },
      { label: 'First hour after waking up', score: 1 },
    ],
  },
];

export interface BeliefPreset {
  belief: string;
  hypothesis: string;
}

export const LIMITING_BELIEF_PRESETS: BeliefPreset[] = [
  {
    belief: 'I have zero willpower.',
    hypothesis:
      'I currently have an automatic stress-scroll habit; for 21 days I am practicing a 60-second pause and 1 daily focus sprint.',
  },
  {
    belief: 'I am always distracted.',
    hypothesis:
      'My environment keeps pulling my attention; for 21 days I am practicing phone-out-of-reach deep blocks during my peak window.',
  },
  {
    belief: 'I am lazy in the mornings.',
    hypothesis:
      'My wake routine has too much friction; for 21 days I am practicing daylight, water, and a single tiny start within 10 minutes.',
  },
  {
    belief: 'I am awkward offline.',
    hypothesis:
      'I have practiced avoiding small social moments; for 21 days I am practicing 1 calm face-to-face greeting or pause each day.',
  },
  {
    belief: 'I ruin everything after one bad day.',
    hypothesis:
      'I have treated misses as verdicts; for 21 days I am practicing the 4-of-6 rule and logging honest resets without shame.',
  },
  {
    belief: 'I can only work at midnight.',
    hypothesis:
      'Nighttime feels quiet because distractions stop; for 21 days I am creating one quiet distraction-free window earlier in the day.',
  },
];

function formatMinutesAsClock(totalMins: number): string {
  const norm = ((Math.round(totalMins) % 1440) + 1440) % 1440;
  const h24 = Math.floor(norm / 60);
  const m = norm % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

function parseClockMinutes(hhmm: string, fallback: number): number {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(hhmm || '').trim());
  if (!m) return fallback;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** Calculate annual time and tangible outputs reclaimed by cutting daily scrolling. */
export function calculateReclaimedLife(dailyHoursCut: number): ReclaimedLifeEstimate {
  const safeCut = Math.max(0, Math.min(12, Number.isFinite(dailyHoursCut) ? dailyHoursCut : 0));
  const yearlyHours = Math.round(safeCut * 365);
  return {
    dailyHoursCut: Math.round(safeCut * 10) / 10,
    yearlyHours,
    booksRead: Math.floor(yearlyHours / 20), // ~20h per book at calm pace
    deepWorkSessions: Math.floor(yearlyHours / 3), // ~3h per deep-work block
    daysReclaimed: Math.round((yearlyHours / 16) * 10) / 10, // 16 waking hours/day
  };
}

/** Classify user chronotype from 3 diagnostic question scores (-1, 0, +1). */
export function classifyChronotype(scores: number[]): ChronotypeId {
  const sum = scores.reduce((acc, s) => acc + (Number.isFinite(s) ? s : 0), 0);
  if (sum <= -1) return 'am_shifted';
  if (sum >= 1) return 'pm_shifted';
  return 'biphasic';
}

/**
 * Compute dynamic Phase 1 / Phase 2 / Phase 3 biological windows from the user's real clock.
 * Explicitly avoids rigid "5 AM Club" schedules.
 */
export function computeCircadianWindows(
  id: ChronotypeId,
  wakeTime: string,
  bedTime: string
): ChronotypeProfile {
  const safeWake = /^([01]\d|2[0-3]):[0-5]\d$/.test(wakeTime) ? wakeTime : '07:30';
  const safeBed = /^([01]\d|2[0-3]):[0-5]\d$/.test(bedTime) ? bedTime : '23:00';
  const wakeMin = parseClockMinutes(safeWake, 450);
  const bedMin = parseClockMinutes(safeBed, 1380);
  const awakeSpan = ((bedMin - wakeMin + 1440) % 1440) || 930;

  const p1EndOffset = id === 'pm_shifted' ? Math.min(awakeSpan * 0.45, 420) : Math.min(awakeSpan * 0.5, 480);
  const p2EndOffset = Math.max(p1EndOffset + 120, awakeSpan - 180);

  const phase1Window = `${formatMinutesAsClock(wakeMin)} – ${formatMinutesAsClock(wakeMin + p1EndOffset)}`;
  const phase2Window = `${formatMinutesAsClock(wakeMin + p1EndOffset)} – ${formatMinutesAsClock(wakeMin + p2EndOffset)}`;
  const phase3Window = `${formatMinutesAsClock(wakeMin + p2EndOffset)} – ${formatMinutesAsClock(bedMin)}`;

  if (id === 'am_shifted') {
    return {
      id,
      label: 'AM-Shifted (Lark)',
      shortLabel: 'AM-Shifted',
      wakeTime: safeWake,
      bedTime: safeBed,
      phase1Window,
      phase2Window,
      phase3Window,
      peakFocusLabel: `${formatMinutesAsClock(wakeMin + 60)} – ${formatMinutesAsClock(wakeMin + 270)}`,
      description: 'Your sharpest focus arrives early. Protect your first few awake hours for hard creative work.',
    };
  }
  if (id === 'pm_shifted') {
    return {
      id,
      label: 'PM-Shifted (Night Owl)',
      shortLabel: 'PM-Shifted',
      wakeTime: safeWake,
      bedTime: safeBed,
      phase1Window,
      phase2Window,
      phase3Window,
      peakFocusLabel: `${formatMinutesAsClock(wakeMin + 210)} – ${formatMinutesAsClock(wakeMin + 450)}`,
      description: 'No 5 AM dogma needed. Ease into the day calmly and schedule deep work later when your brain lights up.',
    };
  }
  return {
    id,
    label: 'Biphasic (Two-Peak)',
    shortLabel: 'Biphasic',
    wakeTime: safeWake,
    bedTime: safeBed,
    phase1Window,
    phase2Window,
    phase3Window,
    peakFocusLabel: `${formatMinutesAsClock(wakeMin + 90)} – ${formatMinutesAsClock(wakeMin + 270)} & early eve`,
    description: 'You get two clear waves of energy with a natural mid-day dip built for calm recovery.',
  };
}

/** Vinh Giang "Behaviors, Not Personality" reframer for custom or preset beliefs. */
export function buildIdentityReframe(rawBelief: string): string {
  const trimmed = rawBelief.trim();
  if (!trimmed) {
    return LIMITING_BELIEF_PRESETS[0].hypothesis;
  }
  const exact = LIMITING_BELIEF_PRESETS.find(
    (p) => p.belief.toLowerCase() === trimmed.toLowerCase()
  );
  if (exact) return exact.hypothesis;

  const lower = trimmed.toLowerCase();
  if (/scroll|phone|reel|tiktok|short|youtube/.test(lower)) {
    return 'I currently have an automatic scrolling loop when bored or stressed; for 21 days I am practicing a 60-second pause and placing my phone out of reach.';
  }
  if (/awkward|shy|social|talk|speak|voice/.test(lower)) {
    return 'I currently avoid brief social friction; for 21 days I am practicing one clear, calm offline interaction every day.';
  }
  if (/lazy|morning|wake|sleep|tired/.test(lower)) {
    return 'My current morning lacks light and clear cues; for 21 days I am practicing one simple wake anchor and a calmer wind-down.';
  }
  if (/focus|distract|procrastinat|overthink/.test(lower)) {
    return 'I currently jump away when a task feels vague; for 21 days I am practicing starting with a 5-minute single-tab focus sprint.';
  }
  return `I noticed the label "${trimmed.replace(/[.!?]+$/, '')}" describes a current pattern, not who I am. For 21 days I am practicing one small daily rep to test a calmer alternative.`;
}

/**
 * Ensures at least 2 selected priority habits can be done right away:
 * - Before noon: prefers at least 2 "anytime" habits.
 * - At/after noon (12:00+): ensures at least 2 "anytime" or "evening" habits.
 */
function ensureDoableTimeWindows(
  selectedIds: string[],
  catalog: Habit[],
  localHour: number,
  preferredTier: number,
  physicalTier: number
): string[] {
  const catalogById = new Map(catalog.map((h) => [h.id, h]));
  const isAfterNoon = localHour >= 12;
  const isDoable = (habit: Habit | undefined): boolean => {
    if (!habit) return false;
    return isAfterNoon
      ? habit.timeWindow === 'anytime' || habit.timeWindow === 'evening'
      : habit.timeWindow === 'anytime';
  };

  const result = [...selectedIds];
  let doableCount = result.filter((id) => isDoable(catalogById.get(id))).length;
  if (doableCount >= 2) return result;

  for (let i = result.length - 1; i >= 0 && doableCount < 2; i--) {
    const current = catalogById.get(result[i]);
    if (isDoable(current)) continue;

    const targetTier = current?.pillar === 'Body & Energy' ? physicalTier : preferredTier;
    const samePillarPool = catalog
      .filter((h) => !result.includes(h.id) && h.pillar === current?.pillar && isDoable(h))
      .sort((a, b) => Math.abs(a.tier - targetTier) - Math.abs(b.tier - targetTier));

    const replacement =
      samePillarPool[0] ??
      catalog
        .filter((h) => !result.includes(h.id) && isDoable(h))
        .sort((a, b) => Math.abs(a.tier - targetTier) - Math.abs(b.tier - targetTier))[0];

    if (replacement) {
      result[i] = replacement.id;
      doableCount++;
    }
  }

  return result;
}

/**
 * Ensures assigned starter habits span at least 3 distinct pillars when the catalog allows.
 */
function ensurePillarDiversity(
  selectedIds: string[],
  catalog: Habit[],
  preferredTier: number,
  physicalTier: number,
  localHour: number
): string[] {
  const catalogById = new Map(catalog.map((h) => [h.id, h]));
  const availablePillars = new Set(catalog.map((h) => h.pillar));
  const minDistinct = Math.min(3, availablePillars.size, selectedIds.length);
  const result = [...selectedIds];

  const getDistinct = () =>
    new Set(result.map((id) => catalogById.get(id)?.pillar).filter(Boolean)).size;

  if (getDistinct() >= minDistinct) return result;

  const isAfterNoon = localHour >= 12;
  const isDoable = (habit: Habit) =>
    isAfterNoon
      ? habit.timeWindow === 'anytime' || habit.timeWindow === 'evening'
      : habit.timeWindow === 'anytime';

  for (let pass = 0; pass < result.length && getDistinct() < minDistinct; pass++) {
    const counts = new Map<HabitPillar, number>();
    for (const id of result) {
      const p = catalogById.get(id)?.pillar;
      if (p) counts.set(p, (counts.get(p) ?? 0) + 1);
    }

    let dupIdx = -1;
    let maxCount = 1;
    for (let i = result.length - 1; i >= 0; i--) {
      const p = catalogById.get(result[i])?.pillar;
      const c = p ? counts.get(p) ?? 0 : 0;
      if (c > maxCount) {
        maxCount = c;
        dupIdx = i;
      }
    }
    if (dupIdx === -1) break;

    const usedPillars = new Set(
      result.map((id) => catalogById.get(id)?.pillar).filter(Boolean)
    );
    const oldHabit = catalogById.get(result[dupIdx]);
    const preserveDoable = oldHabit ? isDoable(oldHabit) : false;

    const candidates = catalog
      .filter((h) => !result.includes(h.id) && !usedPillars.has(h.pillar))
      .sort((a, b) => {
        if (preserveDoable) {
          const doableDiff = (isDoable(a) ? 0 : 1) - (isDoable(b) ? 0 : 1);
          if (doableDiff !== 0) return doableDiff;
        }
        const aTarget = a.pillar === 'Body & Energy' ? physicalTier : preferredTier;
        const bTarget = b.pillar === 'Body & Energy' ? physicalTier : preferredTier;
        return Math.abs(a.tier - aTarget) - Math.abs(b.tier - bTarget);
      });

    if (candidates[0]) {
      result[dupIdx] = candidates[0].id;
    } else {
      break;
    }
  }

  return result;
}

/** What each answer says about the habits that would help. Matched against the habit's own text. */
const CULPRIT_SIGNALS: Record<string, RegExp> = {
  'Instagram Reels': /reel|scroll|phone|feed/i,
  'YouTube Shorts': /youtube|video|scroll|phone/i,
  TikTok: /reel|scroll|phone|feed/i,
  'X / Reddit': /scroll|tabs|autopilot|phone/i,
  'Mobile Games': /entertainment|play|phone|impulsive/i,
  'News Feeds': /scroll|morning.*distract|tabs|overwhelm/i,
};

const IDENTITY_SIGNALS: Array<[RegExp, RegExp]> = [
  [/social|awkward|offline|talk|voice|friend|shy/i, /social|voice|talk|friend|eye|greet|speak/i],
  [/morning|lazy|wake|sleep|tired/i, /morning|snooze|bed|sunlight|sleep/i],
  [/focus|distract|procrastinat|deep|overthink/i, /focus|study|task|procrastinat|overthink/i],
  [/scroll|phone|reel|stress/i, /scroll|phone|reel|stress/i],
  [/miss|bad day|shame|perfection/i, /promise|mistake|self-critic/i],
];

type DayPart = Habit['timeWindow'];

/**
 * Six habits picked from the answers: the ones that best match the user's culprits and goal,
 * spread over the day (2 morning, 2 anytime, 2 evening) and over at least three pillars.
 */
export function buildBlueprint6Pack(
  catalog: Habit[],
  options?: {
    preferredIds?: string[];
    culprits?: string[];
    identityHypothesis?: string;
  }
): string[] {
  const signals = [
    ...(options?.culprits ?? []).map((c) => CULPRIT_SIGNALS[c]).filter((r): r is RegExp => Boolean(r)),
    ...IDENTITY_SIGNALS.filter(([asked]) => asked.test(options?.identityHypothesis ?? '')).map(
      ([, wanted]) => wanted
    ),
  ];
  const preferred = options?.preferredIds ?? [];
  const score = (h: Habit): number => {
    const text = `${h.name} ${h.fixesProblem} ${h.actionSpec} ${h.pillar}`;
    const rank = preferred.indexOf(h.id);
    return (
      (rank >= 0 ? 100 - rank : 0) +
      signals.filter((re) => re.test(text)).length * 3 +
      // Easier habits first: the plan has to survive the first week
      (3 - h.tier) * 0.5
    );
  };
  const ranked = [...catalog].sort((a, b) => score(b) - score(a)); // stable: ties keep catalog order

  const picked: Habit[] = [];
  const maxPerPillar = 2;
  const take = (part: DayPart | null, count: number, limitPillars: boolean) => {
    for (const h of ranked) {
      if (count <= 0 || picked.length >= 6) return;
      if (picked.includes(h) || (part && h.timeWindow !== part)) continue;
      if (limitPillars && picked.filter((p) => p.pillar === h.pillar).length >= maxPerPillar) continue;
      picked.push(h);
      count -= 1;
    }
  };
  for (const part of ['morning', 'anytime', 'evening'] as const) take(part, 2, true);
  take(null, 6 - picked.length, true);
  take(null, 6 - picked.length, false);

  const order: Record<DayPart, number> = { morning: 0, anytime: 1, evening: 2 };
  return picked.sort((a, b) => order[a.timeWindow] - order[b.timeWindow]).map((h) => h.id);
}

/** The first `count` ids, topped up with sensible extras when the planner returned fewer. */
export function fillPlan(ids: string[], catalog: Habit[], count: number): string[] {
  const out = ids.slice(0, count);
  for (const id of buildBlueprint6Pack(catalog, { preferredIds: ids })) {
    if (out.length >= count) break;
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

export interface AiPayloadValidationResult {
  valid: boolean;
  startingElo?: number;
  primaryBottleneck?: string;
  selectedHabitIds?: string[];
  error?: string;
}

/**
 * Strict runtime JSON schema validator for /api/onboarding AI responses.
 * Rejects malformed payloads, hallucinated habit IDs, or unsafe/robotic text.
 */
export function validateAiOnboardingPayload(
  raw: unknown,
  catalog: Habit[],
  expectedCount: number = 4
): AiPayloadValidationResult {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'AI payload is not an object.' };
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.selectedHabitIds)) {
    return { valid: false, error: 'Missing selectedHabitIds array.' };
  }

  const validIds = new Set(catalog.map((h) => h.id));
  const filteredIds = Array.from(
    new Set(
      obj.selectedHabitIds.filter((id): id is string => typeof id === 'string' && validIds.has(id))
    )
  ).slice(0, Math.max(expectedCount, 6));

  const minRequired = Math.min(3, catalog.length);
  if (filteredIds.length < minRequired) {
    return { valid: false, error: `Fewer than ${minRequired} valid catalog IDs returned.` };
  }

  const rawElo = Number(obj.startingElo);
  if (!Number.isFinite(rawElo)) {
    return { valid: false, error: 'Invalid numeric startingElo.' };
  }
  const startingElo = Math.min(1300, Math.max(500, Math.round(rawElo)));

  const rawFocus =
    typeof obj.primaryBottleneck === 'string'
      ? obj.primaryBottleneck.trim().replace(/\s+/g, ' ')
      : '';
  const hasBadTone =
    /inconsistent execution|baseline|fragmented|optimization|cure|diagnos|clinical|disorder|miracle|guaranteed|crushing it|unstoppable/i.test(
      rawFocus
    );
  const primaryBottleneck =
    rawFocus && rawFocus.split(' ').length < 10 && !hasBadTone
      ? rawFocus
      : 'Build steady mornings and protect your focus.';

  return {
    valid: true,
    startingElo,
    primaryBottleneck,
    selectedHabitIds: filteredIds,
  };
}

/**
 * Deterministic offline fallback planner (backward-compatible 4-habit default).
 */
export function runLocalFallbackOnboarding(
  answers: OnboardingAnswers,
  catalog: Habit[],
  fallbackReason?: string,
  localHour: number = new Date().getHours()
): OnboardingResult {
  const selfDesc = (answers.selfDescription || '').trim();
  const focusText = (answers.hobbiesOrSkills || '').trim();
  const strengthsText = (answers.strengths || '').trim();
  const obstaclesText = (answers.weaknesses || '').trim();
  const pushups = Math.max(0, Number(answers.maxPushups) || 0);

  // Mental/daily-rhythm score (deliberately NOT driven by max pushups)
  const nonPhysicalText = [selfDesc, focusText, strengthsText, obstaclesText]
    .join(' ')
    .toLowerCase();

  let score = 760;

  const selfLower = selfDesc.toLowerCase();
  if (/already consistent|pushing higher|steady/.test(selfLower)) score += 190;
  else if (/packed school|packed work/.test(selfLower)) score += 60;
  else if (/up and down|no steady/.test(selfLower)) score -= 30;
  else if (/late nights|tired mornings/.test(selfLower)) score -= 50;
  else if (/free time|low drive/.test(selfLower)) score -= 70;

  const positiveSignals = [
    'consistent', 'daily', 'routine', 'discipline', 'focused', 'deep work',
    'coding', 'build', 'read', 'study', 'planner', 'hard worker', 'detail',
    'calm under pressure', 'fast learner', 'good once i start', 'early',
  ];
  for (const word of positiveSignals) {
    if (nonPhysicalText.includes(word)) score += 20;
  }

  const frictionSignals = [
    'procrastinat', 'scroll', 'phone', 'distract', 'late sleep', 'tired',
    'overthink', 'mood', 'weak focus', 'skipping workout', 'low energy',
    'low drive', 'inconsistent', 'stuck', 'chaos', 'messy', 'late',
  ];
  const obstaclesLower = obstaclesText.toLowerCase();
  for (const word of frictionSignals) {
    if (obstaclesLower.includes(word)) score -= 24;
    else if (selfLower.includes(word)) score -= 12;
  }

  if (focusText.length > 0) score += 25;
  if (strengthsText.length > 0) score += 25;

  const startingElo = Math.min(1300, Math.max(500, Math.round(score / 10) * 10));
  const preferredTier = startingElo >= 1060 ? 3 : startingElo >= 820 ? 2 : 1;
  const physicalTier =
    pushups >= 31 ? 4 : pushups >= 16 ? 3 : pushups >= 6 ? 2 : 1;

  const pillarWeights: Record<HabitPillar, number> = {
    'Body & Energy': 1,
    'Focus & Mind': 1,
    'Discipline & Order': 1,
    'Social & Voice': 1,
    'Skill & Growth': 1,
  };

  const signalLower = `${obstaclesText} ${selfDesc} ${focusText}`.toLowerCase();
  if (/tired|sleep|energy|fit|body|pushup|workout|mood|health/.test(signalLower)) {
    pillarWeights['Body & Energy'] += 4;
  }
  if (/focus|scroll|phone|distract|procrastinat|overthink|deep work|brain/.test(signalLower)) {
    pillarWeights['Focus & Mind'] += 4;
  }
  if (/late|morning|routine|schedule|packed|free time|drive|steady|bed|habit/.test(signalLower)) {
    pillarWeights['Discipline & Order'] += 4;
  }
  if (/speak|talk|voice|shy|confiden|social|public/.test(signalLower)) {
    pillarWeights['Social & Voice'] += 4;
  }
  if (/study|exam|read|learn|cod|build|strategy|think|skill|growth/.test(signalLower)) {
    pillarWeights['Skill & Growth'] += 4;
  }

  const orderedPillars = (Object.keys(pillarWeights) as HabitPillar[]).sort(
    (a, b) => pillarWeights[b] - pillarWeights[a]
  );

  const isAfterNoon = localHour >= 12;
  const selectedIds: string[] = [];
  for (let i = 0; i < orderedPillars.length && selectedIds.length < 4; i++) {
    const pillar = orderedPillars[i];
    const desiredTier =
      pillar === 'Body & Energy'
        ? physicalTier
        : i === 0
        ? Math.max(1, preferredTier - 1)
        : preferredTier;

    const pool = catalog.filter((h) => h.pillar === pillar && !selectedIds.includes(h.id));
    if (pool.length === 0) continue;

    pool.sort((a, b) => {
      const tierDiff = Math.abs(a.tier - desiredTier) - Math.abs(b.tier - desiredTier);
      if (tierDiff !== 0) return tierDiff;
      if (isAfterNoon) {
        const aDoable = a.timeWindow === 'anytime' || a.timeWindow === 'evening' ? 0 : 1;
        const bDoable = b.timeWindow === 'anytime' || b.timeWindow === 'evening' ? 0 : 1;
        return aDoable - bDoable;
      }
      return 0;
    });
    selectedIds.push(pool[0].id);
  }

  for (const h of catalog) {
    if (selectedIds.length >= 4) break;
    if (!selectedIds.includes(h.id)) {
      selectedIds.push(h.id);
    }
  }

  const balancedIds = ensurePillarDiversity(
    ensureDoableTimeWindows(selectedIds, catalog, localHour, preferredTier, physicalTier),
    catalog,
    preferredTier,
    physicalTier,
    localHour
  );

  const topPillar = orderedPillars[0];
  const casualFocusByPillar: Record<HabitPillar, string> = {
    'Body & Energy': 'Build steady energy for easier mornings.',
    'Focus & Mind': 'Protect your focus from early distractions.',
    'Discipline & Order': 'Build steady mornings and protect your focus.',
    'Social & Voice': 'Practice speaking up a little every day.',
    'Skill & Growth': 'Keep small daily learning wins going.',
  };

  let primaryBottleneck = casualFocusByPillar[topPillar];
  if (/phone|scroll/.test(obstaclesLower) && /late sleep|late/.test(obstaclesLower)) {
    primaryBottleneck = 'Keep phones away so mornings start sharper.';
  } else if (/late night|tired morning/.test(selfLower) && /focus|distract/.test(obstaclesLower)) {
    primaryBottleneck = 'Build steady mornings and protect your focus.';
  } else if (/procrastinat/.test(obstaclesLower) && /overthink/.test(obstaclesLower)) {
    primaryBottleneck = 'Start small before overthinking slows you down.';
  }

  return {
    startingElo,
    primaryBottleneck,
    selectedHabitIds: balancedIds,
    source: 'local-fallback',
    fallbackReason,
  };
}

/**
 * Calls server-side /api/onboarding with a strict 8s timeout and strict JSON schema validation.
 * Falls back cleanly to deterministic offline calibration so onboarding NEVER blocks or crashes.
 */
export async function calibrateWithAiOnboarding(
  answers: OnboardingAnswers,
  catalog: Habit[],
  localHour: number = new Date().getHours(),
  v2Context?: {
    targetCount?: 4 | 6;
    culprits?: string[];
    identityHypothesis?: string;
    chronotype?: ChronotypeProfile;
  }
): Promise<OnboardingResult> {
  const targetCount = v2Context?.targetCount ?? 4;
  const safeAnswers: OnboardingAnswers = {
    selfDescription: (answers.selfDescription || '').trim(),
    maxPushups: Math.max(0, Math.round(Number(answers.maxPushups) || 0)),
    hobbiesOrSkills: (answers.hobbiesOrSkills || '').trim(),
    strengths: (answers.strengths || '').trim(),
    weaknesses: (answers.weaknesses || '').trim(),
  };

  const buildFallback = (): OnboardingResult => {
    const base = runLocalFallbackOnboarding(safeAnswers, catalog, undefined, localHour);
    if (targetCount === 6) {
      return {
        ...base,
        selectedHabitIds: buildBlueprint6Pack(catalog, {
          preferredIds: base.selectedHabitIds,
          culprits: v2Context?.culprits,
          identityHypothesis: v2Context?.identityHypothesis,
        }),
      };
    }
    return base;
  };

  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  try {
    const token = await getAccessToken();
    const response = await fetch('/api/onboarding', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      signal: controller.signal,
      body: JSON.stringify({
        answers: safeAnswers,
        localHour,
        targetCount,
        chronotype: v2Context?.chronotype?.id,
        culprits: v2Context?.culprits,
        identityHypothesis: v2Context?.identityHypothesis,
        catalog: catalog.map((h) => ({
          id: h.id,
          pillar: h.pillar,
          tier: h.tier,
          habitElo: h.habitElo,
          name: h.name,
          fixesProblem: h.fixesProblem,
          timeNeeded: h.timeNeeded,
          timeWindow: h.timeWindow,
          circadianPhase: h.circadianPhase,
          isMicroSuckCandidate: h.isMicroSuckCandidate,
        })),
      }),
    });

    if (!response.ok) {
      return buildFallback();
    }

    const rawData: unknown = await response.json();
    const check = validateAiOnboardingPayload(rawData, catalog, targetCount);
    if (!check.valid || !check.selectedHabitIds || typeof check.startingElo !== 'number') {
      return buildFallback();
    }

    if (targetCount === 6) {
      const sixIds = buildBlueprint6Pack(catalog, {
        preferredIds: check.selectedHabitIds,
        culprits: v2Context?.culprits,
        identityHypothesis: v2Context?.identityHypothesis,
      });
      return {
        startingElo: check.startingElo,
        primaryBottleneck: check.primaryBottleneck ?? 'Build steady mornings and protect your focus.',
        selectedHabitIds: sixIds,
        source: 'gemini',
      };
    }

    const preferredTier = check.startingElo >= 1060 ? 3 : check.startingElo >= 820 ? 2 : 1;
    const pushups = safeAnswers.maxPushups;
    const physicalTier =
      pushups >= 31 ? 4 : pushups >= 16 ? 3 : pushups >= 6 ? 2 : 1;

    const balancedIds = ensurePillarDiversity(
      ensureDoableTimeWindows(check.selectedHabitIds.slice(0, 4), catalog, localHour, preferredTier, physicalTier),
      catalog,
      preferredTier,
      physicalTier,
      localHour
    );

    return {
      startingElo: check.startingElo,
      primaryBottleneck: check.primaryBottleneck ?? 'Build steady mornings and protect your focus.',
      selectedHabitIds: balancedIds,
      source: 'gemini',
    };
  } catch {
    return buildFallback();
  } finally {
    globalThis.clearTimeout(timeoutId);
  }
}
