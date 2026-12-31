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
    tagline: 'Fast for talks & planning',
    description: 'Light, natural answers for daily planning, focus, and reflection.',
    usageNote: 'Light usage',
    canExecuteActions: false,
    starterPrompts: [
      {
        title: 'Plan my day',
        subtitle: 'Fit my habits calmly into today',
        prompt: 'Help me plan a realistic schedule for today around my active habits.',
      },
      {
        title: 'Stop late scrolling',
        subtitle: 'Make tonight easier to unwind',
        prompt: 'Why do I keep scrolling late at night, and how can I make tonight easier?',
      },
      {
        title: 'Review my progress',
        subtitle: 'See my momentum & next step',
        prompt: 'Give me an honest check-in on my streak, Elo rating, and best next step.',
      },
      {
        title: 'Weekly reset',
        subtitle: 'A calm 10-minute Sunday plan',
        prompt: 'Help me design a simple 10-minute Sunday planning routine.',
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
    tagline: 'Deeper thinking & actions',
    description: 'Creates 90-day quit roadmaps and updates your habits right inside EloHabit.',
    usageNote: 'Uses more allowance',
    canExecuteActions: true,
    starterPrompts: [
      {
        title: 'Build a quit roadmap',
        subtitle: '90-day plan for reels & feeds',
        prompt: 'Generate a personalized 90-day quit roadmap to stop doomscrolling reels and shorts.',
      },
      {
        title: 'Add a morning habit',
        subtitle: '15m reading directly on Today',
        prompt: 'Add a 15 minute morning reading habit to my daily list.',
      },
      {
        title: 'Organize my habits',
        subtitle: 'Audit and refine my routine',
        prompt: 'Show all my active habits and suggest any tweaks to keep my routine balanced.',
      },
      {
        title: 'Swap a tough habit',
        subtitle: 'Switch to a 5-minute win',
        prompt: 'Help me swap my hardest habit for a quick 5-minute alternative from the library.',
      },
    ],
    thinkingSteps: [
      'Understanding your goal',
      'Mapping triggers and healthy swaps',
      'Checking safety rules and habit balance',
      'Preparing your app updates',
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
