import { memo } from 'react';
import {
  Activity,
  Brain,
  Clock,
  Layers,
  MessageSquare,
  Moon,
  Sun,
  TrendingUp,
} from 'lucide-react';
import type { HabitPillar, HabitTier, HabitTimeWindow } from '../types';

export function formatDifficultyLabel(tier: HabitTier): 'Easy' | 'Medium' | 'Hard' | 'Elite' {
  if (tier === 1) return 'Easy';
  if (tier === 2) return 'Medium';
  if (tier === 3) return 'Hard';
  return 'Elite';
}

export const PILLAR_STYLES: Record<
  HabitPillar,
  {
    icon: typeof Activity;
    iconColor: string;
    bgClass: string;
    borderClass: string;
    shortLabel: string;
  }
> = {
  'Body & Energy': {
    icon: Activity,
    iconColor: 'text-[#10B981]',
    bgClass: 'bg-[#10B981]/12',
    borderClass: 'border-[#10B981]/20',
    shortLabel: 'Body',
  },
  'Focus & Mind': {
    icon: Brain,
    iconColor: 'text-[#38BDF8]',
    bgClass: 'bg-[#38BDF8]/12',
    borderClass: 'border-[#38BDF8]/20',
    shortLabel: 'Focus',
  },
  'Discipline & Order': {
    icon: Layers,
    iconColor: 'text-[#F59E0B]',
    bgClass: 'bg-[#F59E0B]/12',
    borderClass: 'border-[#F59E0B]/20',
    shortLabel: 'Order',
  },
  'Social & Voice': {
    icon: MessageSquare,
    iconColor: 'text-[#A78BFA]',
    bgClass: 'bg-[#A78BFA]/12',
    borderClass: 'border-[#A78BFA]/20',
    shortLabel: 'Social',
  },
  'Skill & Growth': {
    icon: TrendingUp,
    iconColor: 'text-[#2DD4BF]',
    bgClass: 'bg-[#2DD4BF]/12',
    borderClass: 'border-[#2DD4BF]/20',
    shortLabel: 'Skill',
  },
};

export function formatCompactTime(timeNeeded: string): string {
  return timeNeeded
    .replace(/\s*min(utes?)?$/i, 'm')
    .replace(/\s*hr(s)?$/i, 'h')
    .replace(/\s*sec(onds?)?$/i, 's');
}

export function formatWindowLabel(window: HabitTimeWindow): string {
  if (window === 'morning') return 'Morning';
  if (window === 'evening') return 'Evening';
  return 'Anytime';
}

export function formatShortDate(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return dateKey;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export const PillarBadge = memo(function PillarBadge({
  pillar,
  size = 'md',
}: {
  pillar: HabitPillar;
  size?: 'sm' | 'md';
}) {
  const style = PILLAR_STYLES[pillar];
  const Icon = style.icon;
  const dims = size === 'sm' ? 'w-8 h-8 rounded-lg' : 'w-9 h-9 rounded-xl';
  const iconDims = size === 'sm' ? 'w-4 h-4' : 'w-[18px] h-[18px]';
  return (
    <span
      aria-hidden="true"
      className={`${dims} ${style.bgClass} ${style.borderClass} border flex items-center justify-center shrink-0`}
    >
      <Icon className={`${iconDims} ${style.iconColor}`} strokeWidth={1.9} />
    </span>
  );
});

export const WindowBadge = memo(function WindowBadge({
  window: timeWindow,
}: {
  window: HabitTimeWindow;
}) {
  const config =
    timeWindow === 'morning'
      ? {
          icon: Sun,
          label: 'Morning',
          classes: 'bg-[#F59E0B]/12 text-[#FBBF24] border-[#F59E0B]/20',
        }
      : timeWindow === 'evening'
      ? {
          icon: Moon,
          label: 'Evening',
          classes: 'bg-[#38BDF8]/12 text-[#7DD3FC] border-[#38BDF8]/20',
        }
      : {
          icon: Clock,
          label: 'Anytime',
          classes: 'bg-white/[0.04] text-[#A1A1AA] border-white/[0.07]',
        };
  const Icon = config.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-medium leading-none whitespace-nowrap ${config.classes}`}
    >
      <Icon className="w-3 h-3 shrink-0" strokeWidth={2} aria-hidden="true" />
      {config.label}
    </span>
  );
});

export const BrandMark = memo(function BrandMark({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="28" height="28" rx="8" fill="#FAFAFA" />
      <path
        d="M7 18.5L11.5 13.5L15 16L21 9.5"
        stroke="#09090B"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="21" cy="9.5" r="2" fill="#10B981" />
    </svg>
  );
});
