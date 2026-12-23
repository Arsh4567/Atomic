import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Check, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { FocusSessionRecord } from '../types';

interface FocusViewProps {
  sessions: FocusSessionRecord[];
  onCompleteSession: (record: FocusSessionRecord) => void;
}

const PRESET_MINUTES = [15, 25, 50] as const;

function playCalmBell(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const partials = [
      { freq: 392, gain: 0.14, decay: 2.4 },
      { freq: 784, gain: 0.06, decay: 1.5 },
    ];

    for (const p of partials) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(p.gain, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + p.decay + 0.05);
    }

    window.setTimeout(() => {
      void ctx.close();
    }, 2800);
  } catch {
    // Ignore audio context errors when autoplay is blocked
  }
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const FocusView = memo(function FocusView({
  sessions,
  onCompleteSession,
}: FocusViewProps) {
  const [selectedMinutes, setSelectedMinutes] = useState<number>(25);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(25 * 60);
  const [running, setRunning] = useState<boolean>(false);
  const [completed, setCompleted] = useState<boolean>(false);
  const [intention, setIntention] = useState<string>('');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const endTimeRef = useRef<number | null>(null);
  const intentionRef = useRef<string>(intention);
  const selectedRef = useRef<number>(selectedMinutes);
  const soundRef = useRef<boolean>(soundEnabled);

  intentionRef.current = intention;
  selectedRef.current = selectedMinutes;
  soundRef.current = soundEnabled;

  const totalSeconds = Math.max(60, selectedMinutes * 60);
  const progress = Math.max(0, Math.min(1, 1 - remainingSeconds / totalSeconds));

  const finishSession = useCallback(() => {
    setRunning(false);
    setCompleted(true);
    setRemainingSeconds(0);
    endTimeRef.current = null;
    if (soundRef.current) {
      playCalmBell();
    }
    const record: FocusSessionRecord = {
      id: `focus-${Date.now()}`,
      completedAt: new Date().toISOString(),
      durationMinutes: selectedRef.current,
      intention: intentionRef.current.trim() || 'Focused work block',
    };
    onCompleteSession(record);
  }, [onCompleteSession]);

  useEffect(() => {
    if (!running) return;
    if (endTimeRef.current === null) {
      endTimeRef.current = Date.now() + remainingSeconds * 1000;
    }

    const id = window.setInterval(() => {
      if (endTimeRef.current === null) return;
      const secsLeft = Math.ceil((endTimeRef.current - Date.now()) / 1000);
      if (secsLeft <= 0) {
        window.clearInterval(id);
        finishSession();
      } else {
        setRemainingSeconds(secsLeft);
      }
    }, 250);

    return () => window.clearInterval(id);
  }, [running, remainingSeconds, finishSession]);

  const handleToggleRun = useCallback(() => {
    if (completed) {
      setCompleted(false);
      setRemainingSeconds(selectedMinutes * 60);
      endTimeRef.current = Date.now() + selectedMinutes * 60 * 1000;
      setRunning(true);
      return;
    }
    if (running) {
      setRunning(false);
      endTimeRef.current = null;
    } else {
      endTimeRef.current = Date.now() + remainingSeconds * 1000;
      setRunning(true);
    }
  }, [completed, running, remainingSeconds, selectedMinutes]);

  const handleReset = useCallback(() => {
    setRunning(false);
    setCompleted(false);
    endTimeRef.current = null;
    setRemainingSeconds(selectedMinutes * 60);
  }, [selectedMinutes]);

  const handlePickPreset = useCallback((mins: number) => {
    setRunning(false);
    setCompleted(false);
    endTimeRef.current = null;
    setSelectedMinutes(mins);
    setRemainingSeconds(mins * 60);
  }, []);

  // Keyboard shortcuts: Space (toggle), R (reset) when not typing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        handleToggleRun();
      } else if (e.key === 'r' || e.key === 'R') {
        handleReset();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleToggleRun, handleReset]);

  const ringSize = 232;
  const strokeW = 6;
  const radius = (ringSize - strokeW * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  const todayPrefix = new Date().toISOString().slice(0, 10);
  const todaySessions = sessions.filter((s) => s.completedAt.startsWith(todayPrefix));
  const todayMinutes = todaySessions.reduce((sum, s) => sum + s.durationMinutes, 0);

  return (
    <div className="space-y-6 max-w-3xl mx-auto animate-panel-in">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
        <div>
          <h1 className="text-[22px] sm:text-[24px] font-semibold tracking-[-0.02em] text-[var(--ink)] [text-wrap:balance]">
            Focus timer
          </h1>
          <p className="text-[13px] text-[var(--ink-secondary)] mt-0.5">
            One task at a time. Space to start or pause, R to reset.
          </p>
        </div>
        <span className="num text-[12px] text-[var(--ink-secondary)] whitespace-nowrap">
          Today · {todaySessions.length} blocks · {todayMinutes}m
        </span>
      </div>

      <section className="calm-card rounded-3xl p-5 sm:p-8 flex flex-col items-center gap-6">
        {/* Preset segmented selector */}
        <div
          role="group"
          aria-label="Session length"
          className="inline-flex items-center gap-1 p-1 rounded-xl calm-well"
        >
          {PRESET_MINUTES.map((mins) => {
            const active = selectedMinutes === mins;
            return (
              <button
                key={mins}
                type="button"
                onClick={() => handlePickPreset(mins)}
                aria-pressed={active}
                className={`num min-h-[38px] px-4 rounded-lg text-[13px] font-medium transition-ui cursor-pointer whitespace-nowrap ${
                  active
                    ? 'calm-btn-primary font-semibold'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                }`}
              >
                {mins}m
              </button>
            );
          })}
        </div>

        {/* Calm Circular Timer */}
        <div className="relative w-[232px] h-[232px] flex items-center justify-center select-none">
          <svg
            width={ringSize}
            height={ringSize}
            viewBox={`0 0 ${ringSize} ${ringSize}`}
            fill="none"
            aria-hidden="true"
            className="block"
          >
            <circle
              cx={ringSize / 2}
              cy={ringSize / 2}
              r={radius}
              stroke="var(--ring-track)"
              strokeWidth={strokeW}
            />
            <circle
              cx={ringSize / 2}
              cy={ringSize / 2}
              r={radius}
              stroke={completed ? 'var(--sage)' : 'var(--slate)'}
              strokeWidth={strokeW}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              transform={`rotate(-90 ${ringSize / 2} ${ringSize / 2})`}
              style={{ transition: 'stroke-dashoffset 250ms linear' }}
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
            {completed ? (
              <Check className="w-10 h-10 text-[var(--sage)] mb-1" strokeWidth={2.2} aria-hidden="true" />
            ) : null}
            <span
              data-testid="focus-clock"
              className="num text-[48px] font-semibold tracking-[-0.04em] text-[var(--ink)] leading-none"
            >
              {formatClock(remainingSeconds)}
            </span>
            <span className="text-[12px] text-[var(--ink-secondary)] mt-2">
              {completed ? 'Session complete' : running ? 'Deep focus' : 'Ready'}
            </span>
          </div>
        </div>

        {/* Single-task intention */}
        <div className="w-full max-w-md space-y-1.5">
          <label
            htmlFor="focus-intention"
            className="block text-[12px] font-medium text-[var(--ink-secondary)]"
          >
            What single task are you doing?
          </label>
          <input
            id="focus-intention"
            type="text"
            value={intention}
            onChange={(e) => setIntention(e.target.value)}
            placeholder="e.g. Finish chapter 3 notes"
            className="calm-input w-full min-h-[44px] rounded-xl px-4 text-[14px]"
          />
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 w-full max-w-md">
          <button
            type="button"
            onClick={handleToggleRun}
            data-testid="focus-toggle-btn"
            className="calm-btn-primary flex-1 min-w-[140px] min-h-[48px] px-6 rounded-xl text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-ui cursor-pointer active:scale-[0.98] whitespace-nowrap"
          >
            {running ? (
              <>
                <Pause className="w-4 h-4" strokeWidth={2.2} aria-hidden="true" />
                Pause
              </>
            ) : (
              <>
                <Play className="w-4 h-4" strokeWidth={2.2} aria-hidden="true" />
                {completed ? 'Start again' : 'Start focus'}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset focus timer"
            className="calm-btn-secondary min-h-[48px] min-w-[48px] px-4 rounded-xl inline-flex items-center justify-center transition-ui cursor-pointer active:scale-[0.98]"
          >
            <RotateCcw className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            aria-label={soundEnabled ? 'Mute end bell' : 'Enable end bell'}
            aria-pressed={soundEnabled}
            className="calm-btn-secondary min-h-[48px] min-w-[48px] px-4 rounded-xl inline-flex items-center justify-center transition-ui cursor-pointer active:scale-[0.98]"
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 text-[var(--sage)]" strokeWidth={2} aria-hidden="true" />
            ) : (
              <VolumeX className="w-4 h-4 text-[var(--ink-secondary)]" strokeWidth={2} aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Stopping Cue when finished */}
        {completed && (
          <div
            role="status"
            data-testid="focus-stopping-cue"
            className="w-full max-w-md rounded-2xl p-4 text-center border border-[var(--sage-border)] bg-[var(--sage-soft)]"
          >
            <p className="text-[14px] font-semibold text-[var(--sage)]">
              Goal met — step away from this screen.
            </p>
            <p className="text-[12px] text-[var(--ink-secondary)] mt-1">
              Drink water, look into the distance for 20 seconds, and rest before your next block.
            </p>
          </div>
        )}
      </section>

      {/* Recent sessions list */}
      {sessions.length > 0 && (
        <section className="calm-card rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-baseline justify-between">
            <h2 className="text-[14px] font-semibold text-[var(--ink)]">Recent blocks</h2>
            <span className="num text-[12px] text-[var(--ink-secondary)]">
              {sessions.length} total
            </span>
          </div>
          <ul className="divide-y divide-[var(--border-subtle)]">
            {sessions.slice(0, 6).map((s) => (
              <li
                key={s.id}
                className="px-5 py-3 flex items-center justify-between gap-3 text-[13px]"
              >
                <span className="text-[var(--ink)] truncate">{s.intention}</span>
                <span className="num text-[12px] text-[var(--ink-secondary)] whitespace-nowrap shrink-0">
                  {s.durationMinutes}m · {new Date(s.completedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
});
