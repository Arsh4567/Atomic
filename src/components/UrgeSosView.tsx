import { memo, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, ShieldAlert, Wind } from 'lucide-react';
import { formatDateKey } from '../engine/eloEngine';
import { useCountdown } from '../hooks/useCountdown';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { getDailyUrgeTelemetry, loadUrgeEvents } from '../services/urgeService';
import type { UrgeLogEntry, UrgeOutcome } from '../types';
import { PageHeader } from './ui/PageHeader';
import { UrgeTelemetryStrip } from './urge/UrgeTelemetryStrip';

interface UrgeSosViewProps {
  logs: UrgeLogEntry[];
  todayDate?: string;
  initialTrigger?: string;
  onLogUrge: (entry: UrgeLogEntry) => void;
  onGoToFocus: () => void;
  onOpenInterceptor?: () => void;
}

const TRIGGERS = [
  'Boredom',
  'Stress or anxiety',
  'Habit loop',
  'Tired late night',
  'Avoidance',
  'Social feed',
] as const;

const GROUNDING_STEPS = [
  'Name 3 objects you can see right now.',
  'Notice 2 things you can physically feel (chair, floor, fabric).',
  'Take 1 slow drink of cold water or stand up.',
] as const;

const WAVE_DURATION_SECONDS = 90;

function getBreathCue(cycleSecond: number): { label: string; scale: number } {
  // 4s inhale -> 2s hold -> 6s exhale (12s cycle)
  const t = cycleSecond % 12;
  if (t < 4) return { label: 'Breathe in slowly', scale: 1.0 + (t / 4) * 0.14 };
  if (t < 6) return { label: 'Hold gently', scale: 1.14 };
  return { label: 'Long exhale out', scale: 1.14 - ((t - 6) / 6) * 0.14 };
}

export const UrgeSosView = memo(function UrgeSosView({
  logs,
  todayDate,
  initialTrigger = '',
  onLogUrge,
  onGoToFocus,
  onOpenInterceptor,
}: UrgeSosViewProps) {
  const [waveComplete, setWaveComplete] = useState(false);
  const [checkedSteps, setCheckedSteps] = useState<boolean[]>([false, false, false]);
  const [selectedTrigger, setSelectedTrigger] = useState<string>(initialTrigger);
  const [loggedOutcome, setLoggedOutcome] = useState<UrgeOutcome | null>(null);
  const prefersReducedMotion = usePrefersReducedMotion();

  const {
    secondsLeft,
    running: waveRunning,
    start: startWave,
    pause: pauseWave,
    reset: resetWave,
  } = useCountdown({
    initialSeconds: WAVE_DURATION_SECONDS,
    onComplete: () => setWaveComplete(true),
  });

  useEffect(() => {
    if (initialTrigger) setSelectedTrigger(initialTrigger);
  }, [initialTrigger]);

  const elapsedCycle = Math.max(0, WAVE_DURATION_SECONDS - secondsLeft);
  const breath = getBreathCue(elapsedCycle);

  const handleRecordOutcome = (outcome: UrgeOutcome) => {
    const entry: UrgeLogEntry = {
      id: `urge-${Date.now()}`,
      timestamp: new Date().toISOString(),
      trigger: selectedTrigger || 'Unspecified',
      outcome,
      durationSeconds: elapsedCycle,
    };
    onLogUrge(entry);
    setLoggedOutcome(outcome);
  };

  const handleRestartWave = () => {
    resetWave(WAVE_DURATION_SECONDS);
    setWaveComplete(false);
    setLoggedOutcome(null);
    startWave(WAVE_DURATION_SECONDS);
  };

  const todayKey = todayDate ?? formatDateKey();
  const telemetry = useMemo(() => {
    const events = loadUrgeEvents();
    return getDailyUrgeTelemetry(events, todayKey);
  }, [logs, todayKey]);

  const surfedCount = logs.filter((l) => l.outcome === 'surfed' || l.outcome === 'redirected').length;

  return (
    <div className="space-y-5 animate-panel-in">
      <PageHeader
        emoji="sos"
        title="SOS"
        active={waveRunning}
        action={
          <span className="num px-3 py-1 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[11.5px] font-medium text-[var(--ink-secondary)] whitespace-nowrap">
            {surfedCount} ridden
          </span>
        }
      />

      <UrgeTelemetryStrip telemetry={telemetry} />

      {onOpenInterceptor && (
        <button
          type="button"
          onClick={onOpenInterceptor}
          data-testid="launch-interceptor-btn"
          className="calm-card w-full min-h-[54px] px-4 py-3 rounded-2xl flex items-center justify-between gap-3 text-left cursor-pointer transition-colors hover:bg-[var(--elevated)]"
        >
          <span className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[var(--sage-soft)] border border-[var(--sage-border)] flex items-center justify-center shrink-0">
              <ShieldAlert className="w-4 h-4 text-[var(--sage)]" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-[14px] font-semibold text-[var(--ink)] truncate">
                Open 60-Second Urge Interceptor
              </span>
              <span className="block text-[12px] text-[var(--ink-secondary)] truncate">
                Physiological Sigh · Panoramic Vision · Mirror · 3-3-3
              </span>
            </span>
          </span>
          <ArrowRight className="w-4 h-4 text-[var(--ink-muted)] shrink-0" aria-hidden="true" />
        </button>
      )}

      {/* 90-Second Wave Timer & Calm Breathing Pacer */}
      <section className="calm-card rounded-3xl p-5 sm:p-8 flex flex-col items-center text-center gap-6">
        <div
          className="relative w-48 h-48 rounded-full flex flex-col items-center justify-center border border-[var(--terracotta-border)] bg-[var(--terracotta-soft)]"
          style={{
            transform: waveRunning && !prefersReducedMotion ? `scale(${breath.scale.toFixed(3)})` : 'scale(1)',
            transition: prefersReducedMotion ? 'none' : 'transform 1000ms ease-in-out',
          }}
        >
          <Wind className="w-5 h-5 text-[var(--terracotta)] mb-2" strokeWidth={1.9} aria-hidden="true" />
          <span
            data-testid="sos-timer"
            className="num text-[44px] font-semibold tracking-[-0.04em] text-[var(--ink)] leading-none"
          >
            {secondsLeft}s
          </span>
          <span className="text-[12px] text-[var(--ink-secondary)] mt-2 px-3">
            {waveComplete
              ? 'Peak passed'
              : waveRunning
              ? breath.label
              : '4-2-6 breathing'}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 w-full max-w-sm">
          <button
            type="button"
            onClick={() => {
              if (waveComplete) {
                handleRestartWave();
              } else if (waveRunning) {
                pauseWave();
              } else {
                startWave();
              }
            }}
            data-testid="sos-wave-btn"
            className="calm-btn-primary flex-1 min-h-[48px] px-6 rounded-xl text-[14px] font-semibold transition-ui cursor-pointer active:scale-[0.98] whitespace-nowrap"
          >
            {waveComplete ? 'Run another 90s' : waveRunning ? 'Pause wave' : 'Start 90s wave'}
          </button>

          <button
            type="button"
            onClick={onGoToFocus}
            className="calm-btn-secondary min-h-[48px] px-4 rounded-xl text-[13px] font-medium transition-ui cursor-pointer whitespace-nowrap"
          >
            Shift to Focus
          </button>
        </div>

        {waveComplete && (
          <div
            role="status"
            data-testid="sos-stopping-cue"
            className="w-full max-w-md rounded-2xl p-4 border border-[var(--sage-border)] bg-[var(--sage-soft)] text-center"
          >
            <p className="text-[14px] font-semibold text-[var(--sage)]">
              Goal met — close this tab and live offline.
            </p>
            <p className="text-[12px] text-[var(--ink-secondary)] mt-1">
              You stayed steady through the crest. Leave the screen and do something physical.
            </p>
          </div>
        )}
      </section>

      {/* Quick Grounding Checklist */}
      <section className="calm-card rounded-2xl p-5 space-y-3">
        <h2 className="text-[14px] font-semibold text-[var(--ink)]">Quick grounding</h2>
        <ul className="space-y-2">
          {GROUNDING_STEPS.map((step, idx) => {
            const done = checkedSteps[idx];
            return (
              <li key={step}>
                <button
                  type="button"
                  aria-pressed={done}
                  onClick={() =>
                    setCheckedSteps((cur) => cur.map((v, i) => (i === idx ? !v : v)))
                  }
                  className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border text-left flex items-center gap-3 text-[13px] transition-ui cursor-pointer ${
                    done
                      ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--ink)]'
                      : 'calm-well text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                      done
                        ? 'bg-[var(--sage)] border-[var(--sage)] text-[var(--ink-on-accent)]'
                        : 'border-[var(--border-strong)]'
                    }`}
                  >
                    {done && <Check className="w-3.5 h-3.5" strokeWidth={2.6} />}
                  </span>
                  <span className={done ? 'line-through text-[var(--ink-secondary)]' : ''}>
                    {step}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Private Local Trigger & Outcome Log */}
      <section className="calm-card rounded-2xl p-5 space-y-4">
        <div className="space-y-1">
          <h2 className="text-[14px] font-semibold text-[var(--ink)]">Log this moment (local only)</h2>
          <p className="text-[12px] text-[var(--ink-secondary)]">
            No guilt, no scores docked. Stored only on your device so you can spot patterns.
          </p>
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="What triggered this urge">
          {TRIGGERS.map((trigger) => {
            const active = selectedTrigger === trigger;
            return (
              <button
                key={trigger}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedTrigger(active ? '' : trigger)}
                className={`min-h-[38px] px-3.5 rounded-lg border text-[12px] font-medium transition-ui cursor-pointer whitespace-nowrap ${
                  active
                    ? 'segment-active text-[var(--sage)]'
                    : 'calm-well text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                }`}
              >
                {trigger}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => handleRecordOutcome('surfed')}
            className="min-h-[44px] px-3 rounded-xl border border-[var(--sage-border)] bg-[var(--sage-soft)] text-[var(--sage)] text-[13px] font-semibold transition-ui cursor-pointer whitespace-nowrap"
          >
            Rode it out
          </button>
          <button
            type="button"
            onClick={() => handleRecordOutcome('redirected')}
            className="min-h-[44px] px-3 rounded-xl border border-[var(--slate-border)] bg-[var(--slate-soft)] text-[var(--slate)] text-[13px] font-semibold transition-ui cursor-pointer whitespace-nowrap"
          >
            Did something else
          </button>
          <button
            type="button"
            onClick={() => handleRecordOutcome('slipped')}
            className="calm-btn-secondary min-h-[44px] px-3 rounded-xl text-[13px] font-medium transition-ui cursor-pointer whitespace-nowrap"
          >
            Gave in (learn)
          </button>
        </div>

        {loggedOutcome && (
          <p role="status" className="text-[12px] font-medium text-[var(--sage)]">
            Saved locally. Close this tab and step away whenever you are ready.
          </p>
        )}

        {logs.length > 0 && (
          <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] pt-1">
            {logs.slice(0, 4).map((entry) => (
              <li
                key={entry.id}
                className="py-2.5 flex items-center justify-between gap-3 text-[12px]"
              >
                <span className="text-[var(--ink)] truncate">
                  {entry.trigger} ·{' '}
                  <span className="text-[var(--ink-secondary)]">
                    {entry.outcome === 'surfed'
                      ? 'Rode it out'
                      : entry.outcome === 'redirected'
                      ? 'Redirected'
                      : 'Slipped'}
                  </span>
                </span>
                <span className="num text-[var(--ink-secondary)] whitespace-nowrap shrink-0">
                  {new Date(entry.timestamp).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
});
