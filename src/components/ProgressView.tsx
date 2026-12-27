import { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Clock, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
import { CURATED_HABIT_PACKS, HABIT_PILLARS } from '../data/habitsCatalog';
import { MAX_ACTIVE_HABITS } from '../engine/eloEngine';
import { canAccess, GUEST_MAX_ACTIVE_HABITS, type AuthRole } from '../services/permissions';
import type { Habit, HabitPillar, UserState } from '../types';
import { HabitIcon } from './habitVisuals';
import { FeatureGate } from './ui/FeatureGate';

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

export const ProgressView = memo(function ProgressView({
  state,
  habitMap,
  role = 'member',
  onSignIn = () => {},
  onAddHabit,
  onRemoveHabit,
  onApplyHabitPack,
}: ProgressViewProps) {
  const [query, setQuery] = useState('');
  const [selectedPillar, setSelectedPillar] = useState<HabitPillar | 'All'>('All');
  const [showAll, setShowAll] = useState(false);
  const [appliedPackId, setAppliedPackId] = useState<string | null>(null);
  const deferredQuery = useDeferredValue(query.trim().toLowerCase());

  const maxHabits = canAccess(role, 'full_plan_edit') ? MAX_ACTIVE_HABITS : GUEST_MAX_ACTIVE_HABITS;
  const activeSet = useMemo(() => new Set(state.assignedHabitIds), [state.assignedHabitIds]);

  const activeHabits = useMemo(() => {
    return state.assignedHabitIds
      .map((id) => habitMap.get(id))
      .filter((h): h is Habit => Boolean(h));
  }, [state.assignedHabitIds, habitMap]);

  const filteredCatalog = useMemo(() => {
    return state.catalog.filter((h) => {
      if (selectedPillar !== 'All' && h.pillar !== selectedPillar) return false;
      if (!deferredQuery) return true;
      return (
        h.name.toLowerCase().includes(deferredQuery) ||
        h.actionSpec.toLowerCase().includes(deferredQuery) ||
        h.pillar.toLowerCase().includes(deferredQuery)
      );
    });
  }, [state.catalog, selectedPillar, deferredQuery]);

  const visibleCatalog = showAll ? filteredCatalog : filteredCatalog.slice(0, 30);
  const isFull = state.assignedHabitIds.length >= maxHabits;

  const packTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (packTimerRef.current !== null) window.clearTimeout(packTimerRef.current);
    };
  }, []);

  const handleApplyPack = (packId: string, habitIds: string[]) => {
    if (!onApplyHabitPack) return;
    const capped = habitIds.slice(0, maxHabits);
    onApplyHabitPack(capped);
    setAppliedPackId(packId);
    if (packTimerRef.current !== null) window.clearTimeout(packTimerRef.current);
    packTimerRef.current = window.setTimeout(() => {
      setAppliedPackId((cur) => (cur === packId ? null : cur));
      packTimerRef.current = null;
    }, 2000);
  };

  return (
    <div className="space-y-6 animate-panel-in">
      <header className="pt-1">
        <h1 className="text-[24px] sm:text-[26px] font-semibold tracking-[-0.03em] text-[var(--ink)]">
          Manage Habits
        </h1>
        <p className="text-[13px] text-[var(--ink-secondary)] mt-0.5">
          Keep your daily list small and realistic ({state.assignedHabitIds.length} of {maxHabits} active).
        </p>
      </header>

      {!canAccess(role, 'full_plan_edit') && (
        <FeatureGate permission="full_plan_edit" onSignIn={onSignIn} compact />
      )}

      {/* 1-Tap Student Starter Packs */}
      {CURATED_HABIT_PACKS.length > 0 && onApplyHabitPack && (
        <section className="space-y-2.5">
          <div className="flex items-center gap-1.5 px-0.5">
            <Sparkles className="w-3.5 h-3.5 text-[var(--sage-strong)]" aria-hidden="true" />
            <h2 className="text-[13px] font-semibold text-[var(--ink-secondary)]">
              1-Tap Starter Packs
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {CURATED_HABIT_PACKS.map((pack) => {
              const isJustApplied = appliedPackId === pack.id;
              return (
                <div
                  key={pack.id}
                  className="calm-card rounded-2xl p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold text-[var(--ink)] leading-snug">
                      {pack.title}
                    </p>
                    <p className="text-[11.5px] text-[var(--ink-muted)] mt-0.5 line-clamp-2">
                      {pack.subtitle}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleApplyPack(pack.id, pack.habitIds)}
                    className={`min-h-[32px] px-3 rounded-xl text-[12px] font-semibold shrink-0 cursor-pointer transition-ui ${
                      isJustApplied ? 'calm-btn-secondary text-[var(--sage-strong)]' : 'calm-btn-primary'
                    }`}
                  >
                    {isJustApplied ? 'Loaded!' : 'Use pack'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Active Daily Habits */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-[13px] font-semibold text-[var(--ink-secondary)]">
            Your active habits
          </h2>
          {activeHabits.length <= 3 && (
            <span className="text-[11.5px] text-[var(--ink-muted)]">
              Minimum 3 active habits
            </span>
          )}
        </div>
        <div className="space-y-2">
          {activeHabits.map((h) => (
            <div
              key={h.id}
              className="calm-card rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <HabitIcon habit={h} size="sm" />
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-[var(--ink)] truncate">{h.name}</p>
                  <p className="text-[12px] text-[var(--ink-secondary)] truncate mt-0.5">
                    {h.actionSpec}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onRemoveHabit(h.id)}
                disabled={activeHabits.length <= 3}
                title={activeHabits.length <= 3 ? 'Keep at least 3 active habits' : `Remove ${h.name}`}
                aria-label={`Remove ${h.name}`}
                className="min-h-[34px] px-2.5 rounded-xl calm-btn-secondary text-[12px] font-medium text-[var(--terracotta)] inline-flex items-center gap-1 shrink-0 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Browse Habit Library */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <h2 className="text-[13px] font-semibold text-[var(--ink-secondary)] px-0.5">
            Habit library ({filteredCatalog.length})
          </h2>

          <div className="relative w-full sm:w-64">
            <Search
              className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setShowAll(false);
              }}
              placeholder="Search 100 habits..."
              className="calm-input w-full min-h-[38px] rounded-xl pl-9 pr-3 text-[13px]"
            />
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sidebar-scroll">
          {(['All', ...HABIT_PILLARS] as const).map((pillar) => {
            const active = selectedPillar === pillar;
            return (
              <button
                key={pillar}
                type="button"
                onClick={() => {
                  setSelectedPillar(pillar);
                  setShowAll(false);
                }}
                className={`min-h-[32px] px-3 rounded-full text-[12px] font-medium border whitespace-nowrap transition-ui cursor-pointer ${
                  active
                    ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] border-transparent'
                    : 'bg-[var(--surface)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                }`}
              >
                {pillar}
              </button>
            );
          })}
        </div>

        {/* Library List */}
        <div className="space-y-2">
          {visibleCatalog.map((h) => {
            const alreadyAdded = activeSet.has(h.id);
            return (
              <div
                key={h.id}
                className="calm-card rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3 catalog-row-virtual"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <HabitIcon habit={h} size="md" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-[14px] font-semibold text-[var(--ink)]">{h.name}</p>
                      <span className="inline-flex items-center gap-1 text-[11px] text-[var(--ink-muted)] num">
                        <Clock className="w-3 h-3" />
                        {h.timeNeeded || '5 min'}
                      </span>
                    </div>
                    <p className="text-[12.5px] text-[var(--ink-secondary)] mt-0.5 line-clamp-2">
                      {h.actionSpec}
                    </p>
                  </div>
                </div>

                {alreadyAdded ? (
                  <span className="px-2.5 py-1 rounded-full bg-[var(--sage-soft)] border border-[var(--sage-border)] text-[var(--sage-strong)] text-[11.5px] font-semibold inline-flex items-center gap-1 shrink-0">
                    <Check className="w-3 h-3" strokeWidth={2.5} />
                    Added
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={isFull}
                    onClick={() => onAddHabit(h.id)}
                    className="min-h-[34px] px-3 rounded-xl calm-btn-primary disabled:opacity-40 disabled:cursor-not-allowed text-[12px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                )}
              </div>
            );
          })}

          {!showAll && filteredCatalog.length > 30 && (
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="w-full min-h-[42px] rounded-xl calm-btn-secondary text-[13px] font-semibold cursor-pointer"
            >
              Show all {filteredCatalog.length} habits
            </button>
          )}

          {filteredCatalog.length === 0 && (
            <div className="calm-card rounded-2xl p-6 text-center text-[13px] text-[var(--ink-muted)]">
              No habits match &ldquo;{query}&rdquo;. Try another keyword.
            </div>
          )}
        </div>
      </section>
    </div>
  );
});
