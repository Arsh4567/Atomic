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
import type { Habit, HabitPillar, HabitTier, HabitTimeWindow } from '../types';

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
    iconColor: 'text-[var(--sage)]',
    bgClass: 'bg-[var(--sage-soft)]',
    borderClass: 'border-[var(--sage-border)]',
    shortLabel: 'Body',
  },
  'Focus & Mind': {
    icon: Brain,
    iconColor: 'text-[var(--slate)]',
    bgClass: 'bg-[var(--slate-soft)]',
    borderClass: 'border-[var(--slate-border)]',
    shortLabel: 'Focus',
  },
  'Discipline & Order': {
    icon: Layers,
    iconColor: 'text-[var(--amber)]',
    bgClass: 'bg-[var(--amber-soft)]',
    borderClass: 'border-[var(--amber-border)]',
    shortLabel: 'Order',
  },
  'Social & Voice': {
    icon: MessageSquare,
    iconColor: 'text-[var(--terracotta)]',
    bgClass: 'bg-[var(--terracotta-soft)]',
    borderClass: 'border-[var(--terracotta-border)]',
    shortLabel: 'Social',
  },
  'Skill & Growth': {
    icon: TrendingUp,
    iconColor: 'text-[var(--sage)]',
    bgClass: 'bg-[var(--sage-soft)]',
    borderClass: 'border-[var(--sage-border)]',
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

export function getTimeGreeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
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
  const dims = size === 'sm' ? 'w-8 h-8 rounded-[10px]' : 'w-9 h-9 rounded-xl';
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
      ? { icon: Sun, label: 'Morning' }
      : timeWindow === 'evening'
      ? { icon: Moon, label: 'Evening' }
      : { icon: Clock, label: 'Anytime' };
  const Icon = config.icon;
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--ink-muted)] leading-none whitespace-nowrap">
      <Icon className="w-3 h-3 shrink-0 opacity-80" strokeWidth={1.9} aria-hidden="true" />
      {config.label}
    </span>
  );
});

export const BrandMark = memo(function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <img
      src="/icons/brand-logo.webp"
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className="shrink-0 object-contain select-none"
    />
  );
});

export const HabitIcon = memo(function HabitIcon({
  habit,
  size = 'md',
}: {
  habit: Pick<Habit, 'pillar' | 'icon' | 'name'>;
  size?: 'sm' | 'md' | 'lg';
}) {
  if (habit.icon) {
    const dims =
      size === 'sm'
        ? 'w-8 h-8 rounded-lg p-0.5'
        : size === 'lg'
        ? 'w-12 h-12 rounded-2xl p-1'
        : 'w-10 h-10 rounded-xl p-1';
    return (
      <span
        aria-hidden="true"
        className={`${dims} bg-[var(--inset-well)] border border-[var(--border)] flex items-center justify-center shrink-0 overflow-hidden`}
      >
        <img
          src={habit.icon}
          alt=""
          loading="lazy"
          decoding="async"
          className="w-full h-full object-contain select-none"
        />
      </span>
    );
  }
  return <PillarBadge pillar={habit.pillar} size={size === 'sm' ? 'sm' : 'md'} />;
});
