import type { AiModelId } from '../types';

export interface AiModelMeta {
  id: AiModelId;
  label: string;
  tagline: string;
  shortTag: string;
  description: string;
  tokenBadge: string;
  speedNote: string;
  estimatedTokens: number;
  defaultDailyLimit: number;
  canExecuteActions: boolean;
  starterPrompts: Array<{ title: string; subtitle: string; prompt: string }>;
  workingSteps: string[];
}

export const AI_MODEL_ORDER: readonly AiModelId[] = ['flamingo', 'comeback'];

export const AI_DEFAULT_USER_DAILY_TOKENS = 25_000;
export const AI_DEFAULT_TARGET_USERS = 100;
export const AI_DEFAULT_POOL_TOKENS = 2_500_000;

export const AI_MODELS_META: Record<AiModelId, AiModelMeta> = {
  flamingo: {
    id: 'flamingo',
    label: 'Flamingo',
    tagline: 'Talks & planning',
    shortTag: 'Fast · Low tokens',
    description: 'Best for everyday talks, reflection, brainstorming, and planning your day or week.',
    tokenBadge: '~900 tok/msg',
    speedNote: 'Fast replies',
    estimatedTokens: 900,
    defaultDailyLimit: 25,
    canExecuteActions: false,
    starterPrompts: [
      {
        title: 'Plan my day',
        subtitle: 'Fit my habits into today calmly',
        prompt: 'Help me plan a realistic schedule for today around my active habits.',
      },
      {
        title: 'Night scrolling help',
        subtitle: 'Talk through why urges spike late',
        prompt: 'Why do I keep scrolling late at night, and how can I make tonight easier?',
      },
      {
        title: 'Check my progress',
        subtitle: 'Review my streak, Elo & next step',
        prompt: 'Give me an honest check-in on my streak, Elo rating, and best next step.',
      },
      {
        title: 'Build a weekly reset',
        subtitle: 'Simple Sunday planning ideas',
        prompt: 'Help me design a simple 10-minute Sunday planning routine.',
      },
    ],
    workingSteps: ['Thinking…', 'Drafting a calm plan…'],
  },
  comeback: {
    id: 'comeback',
    label: 'Comeback',
    tagline: 'Actions & roadmaps',
    shortTag: 'Deep · Higher tokens',
    description: 'Takes more time and tokens to generate 90-day quit roadmaps and edit your habits directly.',
    tokenBadge: '~3.8k tok/msg',
    speedNote: 'Takes longer · executes actions',
    estimatedTokens: 3_800,
    defaultDailyLimit: 5,
    canExecuteActions: true,
    starterPrompts: [
      {
        title: 'Generate quit roadmap',
        subtitle: 'Create a 90-day plan for scrolling',
        prompt: 'Generate a personalized 90-day quit roadmap to stop doomscrolling reels and shorts.',
      },
      {
        title: 'Add a morning habit',
        subtitle: 'Add 15m reading directly to Today',
        prompt: 'Add a 15 minute morning reading habit to my daily list.',
      },
      {
        title: 'Organize my habits',
        subtitle: 'View and audit my active list',
        prompt: 'Show all my active habits and suggest any tweaks to keep my routine balanced.',
      },
      {
        title: 'Swap a tough habit',
        subtitle: 'Replace something with an easier win',
        prompt: 'Help me swap my hardest habit for a quick 5-minute alternative from the library.',
      },
    ],
    workingSteps: [
      'Understanding your goal…',
      'Designing your plan & app actions…',
      'Checking safety caps & structure…',
      'Finalizing changes for EloHabit…',
    ],
  },
};

export function formatTokenCount(n: number): string {
  const safe = Math.max(0, Math.round(n));
  if (safe >= 1_000_000) return `${(safe / 1_000_000).toFixed(safe % 1_000_000 === 0 ? 0 : 1)}M`;
  if (safe >= 1_000) return `${(safe / 1_000).toFixed(safe % 1_000 === 0 ? 0 : 1)}k`;
  return String(safe);
}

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
