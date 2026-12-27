import { memo, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, Pause, Play, RotateCcw, Sparkles } from 'lucide-react';
import { formatDateKey } from '../engine/eloEngine';
import { useCountdown } from '../hooks/useCountdown';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import type { UrgeLogEntry, UrgeOutcome } from '../types';

interface UrgeSosViewProps {
  logs: UrgeLogEntry[];
  todayDate?: string;
  initialTrigger?: string;
  onLogUrge: (entry: UrgeLogEntry) => void;
  onGoToFocus: () => void;
  onOpenInterceptor?: () => void;
}

const TRIGGERS = [
  'Scrolling Reels',
  'YouTube Shorts',
  'Boredom',
  'Avoiding Study',
  'Stress',
  'Late Night',
] as const;

const SWAP_ACTIONS = [
  'Drink a full glass of water',
  'Do 10 pushups or stretch for 30s',
  'Put your phone in another room for 5 min',
] as const;

const RESET_SECONDS = 60;

function getBreathStep(elapsed: number): { label: string; sub: string; scale: number } {
  // Calm 10s cycle: 4s inhale -> 2s hold -> 4s exhale
  const t = elapsed % 10;
  if (t < 4) return { label: 'Breathe in', sub: 'Slowly through your nose', scale: 1.12 };
  if (t < 6) return { label: 'Hold gently', sub: 'Drop your shoulders', scale: 1.14 };
  return { label: 'Breathe out', sub: 'Long, slow exhale', scale: 0.96 };
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export const UrgeSosView = memo(function UrgeSosView({
  logs,
  todayDate,
  initialTrigger = '',
  onLogUrge,
  onGoToFocus,
}: UrgeSosViewProps) {
  const [selectedTrigger, setSelectedTrigger] = useState<string>(initialTrigger || TRIGGERS[0]);
  const [doneSwap, setDoneSwap] = useState<number | null>(null);
  const [timerFinished, setTimerFinished] = useState(false);
  const [outcomeSaved, setOutcomeSaved] = useState<UrgeOutcome | null>(null);
  const prefersReducedMotion = usePrefersReducedMotion();

  const { secondsLeft, running, start, pause, reset } = useCountdown({
    initialSeconds: RESET_SECONDS,
    onComplete: () => setTimerFinished(true),
  });

  useEffect(() => {
    if (initialTrigger) setSelectedTrigger(initialTrigger);
  }, [initialTrigger]);

  const elapsed = Math.max(0, RESET_SECONDS - secondsLeft);
  const breath = getBreathStep(elapsed);
  const progress = Math.min(1, elapsed / RESET_SECONDS);

  const activeDate = todayDate ?? formatDateKey();
  const beatenToday = useMemo(() => {
    return logs.filter((l) => {
      const dt = new Date(l.timestamp);
      const localDay = Number.isNaN(dt.getTime()) ? l.timestamp.slice(0, 10) : formatDateKey(dt);
      return localDay === activeDate && (l.outcome === 'surfed' || l.outcome === 'redirected');
    }).length;
  }, [logs, activeDate]);

  const handleSaveOutcome = (outcome: UrgeOutcome) => {
    const entry: UrgeLogEntry = {
      id: `urge_${Date.now().toString(36)}`,
      timestamp: new Date().toISOString(),
      trigger: selectedTrigger || 'Habit loop',
      outcome,
      durationSeconds: Math.max(10, elapsed || RESET_SECONDS),
      targetApp: selectedTrigger,
      eventOutcome: outcome === 'surfed' ? 'surfed' : 'honest_slip_only',
      positiveCargoAction: doneSwap !== null ? SWAP_ACTIONS[doneSwap] : undefined,
    };
    onLogUrge(entry);
    setOutcomeSaved(outcome);
    pause();
  };

  const handleRestart = () => {
    reset();
    setTimerFinished(false);
    setOutcomeSaved(null);
    setDoneSwap(null);
  };

  const ringRadius = 74;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const strokeDashoffset = ringCircumference * (1 - progress);

  return (
    <div className="space-y-5 animate-panel-in">
      {/* Header */}
      <header className="flex items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/icons/urge-shield.webp"
            alt="Urge SOS shield"
            width={44}
            height={44}
            className="w-11 h-11 object-contain shrink-0 select-none"
          />
          <div className="min-w-0">
            <h1 className="text-[22px] sm:text-[24px] font-semibold tracking-[-0.03em] text-[var(--ink)] leading-tight">
              Pause &amp; Reset
            </h1>
            <p className="text-[13px] text-[var(--ink-secondary)]">
              Most urges peak and fade in 60 seconds.
            </p>
          </div>
        </div>

        {beatenToday > 0 && (
          <span className="px-2.5 py-1 rounded-full bg-[var(--sage-soft)] border border-[var(--sage-border)] text-[var(--sage-strong)] text-[11.5px] font-semibold num shrink-0">
            {beatenToday} won today
          </span>
        )}
      </header>

      {/* Main 60s Breathing Reset Card */}
      <section className="calm-card rounded-2xl p-6 flex flex-col items-center text-center space-y-5">
        <div className="relative w-44 h-44 flex items-center justify-center">
          {/* Calm breathing aura */}
          <div
            aria-hidden="true"
            className="absolute inset-4 rounded-full bg-[var(--terracotta-soft)] transition-transform duration-1000 ease-in-out"
            style={{
              transform: running && !prefersReducedMotion ? `scale(${breath.scale})` : 'scale(1)',
            }}
          />

          {/* SVG Progress Ring */}
          <svg className="w-44 h-44 -rotate-90" viewBox="0 0 176 176" aria-hidden="true">
            <circle
              cx="88"
              cy="88"
              r={ringRadius}
              fill="none"
              stroke="var(--ring-track)"
              strokeWidth="6"
            />
            <circle
              cx="88"
              cy="88"
              r={ringRadius}
              fill="none"
              stroke={timerFinished ? 'var(--sage)' : 'var(--terracotta)'}
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-[stroke-dashoffset] duration-500 ease-linear"
            />
          </svg>

          {/* Center Readout */}
          <div className="absolute inset-0 flex flex-col items-center justify-center px-4">
            <span className="num text-[34px] font-semibold tracking-[-0.03em] text-[var(--ink)] leading-none">
              {formatClock(secondsLeft)}
            </span>
            <span className="text-[12.5px] font-medium text-[var(--ink-secondary)] mt-1.5">
              {timerFinished ? 'Wave passed' : running ? breath.label : 'Ready when you are'}
            </span>
          </div>
        </div>

        <p className="text-[13px] text-[var(--ink-muted)] max-w-xs">
          {timerFinished
            ? 'You created space between the urge and your action. Choose your next move.'
            : running
            ? breath.sub
            : 'Tap Start and just breathe for 60 seconds before deciding.'}
        </p>

        {/* Controls */}
        <div className="flex items-center justify-center gap-2.5 w-full max-w-xs">
          {!timerFinished ? (
            <>
              <button
                type="button"
                onClick={() => (running ? pause() : start())}
                className="flex-1 min-h-[44px] px-5 rounded-xl calm-btn-primary text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {running ? (
                  <>
                    <Pause className="w-4 h-4" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current" />
                    {elapsed > 0 ? 'Resume' : 'Start 60s Reset'}
                  </>
                )}
              </button>
              {elapsed > 0 && (
                <button
                  type="button"
                  onClick={handleRestart}
                  aria-label="Reset timer"
                  className="min-h-[44px] w-11 rounded-xl calm-btn-secondary flex items-center justify-center cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={handleRestart}
              className="min-h-[40px] px-4 rounded-xl calm-btn-secondary text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Run another 60s
            </button>
          )}
        </div>
      </section>

      {/* Step 2: Name the Trigger */}
      <section className="calm-card rounded-2xl p-4 sm:p-5 space-y-3">
        <h2 className="text-[13.5px] font-semibold text-[var(--ink)]">
          What pulled you toward the urge?
        </h2>
        <div className="flex flex-wrap gap-2">
          {TRIGGERS.map((t) => {
            const active = selectedTrigger === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setSelectedTrigger(t)}
                className={`min-h-[34px] px-3 rounded-full text-[12.5px] font-medium border transition-ui cursor-pointer ${
                  active
                    ? 'bg-[var(--terracotta-soft)] border-[var(--terracotta-border)] text-[var(--terracotta-strong)]'
                    : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                }`}
              >
                {t}
              </button>
            );
          })}
        </div>
      </section>

      {/* Step 3: Instant Physical Swap */}
      <section className="calm-card rounded-2xl p-4 sm:p-5 space-y-3">
        <h2 className="text-[13.5px] font-semibold text-[var(--ink)]">
          Pick 1 quick reset action
        </h2>
        <div className="space-y-2">
          {SWAP_ACTIONS.map((action, idx) => {
            const checked = doneSwap === idx;
            return (
              <button
                key={action}
                type="button"
                onClick={() => setDoneSwap(checked ? null : idx)}
                className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border text-left text-[13px] font-medium flex items-center justify-between gap-3 transition-ui cursor-pointer ${
                  checked
                    ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--sage-strong)]'
                    : 'bg-[var(--inset-well)] border-[var(--border-subtle)] text-[var(--ink)] hover:border-[var(--border-strong)]'
                }`}
              >
                <span>{action}</span>
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border ${
                    checked
                      ? 'bg-[var(--sage)] border-[var(--sage)] text-[var(--ink-on-accent)]'
                      : 'border-[var(--border-strong)]'
                  }`}
                >
                  {checked && <Check className="w-3 h-3" strokeWidth={2.5} />}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Step 4: Log Outcome & Redirect */}
      {outcomeSaved ? (
        <section className="calm-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 border-[var(--sage-border)]">
          <div className="flex items-start gap-2.5">
            <Sparkles className="w-5 h-5 text-[var(--sage)] shrink-0 mt-0.5" />
            <div>
              <p className="text-[14.5px] font-semibold text-[var(--ink)]">
                {outcomeSaved === 'surfed'
                  ? 'Nice win. You broke the automatic loop.'
                  : 'Honest reset logged. No guilt, move forward.'}
              </p>
              <p className="text-[12.5px] text-[var(--ink-secondary)] mt-0.5">
                Channel this energy into a quick study or focus block.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onGoToFocus}
            className="min-h-[40px] px-4 rounded-xl calm-btn-primary text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            Open Study Timer
            <ArrowRight className="w-4 h-4" />
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => handleSaveOutcome('surfed')}
            className="min-h-[46px] px-4 rounded-xl bg-[var(--sage)] hover:bg-[var(--sage-strong)] text-[var(--ink-on-accent)] text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-ui cursor-pointer"
          >
            <Check className="w-4 h-4" strokeWidth={2.4} />
            I beat the urge
          </button>
          <button
            type="button"
            onClick={() => handleSaveOutcome('slipped')}
            className="min-h-[46px] px-4 rounded-xl calm-btn-secondary text-[13.5px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            I slipped, reset cleanly
          </button>
        </div>
      )}
    </div>
  );
});
