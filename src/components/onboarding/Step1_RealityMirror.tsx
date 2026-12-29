import { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import { calculateReclaimedLife, DIGITAL_CULPRITS } from '../../services/aiOnboarding';

interface Step1RealityMirrorProps {
  culprits: string[];
  dailyScrollHours: number;
  dailyHoursCut: number;
  onToggleCulprit: (culprit: string) => void;
  onChangeScrollHours: (hours: number) => void;
  onChangeCutHours: (hours: number) => void;
  onNext: () => void;
}

export function Step1_RealityMirror({
  culprits,
  dailyScrollHours,
  dailyHoursCut,
  onToggleCulprit,
  onChangeScrollHours,
  onChangeCutHours,
  onNext,
}: Step1RealityMirrorProps) {
  const reclaimed = useMemo(() => calculateReclaimedLife(dailyHoursCut), [dailyHoursCut]);
  const maxCut = Math.max(0.5, dailyScrollHours);

  return (
    <section className="space-y-7" aria-labelledby="step1-heading">
      <div className="space-y-2">
        <p className="text-[12px] text-[var(--ink-muted)]">
          Step 1 of 6 <span aria-hidden="true">·</span> Digital dopamine audit
        </p>
        <h1
          id="step1-heading"
          className="text-[26px] sm:text-[32px] font-bold tracking-[-0.025em] leading-[1.15] text-[var(--ink)] [text-wrap:balance]"
        >
          Where does your attention leak first?
        </h1>
        <p className="text-[14px] sm:text-[15px] leading-relaxed text-[var(--ink-secondary)] max-w-[60ch]">
          Pick 1 to 4 apps that pull you into autopilot scrolling. No guilt — just a clear mirror.
        </p>
      </div>

      {/* Culprit selector */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-[12px] text-[var(--ink-muted)]">
          <span>Top phone culprits</span>
          <span className="num">{culprits.length}/4 selected</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {DIGITAL_CULPRITS.map((item) => {
            const active = culprits.includes(item);
            const disabled = !active && culprits.length >= 4;
            return (
              <button
                key={item}
                type="button"
                aria-pressed={active}
                disabled={disabled}
                onClick={() => onToggleCulprit(item)}
                className={`min-h-[48px] px-3.5 py-2.5 rounded-xl border text-left text-[13px] sm:text-[14px] font-medium transition-colors ${
                  active
                    ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--ink)]'
                    : disabled
                    ? 'bg-[var(--inset-well)] border-[var(--border-subtle)] text-[var(--ink-muted)] opacity-55 cursor-not-allowed'
                    : 'bg-[var(--surface)] border-[var(--border)] text-[var(--ink-secondary)] hover:bg-[var(--elevated)] hover:text-[var(--ink)] cursor-pointer'
                }`}
              >
                <span className="block truncate">{item}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scroll hours & cut target */}
      <div className="calm-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="daily-scroll-range" className="text-[13px] font-medium text-[var(--ink)]">
                Current daily scroll
              </label>
              <span className="num text-[14px] font-semibold text-[var(--ink)]">
                {dailyScrollHours.toFixed(1)}h / day
              </span>
            </div>
            <input
              id="daily-scroll-range"
              type="range"
              min={0.5}
              max={8}
              step={0.5}
              value={dailyScrollHours}
              onChange={(e) => {
                const next = Number(e.target.value);
                onChangeScrollHours(next);
                if (dailyHoursCut > next) onChangeCutHours(next);
              }}
              className="w-full accent-[var(--sage)] min-h-[36px] cursor-pointer"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="daily-cut-range" className="text-[13px] font-medium text-[var(--ink)]">
                Realistic daily reclaim
              </label>
              <span className="num text-[14px] font-semibold text-[var(--sage-strong)]">
                -{dailyHoursCut.toFixed(1)}h / day
              </span>
            </div>
            <input
              id="daily-cut-range"
              type="range"
              min={0.5}
              max={maxCut}
              step={0.5}
              value={Math.min(dailyHoursCut, maxCut)}
              onChange={(e) => onChangeCutHours(Number(e.target.value))}
              className="w-full accent-[var(--sage)] min-h-[36px] cursor-pointer"
            />
          </div>
        </div>

        {/* Live Reclaimed Life Value Calculator */}
        <div className="pt-4 border-t border-[var(--border-subtle)] space-y-3">
          <p className="text-[12px] text-[var(--ink-muted)]">
            Reclaimed life value · cutting {reclaimed.dailyHoursCut.toFixed(1)}h per day
          </p>
          <div className="grid grid-cols-3 gap-3 sm:gap-5">
            <div>
              <p className="num text-[22px] sm:text-[26px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                {reclaimed.yearlyHours}
              </p>
              <p className="text-[12px] text-[var(--ink-secondary)]">hours / year</p>
            </div>
            <div>
              <p className="num text-[22px] sm:text-[26px] font-bold tracking-[-0.02em] text-[var(--sage-strong)]">
                ~{reclaimed.booksRead}
              </p>
              <p className="text-[12px] text-[var(--ink-secondary)]">books read</p>
            </div>
            <div>
              <p className="num text-[22px] sm:text-[26px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                ~{reclaimed.deepWorkSessions}
              </p>
              <p className="text-[12px] text-[var(--ink-secondary)]">deep sessions</p>
            </div>
          </div>
          <p className="text-[12px] text-[var(--ink-muted)]">
            About <span className="num font-medium text-[var(--ink-secondary)]">{reclaimed.daysReclaimed}</span> full waking days returned to you each year.
          </p>
        </div>
      </div>

      <div className="flex items-center justify-end">
        <button
          type="button"
          onClick={onNext}
          className="calm-btn-primary min-h-[48px] px-6 rounded-xl text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer w-full sm:w-auto"
        >
          <span>Continue</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </section>
  );
}
