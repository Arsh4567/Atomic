import { memo } from 'react';
import { BookOpen, Moon, Sun, Sunrise, Sunset } from 'lucide-react';
import type { CircadianPhaseInfo } from '../../hooks/useCircadianTheme';
import { BASELINE_HABIT_THRESHOLD } from '../../services/ritualService';

interface SacredBookendsCardProps {
  localHour: number;
  phaseInfo?: CircadianPhaseInfo;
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

function getBiologicalPhaseDisplay(
  hour: number,
  phaseInfo?: CircadianPhaseInfo
): { phaseLabel: string; sublabel: string; Icon: typeof Sun } {
  if (phaseInfo) {
    return {
      phaseLabel: phaseInfo.label,
      sublabel: phaseInfo.guidance,
      Icon: phaseInfo.phase === 1 ? Sunrise : phaseInfo.phase === 2 ? Sun : Sunset,
    };
  }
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
  phaseInfo,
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
  const phase = getBiologicalPhaseDisplay(localHour, phaseInfo);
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
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <span className="w-8 h-8 rounded-xl bg-[var(--elevated)] border border-[var(--border)] flex items-center justify-center shrink-0">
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
      <div className="h-1 w-full rounded-full bg-[var(--elevated)] overflow-hidden" aria-hidden="true">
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
          className={`min-h-[42px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 text-[12px] font-medium cursor-pointer transition-ui ${
            sacredMorningDone
              ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--ink)]'
              : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:border-[var(--border-strong)]'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Sun className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" aria-hidden="true" />
            <span className="truncate">Wake 30m phone-free</span>
          </span>
          <span
            aria-hidden="true"
            className={`w-4.5 h-4.5 rounded-md border flex items-center justify-center shrink-0 transition-ui ${
              sacredMorningDone
                ? 'bg-[var(--sage)] border-[var(--sage)] text-[var(--ink-on-accent)] micro-check-pop'
                : 'border-[var(--border-strong)]'
            }`}
          >
            {sacredMorningDone && (
              <svg viewBox="0 0 20 20" className="w-3 h-3" fill="none">
                <path
                  d="M4.5 10.5L8.2 14.2L15.8 6.5"
                  stroke="currentColor"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="action-check-path"
                />
              </svg>
            )}
          </span>
        </button>

        <button
          type="button"
          aria-pressed={sacredEveningDone}
          onClick={() => onToggleBookend('evening')}
          data-testid="bookend-evening-btn"
          className={`min-h-[42px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 text-[12px] font-medium cursor-pointer transition-ui active:scale-[0.97] ${
            sacredEveningDone
              ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--ink)]'
              : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:border-[var(--border-strong)]'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Moon className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" aria-hidden="true" />
            <span className="truncate">Sleep 30m phone-free</span>
          </span>
          <span
            aria-hidden="true"
            className={`w-4.5 h-4.5 rounded-md border flex items-center justify-center shrink-0 transition-ui ${
              sacredEveningDone
                ? 'bg-[var(--sage)] border-[var(--sage)] text-[var(--ink-on-accent)] micro-check-pop'
                : 'border-[var(--border-strong)]'
            }`}
          >
            {sacredEveningDone && (
              <svg viewBox="0 0 20 20" className="w-3 h-3" fill="none">
                <path
                  d="M4.5 10.5L8.2 14.2L15.8 6.5"
                  stroke="currentColor"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="action-check-path"
                />
              </svg>
            )}
          </span>
        </button>
      </div>

      {/* Unified Quick Ritual Actions */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-0.5 text-[12px]">
        <button
          type="button"
          onClick={onOpenMorning}
          data-testid="open-morning-ritual-btn"
          className={`min-h-[38px] px-3 rounded-xl border font-medium cursor-pointer transition-ui whitespace-nowrap flex items-center justify-center gap-1.5 ${
            morningRitualDone
              ? 'border-[var(--sage-border)] bg-[var(--sage-soft)] text-[var(--sage)]'
              : 'calm-btn-secondary text-[var(--ink)]'
          }`}
        >
          <span
            aria-hidden="true"
            className={`w-1.5 h-1.5 rounded-full ${morningRitualDone ? 'bg-[var(--sage)]' : 'bg-[var(--sage)] opacity-70'}`}
          />
          {morningRitualDone ? 'Morning plan ✓' : 'Morning plan'}
        </button>

        <button
          type="button"
          onClick={onOpenShutdown}
          data-testid="open-shutdown-ritual-btn"
          className={`min-h-[38px] px-3 rounded-xl border font-medium cursor-pointer transition-ui whitespace-nowrap flex items-center justify-center gap-1.5 ${
            shutdownDone
              ? 'border-[var(--sage-border)] bg-[var(--sage-soft)] text-[var(--sage)]'
              : 'calm-btn-secondary text-[var(--ink-secondary)] hover:text-[var(--ink)]'
          }`}
        >
          <span
            aria-hidden="true"
            className={`w-1.5 h-1.5 rounded-full ${shutdownDone ? 'bg-[var(--sage)]' : 'bg-[var(--slate)] opacity-70'}`}
          />
          {shutdownDone ? 'Day closed ✓' : 'Shutdown ritual'}
        </button>

        <button
          type="button"
          onClick={onOpenFailureResume}
          data-testid="open-failure-resume-btn"
          className="col-span-2 sm:col-span-1 min-h-[38px] px-3 rounded-xl calm-btn-secondary text-[var(--ink-secondary)] hover:text-[var(--ink)] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-ui whitespace-nowrap"
        >
          <BookOpen className="w-3.5 h-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
          <span>Failure Resume</span>
        </button>
      </div>
    </section>
  );
});
