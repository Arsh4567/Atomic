import { useMemo, useState } from 'react';
import { ArrowLeftRight, Plus, Trash2, X } from 'lucide-react';
import { HABIT_PILLARS } from '../data/habitsCatalog';
import { addDays, calculateHabitEloGain, formatEloDisplay, getKFactor } from '../engine/eloEngine';
import type { DayHistoryEntry, Habit, HabitPillar, HabitTier, UserState } from '../types';

interface ProgressViewProps {
  state: UserState;
  onSwapHabit: (oldId: string, newId: string) => void;
  onAddHabit: (habitId: string) => void;
  onRemoveHabit: (habitId: string) => void;
}

function EloLineChart({ points, currentElo }: { points: { date: string; elo: number }[]; currentElo: number }) {
  const series = useMemo(() => {
    const combined = [...points];
    const last = combined[combined.length - 1];
    if (!last || last.elo !== currentElo) {
      combined.push({ date: 'Now', elo: currentElo });
    }
    return combined;
  }, [points, currentElo]);

  const width = 640;
  const height = 180;
  const padLeft = 44;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 26;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const elos = series.map((p) => p.elo);
  const rawMin = Math.min(...elos);
  const rawMax = Math.max(...elos);
  const span = Math.max(40, rawMax - rawMin);
  const minVal = Math.floor((rawMin - span * 0.15) / 10) * 10;
  const maxVal = Math.ceil((rawMax + span * 0.15) / 10) * 10;
  const range = Math.max(10, maxVal - minVal);

  const getX = (i: number) =>
    series.length <= 1 ? padLeft + innerW / 2 : padLeft + (i / (series.length - 1)) * innerW;
  const getY = (val: number) => padTop + innerH - ((val - minVal) / range) * innerH;

  const pathD = series
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(p.elo).toFixed(1)}`)
    .join(' ');

  const ticks = [maxVal, Math.round((maxVal + minVal) / 2), minVal];
  const lastPoint = series[series.length - 1];

  return (
    <div className="w-full overflow-hidden">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto block"
        role="img"
        aria-label={`Elo history chart ranging from ${rawMin} to ${rawMax}`}
      >
        {ticks.map((t) => {
          const y = getY(t);
          return (
            <g key={t}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="#1E293B"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fill="#64748B"
                fontSize="11"
                fontFamily="JetBrains Mono, monospace"
              >
                {t}
              </text>
            </g>
          );
        })}

        {series.length > 1 && (
          <path
            d={pathD}
            fill="none"
            stroke="#3B82F6"
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}

        {series.map((p, i) => {
          const isLast = i === series.length - 1;
          return (
            <circle
              key={`${p.date}-${i}`}
              cx={getX(i)}
              cy={getY(p.elo)}
              r={isLast ? 4 : 2.5}
              fill={isLast ? '#3B82F6' : '#0B0F17'}
              stroke="#3B82F6"
              strokeWidth="1.5"
            />
          );
        })}

        <text
          x={padLeft}
          y={height - 6}
          fill="#64748B"
          fontSize="10"
          fontFamily="JetBrains Mono, monospace"
        >
          {series[0]?.date}
        </text>
        <text
          x={width - padRight}
          y={height - 6}
          textAnchor="end"
          fill="#64748B"
          fontSize="10"
          fontFamily="JetBrains Mono, monospace"
        >
          {lastPoint?.date}
        </text>
      </svg>
    </div>
  );
}

export function ProgressView({ state, onSwapHabit, onAddHabit, onRemoveHabit }: ProgressViewProps) {
  const [swappingHabitId, setSwappingHabitId] = useState<string | null>(null);
  const [pillarFilter, setPillarFilter] = useState<HabitPillar | 'All'>('All');
  const [tierFilter, setTierFilter] = useState<HabitTier | 'All'>('All');

  const kFactor = getKFactor(state.honor, state.daysElapsed);
  const assignedSet = useMemo(() => new Set(state.assignedHabitIds), [state.assignedHabitIds]);

  const assignedHabits = state.assignedHabitIds
    .map((id) => state.catalog.find((h) => h.id === id))
    .filter((h): h is Habit => Boolean(h));

  // Build 30-day calendar window ending on the most recent history day or today
  const historyByDate = useMemo(() => {
    const map = new Map<string, DayHistoryEntry>();
    for (const entry of state.history) {
      map.set(entry.date, entry);
    }
    return map;
  }, [state.history]);

  const heatmapDays = useMemo(() => {
    const anchorDate = state.history.length > 0
      ? state.history[state.history.length - 1].date
      : state.today.date;
    const days: { date: string; entry: DayHistoryEntry | undefined }[] = [];
    for (let i = 29; i >= 0; i--) {
      const date = addDays(anchorDate, -i);
      days.push({ date, entry: historyByDate.get(date) });
    }
    return days;
  }, [state.history, state.today.date, historyByDate]);

  const consistentCount = heatmapDays.filter((d) => d.entry?.outcome === 'consistent').length;
  const freezeCount = heatmapDays.filter((d) => d.entry?.outcome === 'freeze').length;
  const missedCount = heatmapDays.filter((d) => d.entry?.outcome === 'missed').length;

  const catalogCandidates = useMemo(() => {
    return state.catalog.filter((h) => {
      if (assignedSet.has(h.id)) return false;
      if (pillarFilter !== 'All' && h.pillar !== pillarFilter) return false;
      if (tierFilter !== 'All' && h.tier !== tierFilter) return false;
      return true;
    });
  }, [state.catalog, assignedSet, pillarFilter, tierFilter]);

  const swappingHabit = swappingHabitId
    ? state.catalog.find((h) => h.id === swappingHabitId) ?? null
    : null;

  const recentHistory = [...state.history].reverse().slice(0, 7);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-xl font-bold tracking-tight text-white">Progress & Catalog</h1>
        <p className="text-xs text-[#94A3B8]">
          Elo <span className="num text-[#F1F5F9]">{formatEloDisplay(state.elo, state.daysElapsed)}</span>
          <span aria-hidden="true"> · </span>
          Best streak <span className="num text-[#F1F5F9]">{state.longestStreak}d</span>
          <span aria-hidden="true"> · </span>
          Catalog <span className="num text-[#F1F5F9]">{state.catalog.length}</span> habits
        </p>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 border border-[#1E293B] rounded-xl bg-[#131A26] p-4 sm:p-5">
          <div className="flex items-baseline justify-between gap-2 mb-3">
            <h2 className="text-sm font-semibold text-[#F1F5F9]">Elo history</h2>
            <span className="num text-xs text-[#94A3B8]">
              Start {state.startingElo} → Now {Math.round(state.elo)}
            </span>
          </div>
          <EloLineChart points={state.eloSeries} currentElo={Math.round(state.elo)} />
        </section>

        <section className="lg:col-span-5 border border-[#1E293B] rounded-xl bg-[#131A26] p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-baseline justify-between gap-2 mb-3">
              <h2 className="text-sm font-semibold text-[#F1F5F9]">30-day consistency</h2>
              <span className="num text-xs text-[#94A3B8]">{state.history.length} logged</span>
            </div>

            <div className="grid grid-cols-10 gap-1.5" role="list" aria-label="30-day consistency heatmap">
              {heatmapDays.map(({ date, entry }) => {
                const bg =
                  entry?.outcome === 'consistent'
                    ? 'bg-[#22C55E] border-[#22C55E]'
                    : entry?.outcome === 'freeze'
                    ? 'bg-[#3B82F6] border-[#3B82F6]'
                    : entry?.outcome === 'missed'
                    ? 'bg-[#EF4444] border-[#EF4444]'
                    : entry?.outcome === 'warmup'
                    ? 'bg-[#1E293B] border-[#3B82F6]/50'
                    : 'bg-[#0B0F17] border-[#1E293B]';
                const label = entry
                  ? `${date}: ${
                      entry.outcome === 'consistent'
                        ? 'Consistent'
                        : entry.outcome === 'freeze'
                        ? 'Freeze used'
                        : entry.outcome === 'warmup'
                        ? 'Day 0 Warmup'
                        : 'Missed'
                    }`
                  : `${date}: No record`;
                return (
                  <div
                    key={date}
                    role="listitem"
                    title={label}
                    aria-label={label}
                    className={`aspect-square rounded-[4px] border ${bg}`}
                  />
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#94A3B8] pt-2 border-t border-[#1E293B]">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-[#22C55E] inline-block" aria-hidden="true" />
              Consistent <span className="num text-[#E2E8F0]">{consistentCount}</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-[#3B82F6] inline-block" aria-hidden="true" />
              Freeze <span className="num text-[#E2E8F0]">{freezeCount}</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-[#EF4444] inline-block" aria-hidden="true" />
              Missed <span className="num text-[#E2E8F0]">{missedCount}</span>
            </span>
          </div>
        </section>
      </div>

      {/* Recent Rollover Log */}
      {recentHistory.length > 0 && (
        <section className="border border-[#1E293B] rounded-xl bg-[#131A26] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#1E293B]">
            <h2 className="text-sm font-semibold text-[#F1F5F9]">Recent days</h2>
          </div>
          <ul className="divide-y divide-[#1E293B]">
            {recentHistory.map((h) => {
              const statusText =
                h.outcome === 'consistent'
                  ? 'Consistent'
                  : h.outcome === 'freeze'
                  ? 'Freeze Used'
                  : h.outcome === 'warmup'
                  ? 'Day 0 Warmup'
                  : 'Missed';
              const statusColor =
                h.outcome === 'consistent'
                  ? 'text-[#22C55E]'
                  : h.outcome === 'freeze'
                  ? 'text-[#3B82F6]'
                  : h.outcome === 'warmup'
                  ? 'text-[#60A5FA]'
                  : 'text-[#EF4444]';
              return (
                <li
                  key={h.date}
                  className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="num text-[#94A3B8] shrink-0">{h.date}</span>
                    <span className={`font-medium shrink-0 ${statusColor}`}>{statusText}</span>
                    {h.freezeAwarded && (
                      <span className="text-[#3B82F6] truncate">+1 Freeze earned</span>
                    )}
                  </div>
                  <div className="num text-right shrink-0 flex items-center gap-3">
                    <span className={h.eloDelta > 0 ? 'text-[#22C55E]' : 'text-[#64748B]'}>
                      {h.eloDelta > 0 ? `+${h.eloDelta}` : h.eloDelta}
                    </span>
                    <span className="text-[#CBD5E1]">{h.eloEnd}</span>
                    <span className="text-[#64748B]">H:{h.honorEnd}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Manage My Habits */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#F1F5F9]">
            Manage my habits (<span className="num">{assignedHabits.length}</span>/5)
          </h2>
          <span className="text-xs text-[#94A3B8]">Min 3, max 5 active</span>
        </div>

        <ul className="divide-y divide-[#1E293B] border border-[#1E293B] rounded-xl bg-[#131A26] overflow-hidden">
          {assignedHabits.map((h) => {
            const isSwapping = swappingHabitId === h.id;
            const predicted = calculateHabitEloGain(state.elo, h.habitElo, kFactor);
            return (
              <li
                key={h.id}
                className={`px-4 py-3 flex items-center justify-between gap-3 ${
                  isSwapping ? 'bg-[#3B82F6]/10' : ''
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#F1F5F9] truncate">{h.name}</p>
                  <p className="text-xs text-[#94A3B8] mt-0.5 truncate">
                    <span className="num text-[#CBD5E1]">T{h.tier}</span> {h.tierLabel}
                    <span aria-hidden="true"> · </span>
                    <span className="num">{h.habitElo}</span>
                    <span aria-hidden="true"> · </span>
                    <span className={predicted === 0 ? 'num text-[#64748B]' : 'num text-[#3B82F6]'}>
                      +{predicted} Elo
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span>{h.pillar}</span>
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSwappingHabitId(isSwapping ? null : h.id)}
                    className={`min-h-[40px] px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      isSwapping
                        ? 'border-[#3B82F6] bg-[#3B82F6] text-white'
                        : 'border-[#1E293B] bg-[#0B0F17] text-[#CBD5E1] hover:bg-[#182130]'
                    }`}
                  >
                    {isSwapping ? <X className="w-3.5 h-3.5" /> : <ArrowLeftRight className="w-3.5 h-3.5" />}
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
                      className="min-h-[40px] min-w-[40px] rounded-lg border border-[#1E293B] bg-[#0B0F17] text-[#64748B] hover:text-[#EF4444] hover:border-[#EF4444]/40 flex items-center justify-center transition-colors cursor-pointer"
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
        <div className="border border-[#1E293B] rounded-xl bg-[#131A26] overflow-hidden">
          <div className="p-4 border-b border-[#1E293B] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#F1F5F9]">
                {swappingHabit
                  ? `Select replacement for "${swappingHabit.name}"`
                  : 'Habit catalog'}
              </h3>
              {swappingHabit && (
                <button
                  type="button"
                  onClick={() => setSwappingHabitId(null)}
                  className="text-xs text-[#94A3B8] hover:text-white cursor-pointer"
                >
                  Cancel swap
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Filter catalog by pillar"
                value={pillarFilter}
                onChange={(e) => setPillarFilter(e.target.value as HabitPillar | 'All')}
                className="min-h-[40px] rounded-lg border border-[#1E293B] bg-[#0B0F17] px-3 text-xs text-[#E2E8F0] focus:outline-none focus:border-[#3B82F6]"
              >
                <option value="All">All pillars</option>
                {HABIT_PILLARS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>

              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0B0F17] border border-[#1E293B]">
                {(['All', 1, 2, 3, 4] as const).map((t) => (
                  <button
                    key={String(t)}
                    type="button"
                    onClick={() => setTierFilter(t)}
                    className={`min-h-[30px] px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      tierFilter === t
                        ? 'bg-[#3B82F6] text-white'
                        : 'text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    {t === 'All' ? 'All' : `T${t}`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {catalogCandidates.length === 0 ? (
            <p className="p-6 text-center text-xs text-[#64748B]">
              No matching available habits for the current filter.
            </p>
          ) : (
            <ul className="divide-y divide-[#1E293B] max-h-[420px] overflow-y-auto">
              {catalogCandidates.map((h) => {
                const predicted = calculateHabitEloGain(state.elo, h.habitElo, kFactor);
                const canAdd = !swappingHabit && assignedHabits.length < 5;
                return (
                  <li key={h.id} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#F1F5F9] truncate">{h.name}</p>
                      <p className="text-xs text-[#94A3B8] mt-0.5 truncate">
                        <span className="num text-[#CBD5E1]">T{h.tier}</span> {h.tierLabel}
                        <span aria-hidden="true"> · </span>
                        <span className="num">{h.habitElo}</span>
                        <span aria-hidden="true"> · </span>
                        <span className={predicted === 0 ? 'num text-[#64748B]' : 'num text-[#3B82F6]'}>
                          +{predicted} Elo
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>{h.timeNeeded}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{h.pillar}</span>
                      </p>
                    </div>

                    <div className="shrink-0">
                      {swappingHabit ? (
                        <button
                          type="button"
                          onClick={() => {
                            onSwapHabit(swappingHabit.id, h.id);
                            setSwappingHabitId(null);
                          }}
                          className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Use habit
                        </button>
                      ) : canAdd ? (
                        <button
                          type="button"
                          onClick={() => onAddHabit(h.id)}
                          className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#1E293B] bg-[#0B0F17] hover:bg-[#182130] text-[#CBD5E1] text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Add
                        </button>
                      ) : (
                        <span className="text-xs text-[#64748B]">Full</span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
