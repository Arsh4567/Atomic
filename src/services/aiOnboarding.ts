import type { Habit, HabitPillar, OnboardingAnswers, OnboardingResult } from '../types';

const AI_TIMEOUT_MS = 4500;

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
      .filter(
        (h) =>
          !result.includes(h.id) &&
          h.pillar === current?.pillar &&
          isDoable(h)
      )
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
 * Avoids assigning 3+ habits from the same pillar (e.g. 3 Body habits out of 4).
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
    // Find the pillar with the highest count in result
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

/**
 * Deterministic offline fallback planner.
 * Used when the AI request times out (>4.5s), fails, or is offline.
 * - Max pushups adjusts ONLY physical ('Body & Energy') habit tier selection.
 * - Focus summary stays casual, direct, and under 10 words.
 * - Guarantees at least 2 anytime (or evening after 12:00 PM) habits.
 * - Gracefully handles empty skipped fields ("").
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

  // Rhythm & positive consistency signals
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

  // Friction / obstacle signals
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

  // Non-physical target tier from mental/daily rhythm score
  const preferredTier = startingElo >= 1060 ? 3 : startingElo >= 820 ? 2 : 1;

  // Physical tier ONLY from maxPushups (never alters the mental/focus starting score)
  const physicalTier =
    pushups >= 31 ? 4 : pushups >= 16 ? 3 : pushups >= 6 ? 2 : 1;

  // Rank pillars based on focus areas + obstacles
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

  // Pick 4 habits across top 4 pillars; Body & Energy uses physicalTier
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

  // Fill up to 4 if custom catalog lacked pillars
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
 * Calls server-side /api/onboarding with a strict 4.5s timeout.
 * Falls back cleanly to runLocalFallbackOnboarding on timeout, offline, or bad response.
 */
export async function calibrateWithAiOnboarding(
  answers: OnboardingAnswers,
  catalog: Habit[],
  localHour: number = new Date().getHours()
): Promise<OnboardingResult> {
  const safeAnswers: OnboardingAnswers = {
    selfDescription: (answers.selfDescription || '').trim(),
    maxPushups: Math.max(0, Math.round(Number(answers.maxPushups) || 0)),
    hobbiesOrSkills: (answers.hobbiesOrSkills || '').trim(),
    strengths: (answers.strengths || '').trim(),
    weaknesses: (answers.weaknesses || '').trim(),
  };

  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  try {
    const response = await fetch('/api/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        answers: safeAnswers,
        localHour,
        catalog: catalog.map((h) => ({
          id: h.id,
          pillar: h.pillar,
          tier: h.tier,
          habitElo: h.habitElo,
          name: h.name,
          fixesProblem: h.fixesProblem,
          timeNeeded: h.timeNeeded,
          timeWindow: h.timeWindow,
        })),
      }),
    });

    if (!response.ok) {
      return runLocalFallbackOnboarding(safeAnswers, catalog, undefined, localHour);
    }

    const data = (await response.json()) as {
      startingElo?: number;
      primaryBottleneck?: string;
      selectedHabitIds?: string[];
    };

    const validIds = new Set(catalog.map((h) => h.id));
    const filteredIds = Array.from(
      new Set((data.selectedHabitIds ?? []).filter((id) => validIds.has(id)))
    ).slice(0, 5);

    if (filteredIds.length < 3) {
      return runLocalFallbackOnboarding(safeAnswers, catalog, undefined, localHour);
    }

    const startingElo = Math.min(
      1300,
      Math.max(500, Math.round(Number(data.startingElo) || 780))
    );
    const preferredTier = startingElo >= 1060 ? 3 : startingElo >= 820 ? 2 : 1;
    const pushups = safeAnswers.maxPushups;
    const physicalTier =
      pushups >= 31 ? 4 : pushups >= 16 ? 3 : pushups >= 6 ? 2 : 1;

    const balancedIds = ensurePillarDiversity(
      ensureDoableTimeWindows(filteredIds, catalog, localHour, preferredTier, physicalTier),
      catalog,
      preferredTier,
      physicalTier,
      localHour
    );

    const rawFocus = (data.primaryBottleneck || '').trim().replace(/\s+/g, ' ');
    const hasRoboticWords = /inconsistent execution|baseline|fragmented|optimization/i.test(rawFocus);
    const cleanFocus =
      rawFocus && rawFocus.split(' ').length < 9 && !hasRoboticWords
        ? rawFocus
        : 'Build steady mornings and protect your focus.';

    return {
      startingElo,
      primaryBottleneck: cleanFocus,
      selectedHabitIds: balancedIds,
      source: 'gemini',
    };
  } catch {
    return runLocalFallbackOnboarding(safeAnswers, catalog, undefined, localHour);
  } finally {
    globalThis.clearTimeout(timeoutId);
  }
}
