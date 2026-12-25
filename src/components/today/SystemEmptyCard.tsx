import { useState } from 'react';
import { Layers, Play, Plus, Upload } from 'lucide-react';
import type { Habit, HabitPillar, HabitTier, HabitTimeWindow } from '../../types';
import { HABIT_PILLARS, TIER_TO_ELO, TIER_TO_LABEL } from '../../data/habitsCatalog';
import { AppEmoji } from '../ui/AppEmoji';
import { Modal } from '../ui/Modal';

interface SystemEmptyCardProps {
  onOpenBlueprints?: () => void;
  onOpenImport: () => void;
  onPreviewPlayer: () => void;
  onAddCustomHabit?: (habit: Habit) => void;
}

const SLOTS = [
  {
    phase: 'Phase 1',
    title: 'Morning Anchor',
    note: 'High-leverage start protocol before feeds',
  },
  {
    phase: 'Phase 2',
    title: 'Deep Execution',
    note: 'Timed productivity & skill blocks',
  },
  {
    phase: 'Phase 3',
    title: 'Evening Shutdown',
    note: 'Recovery, review, and sleep boundary',
  },
] as const;

export function SystemEmptyCard({
  onOpenBlueprints,
  onOpenImport,
  onPreviewPlayer,
  onAddCustomHabit,
}: SystemEmptyCardProps) {
  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [spec, setSpec] = useState('');
  const [pillar, setPillar] = useState<HabitPillar>('Focus & Mind');
  const [tier, setTier] = useState<HabitTier>(2);
  const [timeWindow, setTimeWindow] = useState<HabitTimeWindow>('anytime');
  const [minutes, setMinutes] = useState('5');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddCustomHabit) return;
    const trimmedName = name.trim();
    const trimmedSpec = spec.trim();
    if (!trimmedName || !trimmedSpec) return;
    const mins = Math.min(240, Math.max(1, Math.round(Number(minutes) || 5)));
    const id = `custom_${Date.now().toString(36)}`;
    onAddCustomHabit({
      id,
      pillar,
      tier,
      tierLabel: TIER_TO_LABEL[tier],
      habitElo: TIER_TO_ELO[tier],
      name: trimmedName,
      actionSpec: trimmedSpec,
      timeNeeded: `${mins} min`,
      durationSeconds: mins * 60,
      estimatedMinutes: mins,
      coreBenefit: 'Custom protocol added to your daily System.',
      fixesProblem: '',
      contextTag: 'Solo',
      timeWindow,
      circadianPhase: timeWindow === 'morning' ? 1 : timeWindow === 'evening' ? 3 : 2,
    });
    setName('');
    setSpec('');
    setAddOpen(false);
  };

  return (
    <section
      data-testid="system-empty-state"
      className="obsidian-hero-glow rounded-2xl p-5 sm:p-7 space-y-6 stagger-in"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <AppEmoji name="system" size={52} />
          <div className="min-w-0 space-y-0.5">
            <h2 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.025em] text-[var(--ink)]">
              System
            </h2>
            <p className="text-[12.5px] text-[var(--ink-secondary)]">
              Pick a blueprint or import JSON
            </p>
          </div>
        </div>

        <span className="num px-3 py-1 rounded-full border border-[var(--border)] bg-[var(--elevated)] text-[var(--ink-secondary)] text-[11px] font-medium whitespace-nowrap">
          0 loaded
        </span>
      </div>

      {/* 3-phase empty blueprint slots */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {SLOTS.map((slot, idx) => (
          <div
            key={slot.phase}
            className={`stagger-in stagger-${idx + 1} rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--inset-well)]/80 px-4 py-3.5 space-y-1`}
          >
            <p className="num text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
              {slot.phase}
            </p>
            <p className="text-[13.5px] font-semibold text-[var(--ink)]">{slot.title}</p>
            <p className="text-[11.5px] text-[var(--ink-secondary)] leading-snug">{slot.note}</p>
          </div>
        ))}
      </div>

      {/* Action bar */}
      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        {onOpenBlueprints && (
          <button
            type="button"
            onClick={onOpenBlueprints}
            data-testid="system-open-blueprints-btn"
            className="btn-shimmer min-h-[42px] px-4 rounded-xl calm-btn-primary text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Layers className="w-4 h-4" aria-hidden="true" />
            Choose Blueprint
          </button>
        )}

        <button
          type="button"
          onClick={onOpenImport}
          data-testid="system-import-btn"
          className={`min-h-[42px] px-4 rounded-xl text-[13px] inline-flex items-center gap-2 cursor-pointer ${
            onOpenBlueprints
              ? 'calm-btn-secondary font-medium'
              : 'btn-shimmer calm-btn-primary font-semibold'
          }`}
        >
          <Upload className="w-4 h-4" aria-hidden="true" />
          Import JSON
        </button>

        <button
          type="button"
          onClick={onPreviewPlayer}
          data-testid="system-preview-player-btn"
          className="min-h-[42px] px-4 rounded-xl calm-btn-secondary text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer"
        >
          <Play className="w-3.5 h-3.5 fill-current text-[var(--sage)]" aria-hidden="true" />
          Preview timer
        </button>

        {onAddCustomHabit && (
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="min-h-[42px] px-3.5 rounded-xl text-[12.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] inline-flex items-center gap-1.5 cursor-pointer transition-ui"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add slot
          </button>
        )}
      </div>

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        titleId="custom-habit-modal-title"
        title="Add a System habit slot"
        subtitle="Optional temporary slot until you upload your full System file. Completes via the guided timer."
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <label htmlFor="custom-habit-name" className="block text-[11.5px] font-medium text-[var(--ink-secondary)] mb-1">
              Habit title
            </label>
            <input
              id="custom-habit-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., 25-min deep work block"
              className="calm-input w-full min-h-[42px] rounded-xl px-3 text-[13px]"
            />
          </div>

          <div>
            <label htmlFor="custom-habit-spec" className="block text-[11.5px] font-medium text-[var(--ink-secondary)] mb-1">
              On-screen instruction
            </label>
            <textarea
              id="custom-habit-spec"
              required
              rows={3}
              value={spec}
              onChange={(e) => setSpec(e.target.value)}
              placeholder="Exact instructions shown during the session timer…"
              className="calm-input w-full rounded-xl p-3 text-[13px]"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="col-span-2">
              <label htmlFor="custom-habit-pillar" className="block text-[11px] font-medium text-[var(--ink-secondary)] mb-1">
                Pillar
              </label>
              <select
                id="custom-habit-pillar"
                value={pillar}
                onChange={(e) => setPillar(e.target.value as HabitPillar)}
                className="calm-input w-full min-h-[40px] rounded-xl px-2.5 text-[12.5px]"
              >
                {HABIT_PILLARS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="custom-habit-tier" className="block text-[11px] font-medium text-[var(--ink-secondary)] mb-1">
                Tier
              </label>
              <select
                id="custom-habit-tier"
                value={tier}
                onChange={(e) => setTier(Number(e.target.value) as HabitTier)}
                className="calm-input w-full min-h-[40px] rounded-xl px-2.5 text-[12.5px]"
              >
                <option value={1}>Tiny</option>
                <option value={2}>Standard</option>
                <option value={3}>Hard</option>
                <option value={4}>Elite</option>
              </select>
            </div>
            <div>
              <label htmlFor="custom-habit-mins" className="block text-[11px] font-medium text-[var(--ink-secondary)] mb-1">
                Minutes
              </label>
              <input
                id="custom-habit-mins"
                type="number"
                min={1}
                max={240}
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
                className="calm-input num w-full min-h-[40px] rounded-xl px-2.5 text-[12.5px]"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <select
              aria-label="Preferred time window"
              value={timeWindow}
              onChange={(e) => setTimeWindow(e.target.value as HabitTimeWindow)}
              className="calm-input min-h-[40px] rounded-xl px-2.5 text-[12px]"
            >
              <option value="anytime">Anytime</option>
              <option value="morning">Morning</option>
              <option value="evening">Evening</option>
            </select>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="min-h-[40px] px-4 rounded-xl calm-btn-secondary text-[12.5px] font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl calm-btn-primary text-[12.5px] font-semibold cursor-pointer"
              >
                Add slot
              </button>
            </div>
          </div>
        </form>
      </Modal>
    </section>
  );
}
