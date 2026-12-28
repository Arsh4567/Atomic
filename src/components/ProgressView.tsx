import { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Clock,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { CURATED_HABIT_PACKS, HABIT_PILLARS } from '../data/habitsCatalog';
import { MAX_ACTIVE_HABITS } from '../engine/eloEngine';
import { canAccess, GUEST_MAX_ACTIVE_HABITS, type AuthRole } from '../services/permissions';
import type {
  Habit,
  HabitElo,
  HabitPillar,
  HabitTier,
  HabitTierLabel,
  HabitTimeWindow,
  HabitTrackingMode,
  UserState,
} from '../types';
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
  onAddCustomHabit?: (habit: Habit) => void;
  onReorderHabit?: (habitId: string, direction: 'up' | 'down') => void;
  onUpdateHabit?: (
    habitId: string,
    patch: Partial<
      Pick<
        Habit,
        | 'name'
        | 'actionSpec'
        | 'pillar'
        | 'tier'
        | 'tierLabel'
        | 'habitElo'
        | 'timeWindow'
        | 'timeNeeded'
        | 'durationSeconds'
        | 'trackingMode'
        | 'targetCount'
        | 'targetUnit'
        | 'scheduleDays'
      >
    >
  ) => void;
}

const WEEKDAYS = [
  { day: 1, short: 'M' },
  { day: 2, short: 'T' },
  { day: 3, short: 'W' },
  { day: 4, short: 'T' },
  { day: 5, short: 'F' },
  { day: 6, short: 'S' },
  { day: 0, short: 'S' },
];

const TIER_PRESETS: Array<{ tier: HabitTier; label: HabitTierLabel; elo: HabitElo }> = [
  { tier: 1, label: 'Tiny', elo: 600 },
  { tier: 2, label: 'Standard', elo: 1000 },
  { tier: 3, label: 'Hard', elo: 1400 },
  { tier: 4, label: 'Elite', elo: 1800 },
];

function formatScheduleLabel(days?: number[]): string {
  if (!days || days.length === 0 || days.length === 7) return 'Every day';
  const sorted = [...days].sort();
  if (sorted.length === 5 && sorted.join(',') === '1,2,3,4,5') return 'Weekdays';
  if (sorted.length === 2 && sorted.join(',') === '0,6') return 'Weekends';
  const map = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return sorted.map((d) => map[d]).join(', ');
}

export const ProgressView = memo(function ProgressView({
  state,
  habitMap,
  role = 'member',
  onSignIn = () => {},
  onAddHabit,
  onRemoveHabit,
  onApplyHabitPack,
  onAddCustomHabit,
  onReorderHabit,
  onUpdateHabit,
}: ProgressViewProps) {
  const [query, setQuery] = useState('');
  const [selectedPillar, setSelectedPillar] = useState<HabitPillar | 'All'>('All');
  const [showAll, setShowAll] = useState(false);
  const [appliedPackId, setAppliedPackId] = useState<string | null>(null);
  const deferredQuery = useDeferredValue(query.trim().toLowerCase());

  // Custom Habit Creator / Editor Modal state
  const [editorOpen, setEditorOpen] = useState(false);

  useEffect(() => {
    if (!editorOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEditorOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [editorOpen]);
  const [editingHabitId, setEditingHabitId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formAction, setFormAction] = useState('');
  const [formPillar, setFormPillar] = useState<HabitPillar>('Focus & Mind');
  const [formTier, setFormTier] = useState<HabitTier>(2);
  const [formWindow, setFormWindow] = useState<HabitTimeWindow>('anytime');
  const [formMode, setFormMode] = useState<HabitTrackingMode>('timer');
  const [formMinutes, setFormMinutes] = useState(10);
  const [formTargetCount, setFormTargetCount] = useState(10);
  const [formTargetUnit, setFormTargetUnit] = useState('reps');
  const [formDays, setFormDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);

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

  const openCreateModal = () => {
    setEditingHabitId(null);
    setFormName('');
    setFormAction('');
    setFormPillar('Focus & Mind');
    setFormTier(2);
    setFormWindow('anytime');
    setFormMode('timer');
    setFormMinutes(10);
    setFormTargetCount(10);
    setFormTargetUnit('reps');
    setFormDays([0, 1, 2, 3, 4, 5, 6]);
    setEditorOpen(true);
  };

  const openEditModal = (h: Habit) => {
    setEditingHabitId(h.id);
    setFormName(h.name);
    setFormAction(h.actionSpec);
    setFormPillar(h.pillar);
    setFormTier(h.tier);
    setFormWindow(h.timeWindow);
    setFormMode(h.trackingMode === 'counter' ? 'counter' : 'timer');
    setFormMinutes(Math.max(1, Math.round((h.durationSeconds ?? 600) / 60)));
    setFormTargetCount(h.targetCount ?? 10);
    setFormTargetUnit(h.targetUnit ?? 'reps');
    setFormDays(
      h.scheduleDays && h.scheduleDays.length > 0 ? [...h.scheduleDays] : [0, 1, 2, 3, 4, 5, 6]
    );
    setEditorOpen(true);
  };

  const toggleDay = (d: number) => {
    setFormDays((prev) => {
      if (prev.includes(d)) {
        return prev.length > 1 ? prev.filter((x) => x !== d) : prev;
      }
      return [...prev, d];
    });
  };

  const handleSaveEditor = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = formName.trim();
    if (!trimmedName) return;
    const tierSpec = TIER_PRESETS.find((t) => t.tier === formTier) ?? TIER_PRESETS[1];
    const mins = Math.max(1, Math.min(180, Math.round(formMinutes) || 10));
    const count = Math.max(1, Math.min(500, Math.round(formTargetCount) || 10));
    const unit = formTargetUnit.trim() || 'reps';
    const scheduleDays = formDays.length >= 7 ? undefined : [...formDays].sort();

    if (editingHabitId && onUpdateHabit) {
      onUpdateHabit(editingHabitId, {
        name: trimmedName,
        actionSpec:
          formAction.trim() ||
          (formMode === 'counter'
            ? `Complete ${count} ${unit} of ${trimmedName}.`
            : `Spend ${mins} focused minutes on ${trimmedName}.`),
        pillar: formPillar,
        tier: tierSpec.tier,
        tierLabel: tierSpec.label,
        habitElo: tierSpec.elo,
        timeWindow: formWindow,
        timeNeeded: formMode === 'counter' ? `${count} ${unit}` : `${mins} min`,
        durationSeconds: mins * 60,
        trackingMode: formMode,
        targetCount: formMode === 'counter' ? count : undefined,
        targetUnit: formMode === 'counter' ? unit : undefined,
        scheduleDays,
      });
    } else if (onAddCustomHabit) {
      const newHabit: Habit = {
        id: `custom_${Date.now().toString(36)}`,
        pillar: formPillar,
        tier: tierSpec.tier,
        tierLabel: tierSpec.label,
        habitElo: tierSpec.elo,
        name: trimmedName,
        actionSpec:
          formAction.trim() ||
          (formMode === 'counter'
            ? `Complete ${count} ${unit} of ${trimmedName}.`
            : `Spend ${mins} focused minutes on ${trimmedName}.`),
        timeNeeded: formMode === 'counter' ? `${count} ${unit}` : `${mins} min`,
        durationSeconds: mins * 60,
        coreBenefit: 'Builds daily consistency.',
        fixesProblem: 'Procrastination',
        contextTag: 'Daily',
        timeWindow: formWindow,
        trackingMode: formMode,
        ...(formMode === 'counter' ? { targetCount: count, targetUnit: unit } : {}),
        ...(scheduleDays ? { scheduleDays } : {}),
      };
      onAddCustomHabit(newHabit);
    }
    setEditorOpen(false);
  };

  return (
    <div className="space-y-6 animate-panel-in">
      <header className="pt-1 flex items-end justify-between gap-3">
        <div>
          <h1 className="dashboard-hero-title text-[24px] sm:text-[28px] font-extrabold text-[var(--ink)]">
            Manage Habits
          </h1>
          <p className="text-[13px] text-[var(--ink-secondary)] mt-0.5">
            Customize schedules, counters, difficulty, and order ({state.assignedHabitIds.length} of{' '}
            {maxHabits} active).
          </p>
        </div>

        {onAddCustomHabit && (
          <button
            type="button"
            disabled={isFull}
            onClick={openCreateModal}
            className="min-h-[38px] px-3.5 rounded-xl calm-btn-primary text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Custom habit
          </button>
        )}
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

      {/* Active Daily Habits (Reorder + Customize + Remove) */}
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
          {activeHabits.map((h, idx) => (
            <div
              key={h.id}
              className="calm-card rounded-2xl p-3.5 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <HabitIcon habit={h} size="sm" />
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-[var(--ink)] truncate">{h.name}</p>
                  <p className="text-[11.5px] text-[var(--ink-muted)] truncate">
                    {h.pillar} · {h.tierLabel} ({h.habitElo} Elo) · {formatScheduleLabel(h.scheduleDays)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {onReorderHabit && (
                  <>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onReorderHabit(h.id, 'up')}
                      aria-label={`Move ${h.name} up`}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--elevated)] disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === activeHabits.length - 1}
                      onClick={() => onReorderHabit(h.id, 'down')}
                      aria-label={`Move ${h.name} down`}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--elevated)] disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}

                {onUpdateHabit && (
                  <button
                    type="button"
                    onClick={() => openEditModal(h)}
                    aria-label={`Customize ${h.name}`}
                    title="Customize schedule, mode, or difficulty"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--elevated)] cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  disabled={activeHabits.length <= 3}
                  onClick={() => onRemoveHabit(h.id)}
                  aria-label={`Remove ${h.name}`}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--terracotta)] hover:bg-[var(--terracotta-soft)] disabled:opacity-30 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 100-Habit Library */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <h2 className="text-[13px] font-semibold text-[var(--ink-secondary)] px-0.5">
            Habit library ({filteredCatalog.length})
          </h2>

          <div className="relative w-full sm:w-64">
            <Search
              className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search 100 habits..."
              className="calm-input w-full min-h-[36px] rounded-xl pl-8 pr-3 text-[12.5px]"
            />
          </div>
        </div>

        {/* Pillar Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sidebar-scroll">
          {(['All', ...HABIT_PILLARS] as const).map((pillar) => {
            const active = selectedPillar === pillar;
            return (
              <button
                key={pillar}
                type="button"
                onClick={() => setSelectedPillar(pillar)}
                className={`min-h-[30px] px-3 rounded-full text-[12px] font-medium whitespace-nowrap border transition-ui cursor-pointer ${
                  active
                    ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--sage-strong)]'
                    : 'bg-[var(--surface)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                }`}
              >
                {pillar}
              </button>
            );
          })}
        </div>

        <div className="space-y-2">
          {visibleCatalog.map((h) => {
            const isAdded = activeSet.has(h.id);
            return (
              <div
                key={h.id}
                className="calm-card catalog-row-virtual rounded-2xl p-3.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <HabitIcon habit={h} size="sm" />
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-[var(--ink)] leading-snug">
                      {h.name}
                    </p>
                    <p className="text-[12px] text-[var(--ink-secondary)] line-clamp-2 mt-0.5">
                      {h.actionSpec}
                    </p>
                    <span className="inline-flex items-center gap-1 text-[11px] text-[var(--ink-muted)] mt-1 num">
                      <Clock className="w-3 h-3" aria-hidden="true" />
                      {h.timeNeeded || '5 min'} · {h.tierLabel} ({h.habitElo} Elo)
                    </span>
                  </div>
                </div>

                {isAdded ? (
                  <span className="px-2.5 py-1 rounded-full bg-[var(--sage-soft)] text-[var(--sage-strong)] text-[11.5px] font-semibold inline-flex items-center gap-1 shrink-0">
                    <Check className="w-3 h-3" />
                    Active
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={isFull}
                    onClick={() => onAddHabit(h.id)}
                    className="min-h-[34px] px-3 rounded-xl calm-btn-secondary text-[12px] font-semibold inline-flex items-center gap-1 shrink-0 disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {filteredCatalog.length > 30 && !showAll && (
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className="w-full min-h-[40px] rounded-xl calm-btn-secondary text-[12.5px] font-semibold cursor-pointer"
          >
            Show all {filteredCatalog.length} habits
          </button>
        )}
      </section>

      {/* Custom Habit Creator & Editor Modal */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[var(--backdrop-scrim)]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="habit-studio-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditorOpen(false);
          }}
        >
          <div className="animate-sheet-in w-full sm:max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain-sheet rounded-t-3xl sm:rounded-3xl bg-[var(--surface-solid)] border border-[var(--border-strong)] p-5 space-y-4 shadow-[var(--shadow-modal)]">
            <div className="flex items-center justify-between">
              <h2 id="habit-studio-title" className="text-[17px] font-bold text-[var(--ink)]">
                {editingHabitId ? 'Customize habit' : 'Create custom habit'}
              </h2>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                aria-label="Close"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--elevated)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditor} className="space-y-3.5">
              <label className="block space-y-1">
                <span className="text-[12px] font-semibold text-[var(--ink-secondary)]">Habit name</span>
                <input
                  type="text"
                  required
                  maxLength={60}
                  placeholder="e.g. Solve 15 Maths problems"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="calm-input w-full min-h-[42px] rounded-xl px-3 text-[13.5px]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[12px] font-semibold text-[var(--ink-secondary)]">Action step (optional)</span>
                <input
                  type="text"
                  maxLength={120}
                  placeholder="e.g. Phone in another room, solve without hints"
                  value={formAction}
                  onChange={(e) => setFormAction(e.target.value)}
                  className="calm-input w-full min-h-[42px] rounded-xl px-3 text-[13.5px]"
                />
              </label>

              {/* Tracking Mode Toggle */}
              <div className="space-y-1">
                <span className="text-[12px] font-semibold text-[var(--ink-secondary)]">Tracking style</span>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--inset-well)] border border-[var(--border)]">
                  <button
                    type="button"
                    onClick={() => setFormMode('timer')}
                    className={`min-h-[34px] rounded-lg text-[12px] font-semibold cursor-pointer ${
                      formMode === 'timer' ? 'segment-active' : 'text-[var(--ink-secondary)]'
                    }`}
                  >
                    Timed / Checkoff
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormMode('counter')}
                    className={`min-h-[34px] rounded-lg text-[12px] font-semibold cursor-pointer ${
                      formMode === 'counter' ? 'segment-active' : 'text-[var(--ink-secondary)]'
                    }`}
                  >
                    Counter (Reps / Pages)
                  </button>
                </div>
              </div>

              {formMode === 'timer' ? (
                <label className="block space-y-1">
                  <span className="text-[12px] font-semibold text-[var(--ink-secondary)]">Duration (minutes)</span>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={formMinutes}
                    onChange={(e) => setFormMinutes(Number(e.target.value))}
                    className="calm-input num w-full min-h-[40px] rounded-xl px-3 text-[13.5px]"
                  />
                </label>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-[12px] font-semibold text-[var(--ink-secondary)]">Daily target</span>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={formTargetCount}
                      onChange={(e) => setFormTargetCount(Number(e.target.value))}
                      className="calm-input num w-full min-h-[40px] rounded-xl px-3 text-[13.5px]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[12px] font-semibold text-[var(--ink-secondary)]">Unit</span>
                    <input
                      type="text"
                      maxLength={16}
                      placeholder="reps, pages, glasses"
                      value={formTargetUnit}
                      onChange={(e) => setFormTargetUnit(e.target.value)}
                      className="calm-input w-full min-h-[40px] rounded-xl px-3 text-[13.5px]"
                    />
                  </label>
                </div>
              )}

              {/* Difficulty Tier (sets Elo reward scaling) */}
              <div className="space-y-1">
                <span className="text-[12px] font-semibold text-[var(--ink-secondary)]">Difficulty &amp; Elo Tier</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {TIER_PRESETS.map((t) => (
                    <button
                      key={t.tier}
                      type="button"
                      onClick={() => setFormTier(t.tier)}
                      className={`py-2 px-1 rounded-xl border text-center cursor-pointer transition-ui ${
                        formTier === t.tier
                          ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--sage-strong)]'
                          : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)]'
                      }`}
                    >
                      <p className="text-[11.5px] font-semibold">{t.label}</p>
                      <p className="num text-[10px] opacity-80">{t.elo}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Time Window */}
              <div className="space-y-1">
                <span className="text-[12px] font-semibold text-[var(--ink-secondary)]">Best time of day</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['morning', 'anytime', 'evening'] as HabitTimeWindow[]).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setFormWindow(w)}
                      className={`min-h-[34px] rounded-xl border text-[12px] font-medium capitalize cursor-pointer ${
                        formWindow === w
                          ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--sage-strong)]'
                          : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)]'
                      }`}
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </div>

              {/* Weekday Schedule */}
              <div className="space-y-1.5">
                <span className="text-[12px] font-semibold text-[var(--ink-secondary)]">
                  Repeat days ({formatScheduleLabel(formDays)})
                </span>
                <div className="grid grid-cols-7 gap-1">
                  {WEEKDAYS.map((w) => {
                    const active = formDays.includes(w.day);
                    return (
                      <button
                        key={w.day}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleDay(w.day)}
                        className={`h-9 rounded-xl text-[12px] font-semibold border cursor-pointer transition-ui ${
                          active
                            ? 'bg-[var(--sage)] border-[var(--sage-strong)] text-[var(--ink-on-accent)]'
                            : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-muted)]'
                        }`}
                      >
                        {w.short}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="min-h-[40px] px-4 rounded-xl calm-btn-secondary text-[13px] font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 rounded-xl calm-btn-primary text-[13px] font-semibold cursor-pointer"
                >
                  {editingHabitId ? 'Save changes' : 'Add habit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
});
