import React, { memo, useDeferredValue, useMemo, useState } from 'react';
import { ArrowLeftRight, Plus, Search, Trash2, X } from 'lucide-react';
import { HABIT_PILLARS } from '../data/habitsCatalog';
import {
  addDays,
  calculateHabitEloGain,
  formatEloDisplay,
  getKFactor,
} from '../engine/eloEngine';
import type {
  DayHistoryEntry,
  EloHistoryPoint,
  Habit,
  HabitPillar,
  HabitTier,
  UserState,
} from '../types';
import { formatCompactTime, PillarBadge, WindowBadge } from './habitVisuals';

interface ProgressViewProps {
  state: UserState;
  habitMap: Map<string, Habit>;
  onSwapHabit: (oldId: string, newId: string) => void;
  onAddHabit: (habitId: string) => void;
  onRemoveHabit: (habitId: string) => void;
}

const EloChart = memo(function EloChart({
  points,
  currentElo,
}: {
  points: EloHistoryPoint[];
  currentElo: number;
}) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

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

  const activePoint =
    activeIdx !== null && chart.coords[activeIdx] ? chart.coords[activeIdx] : null;
  const lastCoord = chart.coords[chart.coords.length - 1];
  const firstCoord = chart.coords[0];

  return (
    <div className="relative w-full">
      {activePoint && (
        <div
          className="pointer-events-none absolute top-0 right-0 z-10 inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-[#17171C] px-3 py-1 text-[11px] shadow-md"
          role="status"
        >
          <span className="num text-[#A1A1AA]">{activePoint.date}</span>
          <span className="num font-semibold text-[#FAFAFA]">{activePoint.elo}</span>
          {activePoint.delta !== 0 && (
            <span
              className={`num font-semibold ${
                activePoint.delta > 0 ? 'text-[#10B981]' : 'text-[#F43F5E]'
              }`}
            >
              {activePoint.delta > 0 ? `+${activePoint.delta}` : activePoint.delta}
            </span>
          )}
        </div>
      )}

      <svg
        viewBox={`0 0 ${chart.width} ${chart.height}`}
        className="w-full h-auto block touch-pan-y select-none"
        role="img"
        aria-label={`Elo history chart ranging from ${chart.rawMin} to ${chart.rawMax}`}
        onPointerMove={handlePointerMove}
        onPointerDown={handlePointerMove}
        onPointerLeave={() => setActiveIdx(null)}
      >
        <defs>
          <linearGradient id="obsidianAreaFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0.01" />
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
                stroke="rgba(255,255,255,0.06)"
                strokeDasharray="4 4"
                strokeWidth="1"
              />
              <text
                x={chart.padLeft - 10}
                y={y + 4}
                textAnchor="end"
                fill="#A1A1AA"
                fontSize="11"
                fontFamily="JetBrains Mono, monospace"
              >
                {t}
              </text>
            </g>
          );
        })}

        {chart.coords.length > 1 && (
          <>
            <path d={chart.areaD} fill="url(#obsidianAreaFill)" />
            <path
              d={chart.lineD}
              fill="none"
              stroke="#10B981"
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
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
        )}

        {/* Latest point glow ring (pure SVG translucent halo, zero CSS filter blur) */}
        <circle
          cx={lastCoord.x}
          cy={lastCoord.y}
          r="9"
          fill="#10B981"
          fillOpacity="0.18"
        />
        <circle
          cx={lastCoord.x}
          cy={lastCoord.y}
          r="4.2"
          fill="#10B981"
          stroke="#111114"
          strokeWidth="2"
        />

        {activePoint && (
          <circle
            cx={activePoint.x}
            cy={activePoint.y}
            r="5"
            fill="#FAFAFA"
            stroke="#10B981"
            strokeWidth="2.5"
          />
        )}

        <text
          x={chart.padLeft}
          y={chart.height - 6}
          fill="#A1A1AA"
          fontSize="11"
          fontFamily="JetBrains Mono, monospace"
        >
          {firstCoord?.date}
        </text>
        <text
          x={chart.width - chart.padRight}
          y={chart.height - 6}
          textAnchor="end"
          fill="#A1A1AA"
          fontSize="11"
          fontFamily="JetBrains Mono, monospace"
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
          <h2 className="text-[14px] font-semibold text-[#FAFAFA]">
            30-day consistency
          </h2>
          {selectedDay ? (
            <span className="num text-[11px] font-medium text-[#FAFAFA] bg-[#17171C] border border-white/[0.08] px-2.5 py-0.5 rounded-full">
              {selectedDay.label}
            </span>
          ) : (
            <span className="num text-[12px] text-[#71717A]">{history.length} logged</span>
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
                ? 'bg-[#10B981] border-[#10B981]'
                : entry?.outcome === 'freeze'
                ? 'bg-[#38BDF8] border-[#38BDF8]'
                : entry?.outcome === 'missed'
                ? 'bg-[#F43F5E] border-[#F43F5E]'
                : entry?.outcome === 'warmup'
                ? 'bg-[#38BDF8]/20 border-[#38BDF8]/45'
                : 'bg-[#1C1C22] border-white/[0.04]';
            const statusText = entry
              ? entry.outcome === 'consistent'
                ? 'Consistent'
                : entry.outcome === 'freeze'
                ? 'Freeze Used'
                : entry.outcome === 'warmup'
                ? 'Warmup'
                : 'Missed'
              : 'Empty';
            const label = `${date}: ${statusText}`;
            const isSelected = selectedDay?.date === date;

            return (
              <button
                key={date}
                type="button"
                role="listitem"
                title={label}
                aria-label={label}
                onClick={() => setSelectedDay({ date, label })}
                onMouseEnter={() => setSelectedDay({ date, label })}
                onMouseLeave={() => setSelectedDay(null)}
                className={`aspect-square rounded-[6px] border transition-transform duration-150 cursor-pointer active:scale-[0.92] ${tileClass} ${
                  isSelected ? 'ring-2 ring-white/80 scale-[1.06]' : ''
                }`}
              />
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-white/[0.06]">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#10B981]/12 border border-[#10B981]/20 text-[11px] font-medium text-[#34D399]">
          <span className="w-2 h-2 rounded-full bg-[#10B981]" aria-hidden="true" />
          Consistent <span className="num font-semibold">{consistentCount}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#38BDF8]/12 border border-[#38BDF8]/20 text-[11px] font-medium text-[#7DD3FC]">
          <span className="w-2 h-2 rounded-full bg-[#38BDF8]" aria-hidden="true" />
          Freeze <span className="num font-semibold">{freezeCount}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F43F5E]/12 border border-[#F43F5E]/20 text-[11px] font-medium text-[#FB7185]">
          <span className="w-2 h-2 rounded-full bg-[#F43F5E]" aria-hidden="true" />
          Missed <span className="num font-semibold">{missedCount}</span>
        </span>
      </div>
    </div>
  );
});

interface CatalogCardProps {
  habit: Habit;
  predictedGain: number;
  isSwapping: boolean;
  canAdd: boolean;
  onUseSwap: (habitId: string) => void;
  onAdd: (habitId: string) => void;
}

const CatalogCard = memo(function CatalogCard({
  habit,
  predictedGain,
  isSwapping,
  canAdd,
  onUseSwap,
  onAdd,
}: CatalogCardProps) {
  return (
    <li className="catalog-row-virtual px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#17171C]/60 transition-colors duration-150">
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <PillarBadge pillar={habit.pillar} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold text-[#FAFAFA] leading-snug">
            {habit.name}
          </p>
          <p className="text-[12px] text-[#A1A1AA] mt-0.5 leading-snug line-clamp-1">
            {habit.actionSpec}
          </p>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1.5 text-[11px] text-[#A1A1AA]">
            <span className="num">
              T{habit.tier} {habit.tierLabel}
            </span>
            <span aria-hidden="true" className="text-[#3F3F46]">·</span>
            <span className="num">{formatCompactTime(habit.timeNeeded)}</span>
            <span aria-hidden="true" className="text-[#3F3F46]">·</span>
            <span
              className={`num font-semibold ${
                predictedGain === 0 ? 'text-[#71717A]' : 'text-[#10B981]'
              }`}
            >
              +{predictedGain} Elo
            </span>
            <WindowBadge window={habit.timeWindow} />
          </div>
        </div>
      </div>

      <div className="shrink-0">
        {isSwapping ? (
          <button
            type="button"
            onClick={() => onUseSwap(habit.id)}
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#FAFAFA] hover:bg-[#E4E4E7] active:scale-[0.97] text-[#09090B] text-[12px] font-semibold transition-ui cursor-pointer whitespace-nowrap"
          >
            Use habit
          </button>
        ) : canAdd ? (
          <button
            type="button"
            onClick={() => onAdd(habit.id)}
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-white/[0.1] bg-[#17171C] hover:bg-[#1C1C22] active:scale-[0.97] text-[#FAFAFA] text-[12px] font-medium flex items-center gap-1 transition-ui cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        ) : (
          <span className="text-[12px] text-[#71717A]">Full</span>
        )}
      </div>
    </li>
  );
});

export function ProgressView({
  state,
  habitMap,
  onSwapHabit,
  onAddHabit,
  onRemoveHabit,
}: ProgressViewProps) {
  const [swappingHabitId, setSwappingHabitId] = useState<string | null>(null);
  const [pillarFilter, setPillarFilter] = useState<HabitPillar | 'All'>('All');
  const [tierFilter, setTierFilter] = useState<HabitTier | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearch = useDeferredValue(searchQuery);

  const kFactor = getKFactor(state.honor, state.daysElapsed);
  const assignedSet = useMemo(() => new Set(state.assignedHabitIds), [state.assignedHabitIds]);

  const assignedHabits = useMemo(
    () =>
      state.assignedHabitIds
        .map((id) => habitMap.get(id))
        .filter((h): h is Habit => Boolean(h)),
    [state.assignedHabitIds, habitMap]
  );

  const anchorDate =
    state.history.length > 0
      ? state.history[state.history.length - 1].date
      : state.today.date;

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

  const honorTone =
    state.honor >= 80
      ? 'text-[#10B981]'
      : state.honor >= 60
      ? 'text-[#F59E0B]'
      : 'text-[#F43F5E]';

  return (
    <div className="space-y-5 animate-panel-in">
      <div className="flex items-baseline justify-between gap-2 px-0.5">
        <h1 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-[#FAFAFA]">
          Progress & Catalog
        </h1>
        <span className="num text-[12px] text-[#71717A]">
          Start {state.startingElo} → Now {Math.round(state.elo)}
        </span>
      </div>

      {/* 4 Sleek Mini Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="obsidian-card rounded-2xl p-4">
          <div className="text-[12px] font-medium text-[#A1A1AA]">Current Elo</div>
          <div className="num text-[26px] font-semibold tracking-[-0.03em] text-[#FAFAFA] mt-1 leading-none">
            {formatEloDisplay(state.elo, state.daysElapsed)}
          </div>
        </div>
        <div className="obsidian-card rounded-2xl p-4">
          <div className="text-[12px] font-medium text-[#A1A1AA]">Best Streak</div>
          <div className="num text-[26px] font-semibold tracking-[-0.03em] text-[#FAFAFA] mt-1 leading-none">
            {state.longestStreak}d
          </div>
        </div>
        <div className="obsidian-card rounded-2xl p-4">
          <div className="text-[12px] font-medium text-[#A1A1AA]">Honor</div>
          <div className={`num text-[26px] font-semibold tracking-[-0.03em] mt-1 leading-none ${honorTone}`}>
            {state.honor}
          </div>
        </div>
        <div className="obsidian-card rounded-2xl p-4">
          <div className="text-[12px] font-medium text-[#A1A1AA]">Catalog Size</div>
          <div className="num text-[26px] font-semibold tracking-[-0.03em] text-[#FAFAFA] mt-1 leading-none">
            {state.catalog.length}
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-7 obsidian-card rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="text-[14px] font-semibold text-[#FAFAFA]">Elo history</h2>
            <span className="text-[11px] text-[#71717A]">Touch or hover to inspect</span>
          </div>
          <EloChart points={state.eloSeries} currentElo={Math.round(state.elo)} />
        </section>

        <section className="lg:col-span-5 obsidian-card rounded-2xl p-4 sm:p-5">
          <HeatmapGrid history={state.history} anchorDate={anchorDate} />
        </section>
      </div>

      {/* Recent Activity Timeline */}
      {recentHistory.length > 0 && (
        <section className="obsidian-card rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-white/[0.06]">
            <h2 className="text-[14px] font-semibold text-[#FAFAFA]">Recent activity</h2>
          </div>
          <ul className="divide-y divide-white/[0.06]">
            {recentHistory.map((h) => {
              const badge =
                h.outcome === 'consistent'
                  ? {
                      text: 'Consistent',
                      classes: 'bg-[#10B981]/12 border-[#10B981]/25 text-[#34D399]',
                    }
                  : h.outcome === 'freeze'
                  ? {
                      text: 'Freeze Used',
                      classes: 'bg-[#38BDF8]/12 border-[#38BDF8]/25 text-[#38BDF8]',
                    }
                  : h.outcome === 'warmup'
                  ? {
                      text: 'Day 0 Warmup',
                      classes: 'bg-white/[0.06] border-white/[0.1] text-[#D4D4D8]',
                    }
                  : {
                      text: 'Missed',
                      classes: 'bg-[#F43F5E]/12 border-[#F43F5E]/25 text-[#FB7185]',
                    };
              return (
                <li
                  key={h.date}
                  className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-[12px]"
                >
                  <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                    <span className="num text-[#A1A1AA] shrink-0">{h.date}</span>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold leading-none whitespace-nowrap ${badge.classes}`}
                    >
                      {badge.text}
                    </span>
                    {h.freezeAwarded && (
                      <span className="text-[#38BDF8] font-medium whitespace-nowrap">
                        +1 Freeze earned
                      </span>
                    )}
                  </div>
                  <div className="num text-right shrink-0 flex items-center gap-3">
                    <span
                      className={`font-semibold ${
                        h.eloDelta > 0
                          ? 'text-[#10B981]'
                          : h.eloDelta < 0
                          ? 'text-[#F43F5E]'
                          : 'text-[#71717A]'
                      }`}
                    >
                      {h.eloDelta > 0 ? `+${h.eloDelta}` : h.eloDelta}
                    </span>
                    <span className="text-[#FAFAFA] font-medium">{h.eloEnd}</span>
                    <span className="text-[#71717A] hidden sm:inline">H:{h.honorEnd}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Manage My Habits */}
      <section className="space-y-3.5">
        <div className="flex items-baseline justify-between gap-2 px-0.5">
          <h2 className="text-[15px] font-semibold text-[#FAFAFA]">
            Active plan (<span className="num">{assignedHabits.length}</span>/5)
          </h2>
          <span className="text-[12px] text-[#71717A]">Min 3, max 5 habits</span>
        </div>

        <ul className="obsidian-card rounded-2xl divide-y divide-white/[0.06] overflow-hidden">
          {assignedHabits.map((h) => {
            const isSwapping = swappingHabitId === h.id;
            const predicted = calculateHabitEloGain(state.elo, h.habitElo, kFactor);
            return (
              <li
                key={h.id}
                className={`px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 transition-colors duration-150 ${
                  isSwapping ? 'bg-[#10B981]/[0.08]' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <PillarBadge pillar={h.pillar} size="sm" />
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-[#FAFAFA] leading-snug">
                      {h.name}
                    </p>
                    <p className="text-[12px] text-[#A1A1AA] mt-0.5 flex flex-wrap items-center gap-x-2">
                      <span className="num">T{h.tier} {h.tierLabel}</span>
                      <span aria-hidden="true" className="text-[#3F3F46]">·</span>
                      <span className="num">{formatCompactTime(h.timeNeeded)}</span>
                      <span aria-hidden="true" className="text-[#3F3F46]">·</span>
                      <span className={predicted === 0 ? 'num text-[#71717A]' : 'num font-semibold text-[#10B981]'}>
                        +{predicted} Elo
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSwappingHabitId(isSwapping ? null : h.id)}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border text-[12px] font-medium flex items-center gap-1.5 transition-ui active:scale-[0.97] cursor-pointer whitespace-nowrap ${
                      isSwapping
                        ? 'border-[#FAFAFA] bg-[#FAFAFA] text-[#09090B] font-semibold'
                        : 'border-white/[0.08] bg-[#17171C] text-[#FAFAFA] hover:bg-[#1C1C22]'
                    }`}
                  >
                    {isSwapping ? (
                      <X className="w-3.5 h-3.5" />
                    ) : (
                      <ArrowLeftRight className="w-3.5 h-3.5 text-[#A1A1AA]" />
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
                      className="min-h-[40px] min-w-[40px] rounded-xl border border-white/[0.08] bg-[#17171C] text-[#71717A] hover:text-[#F43F5E] hover:border-[#F43F5E]/35 active:scale-[0.97] flex items-center justify-center transition-ui cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        {/* Catalog browser / swap target */}
        <div className="obsidian-card rounded-2xl overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-white/[0.06] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[14px] font-semibold text-[#FAFAFA]">
                {swappingHabit
                  ? `Choose replacement for "${swappingHabit.name}"`
                  : `Habit catalog (${catalogCandidates.length})`}
              </h3>
              {swappingHabit && (
                <button
                  type="button"
                  onClick={() => setSwappingHabitId(null)}
                  className="text-[12px] font-medium text-[#A1A1AA] hover:text-[#FAFAFA] cursor-pointer"
                >
                  Cancel swap
                </button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search
                  className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search habits..."
                  aria-label="Search habit catalog"
                  className="w-full min-h-[42px] rounded-xl border border-white/[0.08] bg-[#17171C] pl-10 pr-4 text-[13px] text-[#FAFAFA] placeholder-[#71717A] focus:outline-none focus:border-white/[0.24] transition-colors duration-150"
                />
              </div>

              <select
                aria-label="Filter catalog by pillar"
                value={pillarFilter}
                onChange={(e) => setPillarFilter(e.target.value as HabitPillar | 'All')}
                className="min-h-[42px] rounded-xl border border-white/[0.08] bg-[#17171C] px-3.5 text-[13px] text-[#FAFAFA] focus:outline-none focus:border-white/[0.24] cursor-pointer"
              >
                <option value="All">All pillars</option>
                {HABIT_PILLARS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1 p-1 rounded-xl bg-[#17171C] border border-white/[0.08] shrink-0">
                {(['All', 1, 2, 3, 4] as const).map((t) => (
                  <button
                    key={String(t)}
                    type="button"
                    onClick={() => setTierFilter(t)}
                    className={`min-h-[32px] px-2.5 rounded-lg text-[12px] font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap active:scale-[0.97] ${
                      tierFilter === t
                        ? 'bg-[#FAFAFA] text-[#09090B] font-semibold'
                        : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                    }`}
                  >
                    {t === 'All' ? 'All' : `T${t}`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {catalogCandidates.length === 0 ? (
            <p className="p-8 text-center text-[13px] text-[#71717A]">
              No matching available habits for your current filter.
            </p>
          ) : (
            <ul className="divide-y divide-white/[0.06] max-h-[460px] overflow-y-auto overscroll-contain-sheet">
              {catalogCandidates.map((h) => (
                <CatalogCard
                  key={h.id}
                  habit={h}
                  predictedGain={calculateHabitEloGain(state.elo, h.habitElo, kFactor)}
                  isSwapping={Boolean(swappingHabit)}
                  canAdd={!swappingHabit && assignedHabits.length < 5}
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
