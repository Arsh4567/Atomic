import type { AiModelId } from '../types';

export interface AiModelMeta {
  id: AiModelId;
  label: string;
  tagline: string;
  canExecuteActions: boolean;
  starterPrompts: Array<{ title: string; prompt: string }>;
  thinkingSteps: string[];
}

export const AI_MODEL_ORDER: readonly AiModelId[] = ['flamingo', 'comeback'];

export const AI_MODELS_META: Record<AiModelId, AiModelMeta> = {
  flamingo: {
    id: 'flamingo',
    label: 'Flamingo',
    tagline: 'Fast coaching & quick commands',
    canExecuteActions: false,
    starterPrompts: [
      {
        title: 'Start 25m focus',
        prompt: 'Start a 25m focus timer with brown noise',
      },
      {
        title: 'Show my status',
        prompt: '/status',
      },
      {
        title: 'Handle a craving',
        prompt: 'Give me a short 3-minute script for when an urge hits tonight.',
      },
      {
        title: 'Stop late scrolling',
        prompt: 'How can I make tonight easier so I put my phone down on time?',
      },
    ],
    thinkingSteps: [
      'Reading context',
      'Shaping reply',
    ],
  },
  comeback: {
    id: 'comeback',
    label: 'Comeback',
    tagline: 'Full app actions & plans',
    canExecuteActions: true,
    starterPrompts: [
      {
        title: 'Build a 12-week plan',
        prompt: 'Build me a 12-week deep study comeback plan starting at Tier 1 with a 21:30 cutoff.',
      },
      {
        title: 'Build a quit roadmap',
        prompt: 'Generate a 90-day quit roadmap to stop doomscrolling reels and shorts.',
      },
      {
        title: 'Start a focus block',
        prompt: 'Start a 45m focus block on my main task with brown noise and turn on Easy Day Floor.',
      },
      {
        title: 'Plan tomorrow',
        prompt: 'Turn on Dark mode and set tomorrow’s first step to open my main task for 2 minutes.',
      },
    ],
    thinkingSteps: [
      'Understanding goal',
      'Planning actions',
      'Updating EloHabit',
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
