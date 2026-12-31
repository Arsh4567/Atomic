import type { AiModelId } from '../types';

export interface AiModelMeta {
  id: AiModelId;
  label: string;
  tagline: string;
  description: string;
  usageNote: string;
  canExecuteActions: boolean;
  starterPrompts: Array<{ title: string; subtitle: string; prompt: string }>;
  thinkingSteps: string[];
}

export const AI_MODEL_ORDER: readonly AiModelId[] = ['flamingo', 'comeback'];

export const AI_MODELS_META: Record<AiModelId, AiModelMeta> = {
  flamingo: {
    id: 'flamingo',
    label: 'Flamingo',
    tagline: 'Fast for talks & coaching',
    description: 'Light, natural answers for cravings, focus blocks, and daily reflection.',
    usageNote: 'Light usage',
    canExecuteActions: false,
    starterPrompts: [
      {
        title: 'Stop late scrolling',
        subtitle: 'Make tonight easier to unwind',
        prompt: 'Why do I keep scrolling late at night, and how can I make tonight easier?',
      },
      {
        title: 'Handle a craving',
        subtitle: 'Build a calm 3-minute urge plan',
        prompt: 'Give me a practical 3-minute script for when a strong urge hits tonight.',
      },
      {
        title: 'Review my progress',
        subtitle: 'See my roadmap momentum & next step',
        prompt: 'Give me an honest check-in on my roadmap progress, Elo rating, and best next step.',
      },
      {
        title: 'Lock in a focus block',
        subtitle: 'Beat distraction for 25 minutes',
        prompt: 'Help me set up a clean 25-minute deep focus sprint right now.',
      },
    ],
    thinkingSteps: [
      'Reading your context',
      'Weighing the simplest next step',
      'Shaping a clear reply',
    ],
  },
  comeback: {
    id: 'comeback',
    label: 'Comeback',
    tagline: 'Deeper thinking & roadmaps',
    description: 'Creates personalized 90-day quit roadmaps and deep comeback strategies right inside EloHabit.',
    usageNote: 'Uses more allowance',
    canExecuteActions: true,
    starterPrompts: [
      {
        title: 'Build a quit roadmap',
        subtitle: '90-day plan for reels & feeds',
        prompt: 'Generate a personalized 90-day quit roadmap to stop doomscrolling reels and shorts.',
      },
      {
        title: 'Quit gaming at night',
        subtitle: '90-day evening reset plan',
        prompt: 'Generate a 90-day quit roadmap to stop late-night gaming and protect my sleep.',
      },
      {
        title: 'Design my bad-day plan',
        subtitle: 'Stay steady under stress',
        prompt: 'Help me design a bulletproof bad-day plan for exam weeks and high-stress nights.',
      },
      {
        title: 'Audit my triggers',
        subtitle: 'Find my hidden urge loops',
        prompt: 'Walk me through my top triggers and help me choose better swaps for my worst hour.',
      },
    ],
    thinkingSteps: [
      'Understanding your goal',
      'Mapping triggers and healthy swaps',
      'Checking safety rules and stage pacing',
      'Preparing your roadmap update',
    ],
  },
};

export function formatResetCountdown(resetAtIso?: string, nowMs: number = Date.now()): string {
  const targetMs = resetAtIso ? Date.parse(resetAtIso) : NaN;
  const fallback = (() => {
    const d = new Date(nowMs);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0);
  })();
  const msLeft = Math.max(0, (Number.isFinite(targetMs) ? targetMs : fallback) - nowMs);
  const totalMins = Math.ceil(msLeft / 60_000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours <= 0) return `${mins}m`;
  return `${hours}h ${mins}m`;
}
