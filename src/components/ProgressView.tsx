import { memo, useDeferredValue, useMemo, useState } from 'react';
import { Check, Clock, Plus, Search, Trash2 } from 'lucide-react';
import { HABIT_PILLARS } from '../data/habitsCatalog';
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
}: ProgressViewProps) {
  const [query, setQuery] = useState('');
  const [selectedPillar, setSelectedPillar] = useState<HabitPillar | 'All'>('All');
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

  const isFull = state.assignedHabitIds.length >= maxHabits;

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

      {/* Active Daily Habits */}
      <section className="space-y-2.5">
        <h2 className="text-[13px] font-semibold text-[var(--ink-secondary)] px-0.5">
          Your active habits
        </h2>
        <div className="space-y-2">
          {activeHabits.map((h) => (
            <div
              key={h.id}
              className="calm-card rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-[var(--ink)] truncate">{h.name}</p>
                <p className="text-[12px] text-[var(--ink-secondary)] truncate mt-0.5">
                  {h.actionSpec}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onRemoveHabit(h.id)}
                disabled={activeHabits.length <= 1}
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
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search habits..."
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
                onClick={() => setSelectedPillar(pillar)}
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
          {filteredCatalog.slice(0, 40).map((h) => {
            const alreadyAdded = activeSet.has(h.id);
            return (
              <div
                key={h.id}
                className="calm-card rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3 catalog-row-virtual"
              >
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
