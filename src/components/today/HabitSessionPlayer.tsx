import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Pause, Play, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { getHabitSessionSeconds } from '../../data/habitsCatalog';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';
import type { Habit, HabitSystemStep } from '../../types';
import { playBreathChime } from '../../utils/chime';
import { AppEmoji } from '../ui/AppEmoji';

interface HabitSessionPlayerProps {
  habit: Habit | null;
  isPreview?: boolean;
  onComplete: (habitId: string, durationSeconds: number) => void;
  onClose: () => void;
}

const PHASE_LABELS = ['Get ready', 'Focus now', 'Keep going', 'Finish strong'] as const;

function buildStepsForHabit(habit: Habit): HabitSystemStep[] {
  if (Array.isArray(habit.steps) && habit.steps.length > 0) {
    return habit.steps;
  }
  const totalSec = getHabitSessionSeconds(habit);
  if (totalSec <= 90) {
    return [
      {
        id: `${habit.id}_exec`,
        title: habit.name,
        instruction: habit.actionSpec,
        durationSeconds: totalSec,
      },
    ];
  }
  const prepSec = Math.min(30, Math.max(15, Math.round(totalSec * 0.1)));
  const closeSec = Math.min(30, Math.max(15, Math.round(totalSec * 0.1)));
  const coreSec = Math.max(15, totalSec - prepSec - closeSec);
  return [
    {
      id: `${habit.id}_prep`,
      title: 'Get ready',
      instruction: `Remove distractions, settle your posture, and commit to: ${habit.name}.`,
      durationSeconds: prepSec,
    },
    {
      id: `${habit.id}_core`,
      title: 'Do the habit',
      instruction: habit.actionSpec,
      durationSeconds: coreSec,
    },
    {
      id: `${habit.id}_close`,
      title: 'Finish strong',
      instruction:
        habit.coreBenefit ||
        'Take two slow breaths and enjoy finishing this habit.',
      durationSeconds: closeSec,
    },
  ];
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function HabitSessionPlayer({
  habit,
  isPreview = false,
  onComplete,
  onClose,
}: HabitSessionPlayerProps) {
  const reducedMotion = usePrefersReducedMotion();
  const steps = useMemo(() => (habit ? buildStepsForHabit(habit) : []), [habit]);
  const totalDuration = useMemo(
    () => Math.max(1, steps.reduce((sum, s) => sum + s.durationSeconds, 0)),
    [steps]
  );

  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [running, setRunning] = useState(true);
  const [muted, setMuted] = useState(false);
  const [finished, setFinished] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const chimePlayedRef = useRef(false);

  const mutedRef = useRef(muted);
  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const runStartMsRef = useRef<number | null>(null);
  const accumulatedMsRef = useRef<number>(0);

  // Reset cleanly whenever a new habit opens
  useEffect(() => {
    accumulatedMsRef.current = 0;
    runStartMsRef.current = null;
    setElapsedSeconds(0);
    setRunning(true);
    setFinished(false);
    setConfirmExit(false);
    chimePlayedRef.current = false;
  }, [habit?.id, isPreview]);

  // Body scroll lock & Escape handler
  useEffect(() => {
    if (!habit) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (finished || isPreview) onClose();
        else setConfirmExit(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [habit, finished, isPreview, onClose]);

  useEffect(() => {
    if (!habit?.id || !running || finished) {
      runStartMsRef.current = null;
      return;
    }
    runStartMsRef.current = Date.now();

    const syncClock = () => {
      if (runStartMsRef.current === null) return;
      const totalMs = accumulatedMsRef.current + Math.max(0, Date.now() - runStartMsRef.current);
      const next = Math.min(totalDuration, Math.floor(totalMs / 1000));
      setElapsedSeconds(next);
      if (next >= totalDuration) {
        accumulatedMsRef.current = totalDuration * 1000;
        runStartMsRef.current = null;
        setRunning(false);
        setFinished(true);
        if (!mutedRef.current && !chimePlayedRef.current) {
          chimePlayedRef.current = true;
          playBreathChime('complete', true);
        }
      }
    };

    const id = window.setInterval(syncClock, 250);
    const onVisible = () => {
      if (document.visibilityState === 'visible') syncClock();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      if (runStartMsRef.current !== null) {
        accumulatedMsRef.current += Math.max(0, Date.now() - runStartMsRef.current);
        runStartMsRef.current = null;
      }
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [habit?.id, running, finished, totalDuration]);

  if (!habit) return null;

  const remaining = Math.max(0, totalDuration - elapsedSeconds);
  const progress = Math.min(1, elapsedSeconds / totalDuration);
  const bgPhase: 0 | 1 | 2 | 3 = finished
    ? 3
    : progress < 0.25
    ? 0
    : progress < 0.6
    ? 1
    : progress < 0.9
    ? 2
    : 3;

  // Locate current instruction step
  let cursor = 0;
  let currentStepIdx = 0;
  for (let i = 0; i < steps.length; i++) {
    cursor += steps[i].durationSeconds;
    if (elapsedSeconds < cursor || i === steps.length - 1) {
      currentStepIdx = i;
      break;
    }
  }
  const activeStep = steps[currentStepIdx] ?? steps[0];

  const radius = 108;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${habit.name} guided session`}
      data-testid="habit-session-player"
      data-phase={bgPhase}
      className="fixed inset-0 z-[80] always-dark text-[var(--ink)] session-backdrop flex flex-col justify-between overflow-hidden"
    >
      {/* Atmospheric drifting ambient orbs (pure CSS, compositor-only) */}
      {!reducedMotion && (
        <>
          <div
            aria-hidden="true"
            className="session-orb-a pointer-events-none fixed -top-24 -left-24 w-[420px] h-[420px] rounded-full opacity-25"
            style={{
              background:
                bgPhase === 2
                  ? 'radial-gradient(circle, rgba(229,177,101,0.38) 0%, transparent 70%)'
                  : 'radial-gradient(circle, rgba(107,201,163,0.34) 0%, transparent 70%)',
            }}
          />
          <div
            aria-hidden="true"
            className="session-orb-b pointer-events-none fixed -bottom-24 -right-24 w-[460px] h-[460px] rounded-full opacity-20"
            style={{
              background:
                bgPhase === 0
                  ? 'radial-gradient(circle, rgba(143,178,217,0.36) 0%, transparent 70%)'
                  : 'radial-gradient(circle, rgba(107,201,163,0.30) 0%, transparent 70%)',
            }}
          />
        </>
      )}

      {/* Top minimal chrome */}
      <header className="relative z-10 flex items-center justify-between px-5 py-4 sm:px-8 sm:py-5">
        <div className="flex items-center gap-3 min-w-0">
          <AppEmoji name={finished ? 'xp' : 'focus'} size={34} active={!finished && running} />
          <div className="min-w-0 space-y-0.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-secondary)]">
              {isPreview ? 'Preview' : `${habit.pillar} · ${habit.tierLabel}`}
            </p>
            <h2 className="text-[15px] sm:text-[17px] font-semibold text-[var(--ink)] truncate">
              {habit.name}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Unmute completion chime' : 'Mute completion chime'}
            className="w-10 h-10 rounded-full border border-[var(--border-strong)] bg-[var(--elevated)] hover:bg-[var(--surface-hover)] text-[var(--ink)] flex items-center justify-center transition-ui cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => {
              if (finished || isPreview) onClose();
              else setConfirmExit(true);
            }}
            aria-label="Exit session"
            className="w-10 h-10 rounded-full border border-[var(--border-strong)] bg-[var(--elevated)] hover:bg-[var(--surface-hover)] text-[var(--ink)] flex items-center justify-center transition-ui cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Center Stage: Radial Timer + Live Instruction */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-4 text-center max-w-2xl mx-auto w-full gap-7">
        <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--sage-strong)]">
          {finished ? 'Done' : PHASE_LABELS[bgPhase]}
        </span>

        {/* Radial SVG Ring */}
        <div className="relative w-[240px] h-[240px] sm:w-[264px] sm:h-[264px] flex items-center justify-center">
          <svg
            className="w-full h-full -rotate-90"
            viewBox="0 0 240 240"
            aria-hidden="true"
          >
            <circle
              cx="120"
              cy="120"
              r={radius}
              fill="none"
              stroke="var(--ring-track)"
              strokeWidth="4"
            />
            <circle
              cx="120"
              cy="120"
              r={radius}
              fill="none"
              stroke={finished ? 'var(--sage)' : bgPhase === 2 ? 'var(--amber)' : 'var(--sage)'}
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              style={{ transition: reducedMotion ? 'none' : 'stroke-dashoffset 850ms linear, stroke 900ms ease' }}
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center">
            {finished ? (
              <div className="reward-pop flex flex-col items-center gap-2">
                <AppEmoji name="xp" size={56} />
                <span className="num text-[14px] font-semibold text-[var(--ink)]">
                  {formatClock(totalDuration)} done
                </span>
              </div>
            ) : (
              <>
                <span
                  data-testid="session-clock"
                  className="num text-[44px] sm:text-[52px] font-semibold tracking-[-0.04em] text-[var(--ink)] leading-none"
                >
                  {formatClock(remaining)}
                </span>
                <span className="num text-[11.5px] text-[var(--ink-secondary)] mt-2">
                  Step {currentStepIdx + 1} / {steps.length}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Instruction card */}
        <div
          key={activeStep.id}
          className="animate-panel-in w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)]/80 backdrop-blur-md px-5 py-4 space-y-1.5"
        >
          <p className="text-[13px] font-semibold text-[var(--ink)]">
            {finished ? 'Verified' : activeStep.title}
          </p>
          <p className="text-[13.5px] sm:text-[14.5px] text-[var(--ink-secondary)] leading-relaxed max-w-xl mx-auto">
            {finished
              ? isPreview
                ? 'This is how your System protocols run with shifting backgrounds and timed steps.'
                : 'Timer completed. Lock in your session to keep your streak alive and earn Elo, XP, and Coins.'
              : activeStep.instruction}
          </p>
        </div>

        {/* Step dots */}
        {steps.length > 1 && (
          <div className="flex items-center gap-2" aria-label="Session steps">
            {steps.map((s, idx) => (
              <span
                key={s.id}
                title={s.title}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  idx < currentStepIdx || finished
                    ? 'w-6 bg-[var(--sage)]'
                    : idx === currentStepIdx
                    ? 'w-8 bg-[var(--ink)]'
                    : 'w-2 bg-[var(--border-strong)]'
                }`}
              />
            ))}
          </div>
        )}
      </main>

      {/* Bottom Controls */}
      <footer className="relative z-10 px-6 pb-8 pt-2 flex flex-col items-center gap-3">
        {finished ? (
          <button
            type="button"
            data-testid="session-finish-btn"
            onClick={() => {
              if (!isPreview) onComplete(habit.id, totalDuration);
              onClose();
            }}
            className="btn-shimmer min-h-[48px] px-7 rounded-full calm-btn-primary text-[14px] font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            {isPreview ? 'Close preview' : 'Complete'}
          </button>
        ) : (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                accumulatedMsRef.current = 0;
                runStartMsRef.current = Date.now();
                chimePlayedRef.current = false;
                setElapsedSeconds(0);
                setFinished(false);
                setRunning(true);
              }}
              aria-label="Restart timer"
              className="min-h-[46px] px-4 rounded-full calm-btn-secondary text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Restart
            </button>

            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              data-testid="session-pause-btn"
              className="min-h-[48px] px-7 rounded-full calm-btn-primary text-[14px] font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              {running ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
              {running ? 'Pause' : 'Resume'}
            </button>
          </div>
        )}

        {!finished && !isPreview && (
          <button
            type="button"
            onClick={() => {
              onComplete(habit.id, Math.max(elapsedSeconds, totalDuration));
              onClose();
            }}
            className="text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] underline underline-offset-2 cursor-pointer"
          >
            Already did this offline? Mark done
          </button>
        )}

        <p className="text-[11px] text-[var(--ink-muted)]">
          {isPreview
            ? 'Preview only — stats unchanged'
            : 'Complete timer to verify session'}
        </p>
      </footer>

      {/* Confirm exit sheet */}
      {confirmExit && (
        <div
          role="alertdialog"
          aria-modal="true"
          className="fixed inset-0 z-[90] bg-[var(--backdrop-scrim)] backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="animate-panel-in w-full max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-5 space-y-4 text-center shadow-[var(--shadow-modal)]">
            <h3 className="text-[16px] font-semibold text-[var(--ink)]">Leave early?</h3>
            <p className="text-[13px] text-[var(--ink-secondary)]">
              Progress on this timer will not be saved.
            </p>
            <div className="flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmExit(false)}
                className="min-h-[40px] px-4 rounded-xl calm-btn-secondary text-[13px] font-medium cursor-pointer"
              >
                Keep going
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-4 rounded-xl bg-[var(--terracotta)] text-[var(--ink-on-accent)] text-[13px] font-semibold cursor-pointer"
              >
                Exit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
}
