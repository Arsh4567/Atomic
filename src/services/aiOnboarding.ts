import type { Habit, HabitPillar, OnboardingAnswers, OnboardingResult } from '../types';

/**
 * Deterministic offline fallback calibration parser.
 * Used when GEMINI_API_KEY is not configured or the server call fails.
 * Scores answers realistically between 500 and 1300 and assigns 4 catalog habits.
 */
export function runLocalFallbackOnboarding(
  answers: OnboardingAnswers,
  catalog: Habit[],
  fallbackReason?: string
): OnboardingResult {
  const pushups = Math.max(0, Number(answers.maxPushups) || 0);
  const combinedText = [
    answers.selfDescription,
    answers.hobbiesOrSkills,
    answers.strengths,
    answers.weaknesses,
  ]
    .join(' ')
    .toLowerCase();

  let score = 680;

  // Physical baseline contribution
  if (pushups >= 50) score += 220;
  else if (pushups >= 30) score += 160;
  else if (pushups >= 15) score += 100;
  else if (pushups >= 5) score += 50;

  // Positive execution signals
  const positiveSignals = [
    'consistent', 'daily', 'routine', 'discipline', 'focused', 'gym', 'run', 'build',
    'read', 'study', 'ship', 'early', 'structured', 'organized', 'athlete', 'train',
  ];
  for (const word of positiveSignals) {
    if (combinedText.includes(word)) score += 22;
  }

  // Friction / inconsistency signals
  const negativeSignals = [
    'procrastinat', 'scroll', 'lazy', 'inconsistent', 'late', 'distract', 'quit',
    'tired', 'overthink', 'stuck', 'phone', 'gaming', 'binge', 'chaos', 'messy',
  ];
  for (const word of negativeSignals) {
    if (answers.weaknesses.toLowerCase().includes(word)) score -= 24;
    else if (answers.selfDescription.toLowerCase().includes(word)) score -= 14;
  }

  // Slight credit for having concrete skills/hobbies
  if (answers.hobbiesOrSkills.trim().length > 10) score += 35;
  if (answers.strengths.trim().length > 10) score += 25;

  const startingElo = Math.min(1300, Math.max(500, Math.round(score / 10) * 10));

  // Choose target tier matching starting Elo
  const preferredTier = startingElo >= 1100 ? 3 : startingElo >= 820 ? 2 : 1;

  // Rank pillars based on weakness keywords
  const pillarWeights: Record<HabitPillar, number> = {
    'Body & Energy': 1,
    'Focus & Mind': 1,
    'Discipline & Order': 1,
    'Social & Voice': 1,
    'Skill & Growth': 1,
  };
  const weakLower = `${answers.weaknesses} ${answers.selfDescription}`.toLowerCase();
  if (/tired|sleep|energy|weak|fat|fit|body|pushup|workout|lazy|health/.test(weakLower)) {
    pillarWeights['Body & Energy'] += 4;
  }
  if (/focus|scroll|phone|distract|procrastinat|attention|brain|fog|adhd/.test(weakLower)) {
    pillarWeights['Focus & Mind'] += 4;
  }
  if (/late|morning|messy|chaos|disciplin|routine|bed|schedule|habit|consisten/.test(weakLower)) {
    pillarWeights['Discipline & Order'] += 4;
  }
  if (/social|talk|speak|voice|shy|awkward|public|eye|confiden|network/.test(weakLower)) {
    pillarWeights['Social & Voice'] += 4;
  }
  if (/skill|learn|read|study|code|career|ship|build|work|growth|stuck/.test(weakLower)) {
    pillarWeights['Skill & Growth'] += 4;
  }

  const orderedPillars = (Object.keys(pillarWeights) as HabitPillar[]).sort(
    (a, b) => pillarWeights[b] - pillarWeights[a]
  );

  // Pick 4 habits: top 4 pillars, mixing preferredTier and 1 anchor Tiny/lower-tier habit for reliability
  const selectedIds: string[] = [];
  for (let i = 0; i < orderedPillars.length && selectedIds.length < 4; i++) {
    const pillar = orderedPillars[i];
    const desiredTier = i === 0 ? Math.max(1, preferredTier - 1) : preferredTier;
    const pool = catalog.filter((h) => h.pillar === pillar && !selectedIds.includes(h.id));
    if (pool.length === 0) continue;
    pool.sort((a, b) => Math.abs(a.tier - desiredTier) - Math.abs(b.tier - desiredTier));
    selectedIds.push(pool[0].id);
  }

  // Fill up to 4 if custom catalog lacked some pillars
  for (const h of catalog) {
    if (selectedIds.length >= 4) break;
    if (!selectedIds.includes(h.id)) {
      selectedIds.push(h.id);
    }
  }

  const topPillar = orderedPillars[0];
  const bottleneckMap: Record<HabitPillar, string> = {
    'Body & Energy': 'Low physical energy baseline is dragging down daily follow-through.',
    'Focus & Mind': 'Fragmented attention and screen drift are cutting output before work starts.',
    'Discipline & Order': 'Lack of daily structure forces repeated willpower battles and missed days.',
    'Social & Voice': 'Hesitation and weak vocal repetition limit real-world presence.',
    'Skill & Growth': 'Passive consumption is outpacing deliberate daily output.',
  };

  return {
    startingElo,
    primaryBottleneck: bottleneckMap[topPillar],
    selectedHabitIds: selectedIds,
    source: 'local-fallback',
    fallbackReason,
  };
}

/**
 * Calls server-side /api/onboarding (Gemini gemini-helium with structured JSON schema).
 * Gracefully falls back to deterministic local calibration if API is unavailable or fails.
 */
export async function calibrateWithAiOnboarding(
  answers: OnboardingAnswers,
  catalog: Habit[]
): Promise<OnboardingResult> {
  try {
    const response = await fetch('/api/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        answers,
        catalog: catalog.map((h) => ({
          id: h.id,
          pillar: h.pillar,
          tier: h.tier,
          habitElo: h.habitElo,
          name: h.name,
          fixesProblem: h.fixesProblem,
          timeNeeded: h.timeNeeded,
        })),
      }),
    });

    if (!response.ok) {
      const errData = (await response.json().catch(() => ({}))) as { error?: string; message?: string };
      return runLocalFallbackOnboarding(
        answers,
        catalog,
        errData.error === 'NO_API_KEY'
          ? 'No server Gemini key configured — calibrated offline.'
          : errData.error || `Server returned ${response.status} — calibrated offline.`
      );
    }

    const data = (await response.json()) as {
      startingElo: number;
      primaryBottleneck: string;
      selectedHabitIds: string[];
    };

    const validIds = new Set(catalog.map((h) => h.id));
    const filteredIds = Array.from(new Set(data.selectedHabitIds.filter((id) => validIds.has(id)))).slice(0, 5);
    if (filteredIds.length < 3) {
      return runLocalFallbackOnboarding(
        answers,
        catalog,
        'AI response did not include enough valid catalog IDs — calibrated offline.'
      );
    }

    return {
      startingElo: Math.min(1300, Math.max(500, Math.round(data.startingElo))),
      primaryBottleneck: data.primaryBottleneck,
      selectedHabitIds: filteredIds,
      source: 'gemini',
    };
  } catch {
    return runLocalFallbackOnboarding(
      answers,
      catalog,
      'Network unavailable — calibrated offline.'
    );
  }
}
