import { memo, useEffect, useState } from 'react';
import { ArrowRight, ShieldAlert } from 'lucide-react';

interface InterceptViewProps {
  onOpenSos: (trigger: string) => void;
  onOpenFocus: () => void;
  onReturnToday: () => void;
}

const PULL_REASONS = [
  'Boredom',
  'Stress or anxiety',
  'Habit loop',
  'Tired late night',
  'Avoidance',
] as const;

export const InterceptView = memo(function InterceptView({
  onOpenSos,
  onOpenFocus,
  onReturnToday,
}: InterceptViewProps) {
  const [countdown, setCountdown] = useState(10);
  const [reason, setReason] = useState('');
  const [pausedDone, setPausedDone] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          setPausedDone(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <main className="obsidian-canvas min-h-[100dvh] px-5 py-10 flex items-center justify-center">
      <div className="obsidian-grain" aria-hidden="true" />
      <section className="relative z-[1] calm-card rounded-3xl w-full max-w-md p-6 sm:p-8 space-y-6 text-center">
        <div className="mx-auto w-12 h-12 rounded-2xl bg-[var(--terracotta-soft)] border border-[var(--terracotta-border)] flex items-center justify-center">
          <ShieldAlert className="w-6 h-6 text-[var(--terracotta)]" strokeWidth={1.9} aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-[var(--ink)] [text-wrap:balance]">
            Pause for one breath.
          </h1>
          <p className="text-[14px] text-[var(--ink-secondary)] leading-relaxed">
            You asked EloHabit to step in before opening a distracting app or site.
          </p>
        </div>

        <div className="rounded-2xl calm-well py-4 px-5">
          <span className="num text-[42px] font-semibold tracking-[-0.04em] text-[var(--ink)] leading-none">
            {pausedDone ? '0' : countdown}s
          </span>
          <p className="text-[12px] text-[var(--ink-secondary)] mt-1.5">
            {pausedDone ? 'Goal met — close this tab and live offline.' : 'Take one slow exhale before choosing.'}
          </p>
        </div>

        <div className="space-y-2 text-left">
          <p className="text-[12px] font-medium text-[var(--ink-secondary)]">
            What pulled you here?
          </p>
          <div className="flex flex-wrap gap-2">
            {PULL_REASONS.map((item) => {
              const active = reason === item;
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setReason(active ? '' : item)}
                  className={`min-h-[38px] px-3 rounded-lg border text-[12px] font-medium transition-ui cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[var(--btn-primary-bg)] border-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)]'
                      : 'calm-well text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={() => onOpenSos(reason || 'Habit loop')}
            data-testid="intercept-sos-btn"
            className="calm-btn-primary w-full min-h-[48px] px-5 rounded-xl text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-ui cursor-pointer whitespace-nowrap"
          >
            Ride out the urge (90s)
            <ArrowRight className="w-4 h-4" strokeWidth={2.2} aria-hidden="true" />
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenFocus}
              className="calm-btn-secondary min-h-[44px] px-3 rounded-xl text-[13px] font-medium transition-ui cursor-pointer whitespace-nowrap"
            >
              Start Focus
            </button>
            <button
              type="button"
              onClick={onReturnToday}
              className="calm-btn-secondary min-h-[44px] px-3 rounded-xl text-[13px] font-medium transition-ui cursor-pointer whitespace-nowrap"
            >
              Back to Today
            </button>
          </div>
        </div>
      </section>
    </main>
  );
});
