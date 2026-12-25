import React, { memo, useDeferredValue, useId, useMemo, useState } from 'react';
import { ArrowLeftRight, Plus, Search, Sparkles, Trash2, X } from 'lucide-react';
import { CURATED_HABIT_PACKS, HABIT_PILLARS } from '../data/habitsCatalog';
import { addDays, formatEloDisplay, MAX_ACTIVE_HABITS } from '../engine/eloEngine';
import { canAccess, GUEST_MAX_ACTIVE_HABITS, type AuthRole } from '../services/permissions';
import type {
  DayHistoryEntry,
  EloHistoryPoint,
  Habit,
  HabitPillar,
  HabitTier,
  UserState,
} from '../types';
import { formatCompactTime, formatDifficultyLabel, PillarBadge, WindowBadge } from './habitVisuals';
import { FeatureGate } from './ui/FeatureGate';
import { PageHeader } from './ui/PageHeader';
import { ScrollReveal } from './ui/ScrollReveal';

interface ProgressViewProps {
  state: UserState;
  habitMap: Map<string, Habit>;
  role?: AuthRole;
  onSignIn?: () => void;
  onSwapHabit: (oldId: string, newId: string) => void;
  onAddHabit: (habitId: string) => void;
  onRemoveHabit: (habitId: string) => void;
  onApplyHabitPack?: (habitIds: string[]) => void;
}

const EloChart = memo(function EloChart({
  points,
  currentElo,
}: {
  points: EloHistoryPoint[];
  currentElo: number;
}) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const gradId = `calmAreaFill_${useId().replace(/:/g, '')}`;

  const chart = useMemo(() => {
    const combined: { date: string; elo: number; delta: number }[] = [];
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const prevElo = i === 0 ? p.elo : points[i - 1].elo;
      combined.push({ date: p.date, elo: p.elo, delta: p.elo - prevElo });
    }
    const last = combined[combined.length - 1];
    if (!last || last.elo !== currentElo) {
      const prevElo = last ? last.elo : currentElo;
      combined.push({ date: 'Now', elo: currentElo, delta: currentElo - prevElo });
    }

    const width = 640;
    const height = 212;
    const padLeft = 46;
    const padRight = 18;
    const padTop = 22;
    const padBottom = 30;
    const innerW = width - padLeft - padRight;
    const innerH = height - padTop - padBottom;

    const elos = combined.map((p) => p.elo);
    const rawMin = Math.min(...elos);
    const rawMax = Math.max(...elos);
    const span = Math.max(40, rawMax - rawMin);
    const minVal = Math.floor((rawMin - span * 0.18) / 10) * 10;
    const maxVal = Math.ceil((rawMax + span * 0.18) / 10) * 10;
    const range = Math.max(10, maxVal - minVal);

    const coords = combined.map((p, i) => {
      const x =
        combined.length <= 1
          ? padLeft + innerW / 2
          : padLeft + (i / (combined.length - 1)) * innerW;
      const y = padTop + innerH - ((p.elo - minVal) / range) * innerH;
      return { ...p, x, y };
    });

    let lineD = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
    for (let i = 1; i < coords.length; i++) {
      const prev = coords[i - 1];
      const curr = coords[i];
      const cx = (prev.x + curr.x) / 2;
      lineD += ` C ${cx.toFixed(1)} ${prev.y.toFixed(1)}, ${cx.toFixed(1)} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
    }

    const first = coords[0];
    const lastPt = coords[coords.length - 1];
    const areaD = `${lineD} L ${lastPt.x.toFixed(1)} ${(padTop + innerH).toFixed(1)} L ${first.x.toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`;

    const ticks = [maxVal, Math.round((maxVal + minVal) / 2), minVal];
    return { coords, lineD, areaD, ticks, width, height, padLeft, padRight, padTop, padBottom, innerW, innerH, rawMin, rawMax };
  }, [points, currentElo]);

  function handlePointerMove(e: React.PointerEvent<SVGSVGElement>) {
    if (chart.coords.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * chart.width;
    let closest = 0;
    let bestDist = Infinity;
    for (let i = 0; i < chart.coords.length; i++) {
      const dist = Math.abs(chart.coords[i].x - relX);
      if (dist < bestDist) {
        bestDist = dist;
        closest = i;
      }
    }
    setActiveIdx(closest);
  }

  function handleKeyDown(e: React.KeyboardEvent<SVGSVGElement>) {
    if (chart.coords.length === 0) return;
    if (e.key === 'Escape') {
      setActiveIdx(null);
      return;
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setActiveIdx((cur) => (cur === null ? 0 : Math.min(chart.coords.length - 1, cur + 1)));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActiveIdx((cur) =>
        cur === null ? chart.coords.length - 1 : Math.max(0, cur - 1)
      );
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIdx(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveIdx(chart.coords.length - 1);
    }
  }

  const activePoint =
    activeIdx !== null && chart.coords[activeIdx] ? chart.coords[activeIdx] : null;
  const lastCoord = chart.coords[chart.coords.length - 1];
  const firstCoord = chart.coords[0];

  return (
    <div className="relative w-full">
      {activePoint && (
        <div
          className="pointer-events-none absolute top-0 right-0 z-10 inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1 text-[11px] shadow-[var(--shadow-card)]"
          role="status"
        >
          <span className="num text-[var(--ink-secondary)]">{activePoint.date}</span>
          <span className="num font-semibold text-[var(--ink)]">{activePoint.elo}</span>
          {activePoint.delta !== 0 && (
            <span
              className={`num font-semibold ${
                activePoint.delta > 0 ? 'text-[var(--sage)]' : 'text-[var(--terracotta)]'
              }`}
            >
              {activePoint.delta > 0 ? `+${activePoint.delta}` : activePoint.delta}
            </span>
          )}
        </div>
      )}

      <svg
        viewBox={`0 0 ${chart.width} ${chart.height}`}
        tabIndex={0}
        className="w-full h-auto block touch-pan-y select-none rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sage)]"
        role="img"
        aria-label={`Rating history chart ranging from ${chart.rawMin} to ${chart.rawMax}. Use left and right arrow keys to inspect points.`}
        onPointerMove={handlePointerMove}
        onPointerDown={handlePointerMove}
        onPointerLeave={() => setActiveIdx(null)}
        onKeyDown={handleKeyDown}
        onBlur={() => setActiveIdx(null)}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--sage)" stopOpacity="0.26" />
            <stop offset="100%" stopColor="var(--sage)" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {chart.ticks.map((t) => {
          const y =
            chart.padTop +
            chart.innerH -
            ((t - chart.ticks[2]) / Math.max(10, chart.ticks[0] - chart.ticks[2])) *
              chart.innerH;
          return (
            <g key={t}>
              <line
                x1={chart.padLeft}
                x2={chart.width - chart.padRight}
                y1={y}
                y2={y}
                stroke="var(--border)"
                strokeDasharray="4 4"
                strokeWidth="1"
              />
              <text
                x={chart.padLeft - 10}
                y={y + 4}
                textAnchor="end"
                fill="var(--ink-muted)"
                fontSize="11"
                fontFamily="var(--font-mono)"
              >
                {t}
              </text>
            </g>
          );
        })}

        {chart.coords.length > 1 && (
          <>
            <path d={chart.areaD} fill={`url(#${gradId})`} />
            <path
              d={chart.lineD}
              fill="none"
              stroke="var(--sage)"
              strokeWidth="2.25"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </>
        )}

        {activePoint && (
          <line
            x1={activePoint.x}
            x2={activePoint.x}
            y1={chart.padTop}
            y2={chart.padTop + chart.innerH}
            stroke="var(--border-strong)"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
        )}

        <circle
          cx={lastCoord.x}
          cy={lastCoord.y}
          r="9"
          fill="var(--sage)"
          fillOpacity="0.18"
        />
        <circle
          cx={lastCoord.x}
          cy={lastCoord.y}
          r="4.2"
          fill="var(--sage)"
          stroke="var(--surface)"
          strokeWidth="2"
        />

        {activePoint && (
          <circle
            cx={activePoint.x}
            cy={activePoint.y}
            r="5"
            fill="var(--surface)"
            stroke="var(--sage)"
            strokeWidth="2.5"
          />
        )}

        <text
          x={chart.padLeft}
          y={chart.height - 6}
          fill="var(--ink-muted)"
          fontSize="11"
          fontFamily="var(--font-mono)"
        >
          {firstCoord?.date}
        </text>
        <text
          x={chart.width - chart.padRight}
          y={chart.height - 6}
          textAnchor="end"
          fill="var(--ink-muted)"
          fontSize="11"
          fontFamily="var(--font-mono)"
        >
          {lastCoord?.date}
        </text>
      </svg>
    </div>
  );
});

const HeatmapGrid = memo(function HeatmapGrid({
  history,
  anchorDate,
}: {
  history: DayHistoryEntry[];
  anchorDate: string;
}) {
  const [selectedDay, setSelectedDay] = useState<{
    date: string;
    label: string;
  } | null>(null);

  const { days, consistentCount, freezeCount, missedCount } = useMemo(() => {
    const map = new Map<string, DayHistoryEntry>();
    for (const entry of history) {
      map.set(entry.date, entry);
    }
    const list: { date: string; entry: DayHistoryEntry | undefined }[] = [];
    let consistent = 0;
    let freeze = 0;
    let missed = 0;
    for (let i = 29; i >= 0; i--) {
      const date = addDays(anchorDate, -i);
      const entry = map.get(date);
      if (entry?.outcome === 'consistent') consistent++;
      else if (entry?.outcome === 'freeze') freeze++;
      else if (entry?.outcome === 'missed') missed++;
      list.push({ date, entry });
    }
    return { days: list, consistentCount: consistent, freezeCount: freeze, missedCount: missed };
  }, [history, anchorDate]);

  return (
    <div className="flex flex-col justify-between gap-4 h-full">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[14px] font-semibold text-[var(--ink)]">
            30-day consistency
          </h2>
          {selectedDay ? (
            <span className="num text-[11px] font-medium text-[var(--ink)] bg-[var(--elevated)] border border-[var(--border)] px-2.5 py-0.5 rounded-full">
              {selectedDay.label}
            </span>
          ) : (
            <span className="num text-[12px] text-[var(--ink-muted)]">{history.length} logged</span>
          )}
        </div>

        <div
          className="grid grid-cols-10 gap-1.5"
          role="list"
          aria-label="30-day consistency heatmap"
        >
          {days.map(({ date, entry }) => {
            const tileClass =
              entry?.outcome === 'consistent'
                ? 'bg-[var(--sage)] border-[var(--sage)]'
                : entry?.outcome === 'freeze'
                ? 'bg-[var(--slate)] border-[var(--slate)]'
                : entry?.outcome === 'inn'
                ? 'bg-[var(--amber-soft)] border-[var(--amber-border)]'
                : entry?.outcome === 'missed'
                ? 'bg-[var(--terracotta)] border-[var(--terracotta)]'
                : entry?.outcome === 'warmup'
                ? 'bg-[var(--slate-soft)] border-[var(--slate-border)]'
                : 'bg-[var(--elevated)] border-[var(--border-subtle)]';
            const statusText = entry
              ? entry.outcome === 'consistent'
                ? 'Consistent'
                : entry.outcome === 'freeze'
                ? 'Save Used'
                : entry.outcome === 'inn'
                ? 'Rest day'
                : entry.outcome === 'warmup'
                ? 'First day'
                : 'Missed'
              : 'Empty';
            const label = `${date}: ${statusText}`;
            const isSelected = selectedDay?.date === date;

            return (
              <div key={date} role="listitem">
                <button
                  type="button"
                  title={label}
                  aria-label={label}
                  onClick={() => setSelectedDay({ date, label })}
                  onMouseEnter={() => setSelectedDay({ date, label })}
                  onMouseLeave={() => setSelectedDay(null)}
                  onFocus={() => setSelectedDay({ date, label })}
                  onBlur={() => setSelectedDay(null)}
                  className={`w-full aspect-square rounded-[6px] border transition-transform duration-150 cursor-pointer active:scale-[0.92] block ${tileClass} ${
                    isSelected ? 'ring-2 ring-[var(--ink)] scale-[1.06]' : ''
                  }`}
                />
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--border-subtle)]">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--sage-soft)] border border-[var(--sage-border)] text-[11px] font-medium text-[var(--sage)]">
          <span className="w-2 h-2 rounded-full bg-[var(--sage)]" aria-hidden="true" />
          Consistent <span className="num font-semibold">{consistentCount}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--slate-soft)] border border-[var(--slate-border)] text-[11px] font-medium text-[var(--slate)]">
          <span className="w-2 h-2 rounded-full bg-[var(--slate)]" aria-hidden="true" />
          Save <span className="num font-semibold">{freezeCount}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--terracotta-soft)] border border-[var(--terracotta-border)] text-[11px] font-medium text-[var(--terracotta)]">
          <span className="w-2 h-2 rounded-full bg-[var(--terracotta)]" aria-hidden="true" />
          Missed <span className="num font-semibold">{missedCount}</span>
        </span>
      </div>
    </div>
  );
});

interface CatalogCardProps {
  habit: Habit;
  isSwapping: boolean;
  canAdd: boolean;
  onUseSwap: (habitId: string) => void;
  onAdd: (habitId: string) => void;
}

const CatalogCard = memo(function CatalogCard({
  habit,
  isSwapping,
  canAdd,
  onUseSwap,
  onAdd,
}: CatalogCardProps) {
  return (
    <li className="catalog-row-virtual px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[var(--surface-hover)] transition-colors duration-150">
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <PillarBadge pillar={habit.pillar} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold text-[var(--ink)] leading-snug">
            {habit.name}
          </p>
          <p className="text-[12px] text-[var(--ink-secondary)] mt-0.5 leading-snug line-clamp-1">
            {habit.actionSpec}
          </p>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1.5 text-[11px] text-[var(--ink-secondary)]">
            <span>{formatDifficultyLabel(habit.tier)}</span>
            <span aria-hidden="true" className="text-[var(--ink-muted)]">·</span>
            <span className="num">{formatCompactTime(habit.timeNeeded)}</span>
            <WindowBadge window={habit.timeWindow} />
          </div>
        </div>
      </div>

      <div className="shrink-0">
        {isSwapping ? (
          <button
            type="button"
            onClick={() => onUseSwap(habit.id)}
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl calm-btn-primary text-[12px] font-semibold cursor-pointer whitespace-nowrap"
          >
            Use habit
          </button>
        ) : canAdd ? (
          <button
            type="button"
            onClick={() => onAdd(habit.id)}
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl calm-btn-secondary text-[12px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        ) : (
          <span className="text-[12px] text-[var(--ink-muted)]">Full</span>
        )}
      </div>
    </li>
  );
});

export function ProgressView({
  state,
  habitMap,
  role = 'member',
  onSignIn = () => {},
  onSwapHabit,
  onAddHabit,
  onRemoveHabit,
  onApplyHabitPack = () => {},
}: ProgressViewProps) {
  const [swappingHabitId, setSwappingHabitId] = useState<string | null>(null);
  const [pillarFilter, setPillarFilter] = useState<HabitPillar | 'All'>('All');
  const [tierFilter, setTierFilter] = useState<HabitTier | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearch = useDeferredValue(searchQuery);

  const canFullEdit = canAccess(role, 'full_plan_edit');
  const maxAllowed = canFullEdit ? MAX_ACTIVE_HABITS : GUEST_MAX_ACTIVE_HABITS;

  const assignedSet = useMemo(() => new Set(state.assignedHabitIds), [state.assignedHabitIds]);

  const assignedHabits = useMemo(
    () =>
      state.assignedHabitIds
        .map((id) => habitMap.get(id))
        .filter((h): h is Habit => Boolean(h)),
    [state.assignedHabitIds, habitMap]
  );

  const anchorDate = state.today.date;

  const catalogCandidates = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return state.catalog.filter((h) => {
      if (assignedSet.has(h.id)) return false;
      if (pillarFilter !== 'All' && h.pillar !== pillarFilter) return false;
      if (tierFilter !== 'All' && h.tier !== tierFilter) return false;
      if (
        q &&
        !h.name.toLowerCase().includes(q) &&
        !h.actionSpec.toLowerCase().includes(q) &&
        !h.pillar.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [state.catalog, assignedSet, pillarFilter, tierFilter, deferredSearch]);

  const swappingHabit = swappingHabitId ? habitMap.get(swappingHabitId) ?? null : null;
  const recentHistory = useMemo(() => [...state.history].reverse().slice(0, 8), [state.history]);

  const handleUseSwap = useMemo(
    () => (newId: string) => {
      if (!swappingHabitId) return;
      onSwapHabit(swappingHabitId, newId);
      setSwappingHabitId(null);
    },
    [swappingHabitId, onSwapHabit]
  );

  const consistentDaysTotal = useMemo(
    () => state.history.filter((h) => h.outcome === 'consistent').length,
    [state.history]
  );

  return (
    <div className="space-y-5 animate-panel-in">
      <PageHeader
        title="Stats"
        action={
          <span className="num text-[12px] font-medium px-2.5 py-1 rounded-full bg-[var(--elevated)] border border-[var(--border)] text-[var(--ink-secondary)]">
            {Math.round(state.startingElo)} → {formatEloDisplay(state.elo, state.daysElapsed)}
          </span>
        }
      />

      {/* Asymmetric Bento Metrics Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-12 gap-3">
        <div className="col-span-2 lg:col-span-6 bento-tile obsidian-hero-glow rounded-[22px] p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-[12px] font-medium text-[var(--ink-secondary)]">
            <span>Current Rating</span>
            <span className="num text-[11px] text-[var(--sage)]">
              {Math.round(state.elo - state.startingElo) >= 0 ? '+' : ''}
              {Math.round(state.elo - state.startingElo)} net
            </span>
          </div>
          <div className="num text-[42px] sm:text-[48px] font-semibold tracking-[-0.04em] text-[var(--ink)] leading-none">
            {formatEloDisplay(state.elo, state.daysElapsed)}
          </div>
        </div>
        <div className="col-span-1 lg:col-span-2 bento-tile rounded-[22px] p-4 flex flex-col justify-between gap-2">
          <div className="text-[11.5px] font-medium text-[var(--ink-secondary)]">Best Streak</div>
          <div className="num text-[28px] font-semibold tracking-[-0.03em] text-[var(--ink)] leading-none">
            {state.longestStreak}d
          </div>
        </div>
        <div className="col-span-1 lg:col-span-2 bento-tile rounded-[22px] p-4 flex flex-col justify-between gap-2">
          <div className="text-[11.5px] font-medium text-[var(--ink-secondary)]">Consistent</div>
          <div className="num text-[28px] font-semibold tracking-[-0.03em] leading-none text-[var(--sage)]">
            {consistentDaysTotal}d
          </div>
        </div>
        <div className="col-span-2 lg:col-span-2 bento-tile rounded-[22px] p-4 flex flex-col justify-between gap-2">
          <div className="text-[11.5px] font-medium text-[var(--ink-secondary)]">Protocols</div>
          <div className="num text-[28px] font-semibold tracking-[-0.03em] text-[var(--ink)] leading-none">
            {state.catalog.length}
          </div>
        </div>
      </div>

      {/* Bento Charts Row */}
      <ScrollReveal>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          <section className="lg:col-span-7 bento-tile rounded-[22px] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-[14px] font-semibold text-[var(--ink)]">Rating history</h2>
              <span className="text-[11px] text-[var(--ink-muted)]">Hover or arrow keys</span>
            </div>
            <EloChart points={state.eloSeries} currentElo={Math.round(state.elo)} />
          </section>

          <section className="lg:col-span-5 bento-tile rounded-[22px] p-4 sm:p-5">
            <HeatmapGrid history={state.history} anchorDate={anchorDate} />
          </section>
        </div>
      </ScrollReveal>

      {/* Recent Activity Timeline */}
      {recentHistory.length > 0 && (
        <ScrollReveal delayMs={60}>
        <section className="obsidian-card rounded-[22px] overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--border-subtle)]">
            <h2 className="text-[14px] font-semibold text-[var(--ink)]">Recent activity</h2>
          </div>
          <ul className="divide-y divide-[var(--border-subtle)]">
            {recentHistory.map((h) => {
              const badge =
                h.outcome === 'consistent'
                  ? {
                      text: 'Consistent',
                      classes: 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--sage)]',
                    }
                  : h.outcome === 'freeze'
                  ? {
                      text: 'Save Used',
                      classes: 'bg-[var(--slate-soft)] border-[var(--slate-border)] text-[var(--slate)]',
                    }
                  : h.outcome === 'inn'
                  ? {
                      text: 'Rest day',
                      classes: 'bg-[var(--amber-soft)] border-[var(--amber-border)] text-[var(--amber)]',
                    }
                  : h.outcome === 'warmup'
                  ? {
                      text: 'First day',
                      classes: 'bg-[var(--elevated)] border-[var(--border)] text-[var(--ink-secondary)]',
                    }
                  : {
                      text: 'Missed',
                      classes: 'bg-[var(--terracotta-soft)] border-[var(--terracotta-border)] text-[var(--terracotta)]',
                    };
              return (
                <li
                  key={h.date}
                  className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-[12px]"
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="num text-[var(--ink-secondary)] shrink-0">{h.date}</span>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold leading-none whitespace-nowrap ${badge.classes}`}
                    >
                      {badge.text}
                    </span>
                    {h.flowSurgeTriggered && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[var(--amber-border)] bg-[var(--amber-soft)] text-[10.5px] font-semibold text-[var(--amber)] whitespace-nowrap num">
                        <Sparkles className="w-3 h-3" aria-hidden="true" />
                        Surge{typeof h.surgeBonus === 'number' && h.surgeBonus > 0 ? ` +${h.surgeBonus}` : ''}
                      </span>
                    )}
                    {h.freezeAwarded && (
                      <span className="text-[var(--slate)] font-medium whitespace-nowrap">
                        +1 Save earned
                      </span>
                    )}
                  </div>
                  <div className="num text-right shrink-0 flex items-center gap-3">
                    <span
                      className={`font-semibold ${
                        h.eloDelta > 0
                          ? 'text-[var(--sage)]'
                          : h.eloDelta < 0
                          ? 'text-[var(--terracotta)]'
                          : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      {h.eloDelta > 0 ? `+${h.eloDelta}` : h.eloDelta}
                    </span>
                    <span className="text-[var(--ink)] font-medium">{h.eloEnd}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
        </ScrollReveal>
      )}

      {/* Manage My Habits */}
      <section className="space-y-3.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
          <h2 className="text-[15px] font-semibold text-[var(--ink)]">
            Active plan (<span className="num">{assignedHabits.length}</span>/{MAX_ACTIVE_HABITS})
          </h2>
          <span className="text-[12px] text-[var(--ink-muted)]">
            {canFullEdit
              ? `Min 3, max ${MAX_ACTIVE_HABITS} habits`
              : `Guest plan: up to ${GUEST_MAX_ACTIVE_HABITS} additions`}
          </span>
        </div>

        {!canFullEdit && (
          <FeatureGate permission="full_plan_edit" onSignIn={onSignIn} compact />
        )}

        <ul className="obsidian-card rounded-2xl divide-y divide-[var(--border-subtle)] overflow-hidden">
          {assignedHabits.map((h) => {
            const isSwapping = swappingHabitId === h.id;
            return (
              <li
                key={h.id}
                className={`px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 transition-colors duration-150 ${
                  isSwapping ? 'bg-[var(--sage-soft)]' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <PillarBadge pillar={h.pillar} size="sm" />
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-[var(--ink)] leading-snug">
                      {h.name}
                    </p>
                    <p className="text-[12px] text-[var(--ink-secondary)] mt-0.5 flex flex-wrap items-center gap-x-2">
                      <span>{formatDifficultyLabel(h.tier)}</span>
                      <span aria-hidden="true" className="text-[var(--ink-muted)]">·</span>
                      <span className="num">{formatCompactTime(h.timeNeeded)}</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSwappingHabitId(isSwapping ? null : h.id)}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border text-[12px] font-medium flex items-center gap-1.5 transition-ui active:scale-[0.97] cursor-pointer whitespace-nowrap ${
                      isSwapping
                        ? 'calm-btn-primary border-transparent font-semibold'
                        : 'calm-btn-secondary'
                    }`}
                  >
                    {isSwapping ? (
                      <X className="w-3.5 h-3.5" />
                    ) : (
                      <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--ink-secondary)]" />
                    )}
                    {isSwapping ? 'Cancel' : 'Swap'}
                  </button>

                  {assignedHabits.length > 3 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (isSwapping) setSwappingHabitId(null);
                        onRemoveHabit(h.id);
                      }}
                      aria-label={`Remove ${h.name}`}
                      className="min-h-[40px] min-w-[40px] rounded-xl calm-btn-secondary text-[var(--ink-muted)] hover:text-[var(--terracotta)] hover:border-[var(--terracotta-border)] flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        {/* Curated Blueprint Packs */}
        {CURATED_HABIT_PACKS.length > 0 && (
        <section className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-3" data-testid="curated-packs-section">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-[14px] font-semibold text-[var(--ink)] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--sage)]" aria-hidden="true" />
              Curated habit packs
            </h3>
            <span className="text-[11px] text-[var(--ink-muted)]">1-tap 6-habit blueprints</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {CURATED_HABIT_PACKS.map((pack) => {
              const availableCount = pack.habitIds.filter((id) => habitMap.has(id)).length;
              return (
                <div
                  key={pack.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--inset-well)] p-3.5 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1">
                    <p className="text-[13.5px] font-semibold text-[var(--ink)]">{pack.title}</p>
                    <p className="text-[12px] text-[var(--ink-secondary)] leading-snug">
                      {pack.subtitle}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                    <span className="num text-[11px] text-[var(--ink-muted)]">
                      {availableCount} habits
                    </span>
                    <button
                      type="button"
                      disabled={!canFullEdit || availableCount < 3}
                      onClick={() => onApplyHabitPack(pack.habitIds)}
                      className="min-h-[34px] px-3 rounded-lg calm-btn-secondary disabled:opacity-45 disabled:cursor-not-allowed text-[11.5px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      {canFullEdit ? 'Apply pack' : 'Sign in to apply'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
        )}

        {/* Catalog browser / swap target */}
        <div className="obsidian-card rounded-2xl overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-[var(--border-subtle)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[14px] font-semibold text-[var(--ink)]">
                {swappingHabit
                  ? `Choose replacement for "${swappingHabit.name}"`
                  : `Habit catalog (${catalogCandidates.length})`}
              </h3>
              {swappingHabit && (
                <button
                  type="button"
                  onClick={() => setSwappingHabitId(null)}
                  className="text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
                >
                  Cancel swap
                </button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search
                  className="w-4 h-4 text-[var(--ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search habits..."
                  aria-label="Search habit catalog"
                  className="calm-input w-full min-h-[42px] rounded-xl pl-10 pr-4 text-[13px]"
                />
              </div>

              <select
                aria-label="Filter catalog by pillar"
                value={pillarFilter}
                onChange={(e) => setPillarFilter(e.target.value as HabitPillar | 'All')}
                className="calm-input min-h-[42px] rounded-xl px-3.5 text-[13px] cursor-pointer"
              >
                <option value="All">All pillars</option>
                {HABIT_PILLARS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--elevated)] border border-[var(--border)] overflow-x-auto max-w-full shrink-0">
                {(['All', 1, 2, 3, 4] as const).map((t) => (
                  <button
                    key={String(t)}
                    type="button"
                    onClick={() => setTierFilter(t)}
                    className={`min-h-[32px] px-2.5 rounded-lg text-[12px] font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 active:scale-[0.97] ${
                      tierFilter === t
                        ? 'calm-btn-primary font-semibold'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {t === 'All' ? 'All' : formatDifficultyLabel(t)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {catalogCandidates.length === 0 ? (
            <p className="p-8 text-center text-[13px] text-[var(--ink-muted)]">
              No matching available habits for your current filter.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)] max-h-[460px] overflow-y-auto overscroll-contain-sheet">
              {catalogCandidates.map((h) => (
                <CatalogCard
                  key={h.id}
                  habit={h}
                  isSwapping={Boolean(swappingHabit)}
                  canAdd={!swappingHabit && assignedHabits.length < maxAllowed}
                  onUseSwap={handleUseSwap}
                  onAdd={onAddHabit}
                />
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
