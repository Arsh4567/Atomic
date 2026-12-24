import { memo } from 'react';
import { BookOpen, Check, Moon, Sun, Sunrise, Sunset } from 'lucide-react';
import { BASELINE_HABIT_THRESHOLD } from '../../services/ritualService';

interface SacredBookendsCardProps {
  localHour: number;
  doneCount: number;
  activeCount: number;
  sacredMorningDone: boolean;
  sacredEveningDone: boolean;
  morningRitualDone: boolean;
  shutdownDone: boolean;
  onToggleBookend: (which: 'morning' | 'evening') => void;
  onOpenMorning: () => void;
  onOpenShutdown: () => void;
  onOpenFailureResume: () => void;
}

function getBiologicalPhaseInfo(hour: number): {
  phaseLabel: string;
  sublabel: string;
  Icon: typeof Sun;
} {
  if (hour >= 5 && hour < 12) {
    return {
      phaseLabel: 'Phase 1 · Peak Effort',
      sublabel: 'High focus & hardest friction',
      Icon: Sunrise,
    };
  }
  if (hour >= 12 && hour < 18) {
    return {
      phaseLabel: 'Phase 2 · Calm Flow',
      sublabel: 'Creative, connection & steady work',
      Icon: Sun,
    };
  }
  return {
    phaseLabel: 'Phase 3 · Wind-Down',
    sublabel: 'Lower light, close loops, protect sleep',
    Icon: Sunset,
  };
}

export const SacredBookendsCard = memo(function SacredBookendsCard({
  localHour,
  doneCount,
  activeCount,
  sacredMorningDone,
  sacredEveningDone,
  morningRitualDone,
  shutdownDone,
  onToggleBookend,
  onOpenMorning,
  onOpenShutdown,
  onOpenFailureResume,
}: SacredBookendsCardProps) {
  const phase = getBiologicalPhaseInfo(localHour);
  const PhaseIcon = phase.Icon;
  const target = Math.min(BASELINE_HABIT_THRESHOLD, Math.max(1, activeCount || BASELINE_HABIT_THRESHOLD));
  const progressPct = Math.min(1, doneCount / target);

  return (
    <section
      data-testid="sacred-bookends-card"
      className="calm-card rounded-2xl p-4 sm:p-5 space-y-3.5"
    >
      {/* Circadian phase header + live 4-of-6 baseline progress */}
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className="w-8 h-8 rounded-xl bg-[var(--sage-soft)] border border-[var(--sage-border)] flex items-center justify-center shrink-0">
            <PhaseIcon className="w-4 h-4 text-[var(--sage)]" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-[var(--ink)] leading-tight truncate">
              {phase.phaseLabel}
            </p>
            <p className="text-[11px] text-[var(--ink-secondary)] leading-tight truncate">
              {phase.sublabel}
            </p>
          </div>
        </div>

        <div className="text-right shrink-0">
          <p className="num text-[12.5px] font-semibold text-[var(--ink)] leading-tight whitespace-nowrap">
            {doneCount}/{target} baseline
          </p>
          <p className="text-[10.5px] text-[var(--ink-muted)] leading-tight whitespace-nowrap">
            {doneCount >= target ? 'Day secured' : `${target - doneCount} left`}
          </p>
        </div>
      </div>

      {/* Hairline progress meter */}
      <div className="h-1.5 w-full rounded-full bg-[var(--inset-well)] overflow-hidden" aria-hidden="true">
        <div
          className="h-full bg-[var(--sage)] origin-left transition-transform duration-300 ease-out"
          style={{ transform: `scaleX(${progressPct.toFixed(3)})` }}
        />
      </div>

      {/* Sacred 30-Minute Phone-Free Wake & Sleep Bookends */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          type="button"
          aria-pressed={sacredMorningDone}
          onClick={() => onToggleBookend('morning')}
          data-testid="bookend-morning-btn"
          className={`min-h-[44px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 text-[12px] font-medium cursor-pointer transition-colors ${
            sacredMorningDone
              ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--ink)]'
              : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Sun className="w-3.5 h-3.5 text-[var(--amber)] shrink-0" aria-hidden="true" />
            <span className="truncate">Wake 30m phone-free</span>
          </span>
          <span
            aria-hidden="true"
            className={`w-4.5 h-4.5 rounded-md border flex items-center justify-center shrink-0 ${
              sacredMorningDone
                ? 'bg-[var(--sage)] border-[var(--sage)] text-[var(--ink-on-accent)]'
                : 'border-[var(--border-strong)]'
            }`}
          >
            {sacredMorningDone && <Check className="w-3 h-3" strokeWidth={2.6} />}
          </span>
        </button>

        <button
          type="button"
          aria-pressed={sacredEveningDone}
          onClick={() => onToggleBookend('evening')}
          data-testid="bookend-evening-btn"
          className={`min-h-[44px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 text-[12px] font-medium cursor-pointer transition-colors ${
            sacredEveningDone
              ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--ink)]'
              : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Moon className="w-3.5 h-3.5 text-[var(--slate)] shrink-0" aria-hidden="true" />
            <span className="truncate">Sleep 30m phone-free</span>
          </span>
          <span
            aria-hidden="true"
            className={`w-4.5 h-4.5 rounded-md border flex items-center justify-center shrink-0 ${
              sacredEveningDone
                ? 'bg-[var(--sage)] border-[var(--sage)] text-[var(--ink-on-accent)]'
                : 'border-[var(--border-strong)]'
            }`}
          >
            {sacredEveningDone && <Check className="w-3 h-3" strokeWidth={2.6} />}
          </span>
        </button>
      </div>

      {/* Quick Ritual Actions */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-0.5 text-[12px]">
        <button
          type="button"
          onClick={onOpenMorning}
          data-testid="open-morning-ritual-btn"
          className={`min-h-[40px] px-3 rounded-xl border font-medium cursor-pointer transition-colors whitespace-nowrap flex items-center justify-center ${
            morningRitualDone
              ? 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)]'
              : 'border-[var(--sage-border)] bg-[var(--sage-soft)] text-[var(--sage)]'
          }`}
        >
          {morningRitualDone ? 'Morning plan ✓' : 'Morning plan'}
        </button>

        <button
          type="button"
          onClick={onOpenShutdown}
          data-testid="open-shutdown-ritual-btn"
          className={`min-h-[40px] px-3 rounded-xl border font-medium cursor-pointer transition-colors whitespace-nowrap flex items-center justify-center ${
            shutdownDone
              ? 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)]'
              : 'border-[var(--slate-border)] bg-[var(--slate-soft)] text-[var(--slate)]'
          }`}
        >
          {shutdownDone ? 'Day closed ✓' : 'Shutdown ritual'}
        </button>

        <button
          type="button"
          onClick={onOpenFailureResume}
          data-testid="open-failure-resume-btn"
          className="col-span-2 sm:col-span-1 min-h-[40px] px-3 rounded-xl border border-[var(--border)] bg-[var(--inset-well)] text-[var(--ink-secondary)] hover:text-[var(--ink)] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
        >
          <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Failure Resume</span>
        </button>
      </div>
    </section>
  );
});
