import { memo, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  MAX_FOCUS_HOURS,
  combineFocusHMS,
  formatDurationSummary,
  formatEndsAtTime,
  formatFocusClock,
  splitFocusHMS,
  type FocusTimerController,
} from '../hooks/useFocusTimer';
import { getSessionLocalDate } from '../services/focusService';
import type { AuthRole } from '../services/permissions';
import type { FocusSessionRecord, FocusSoundPreset } from '../types';
import { formatDateKey } from '../engine/eloEngine';

interface FocusViewProps {
  sessions: FocusSessionRecord[];
  todayDate?: string;
  focusTimer: FocusTimerController;
  role?: AuthRole;
  onSignIn?: () => void;
  onCompleteSession?: (record: FocusSessionRecord) => void;
  onUpdateResumeNote?: (sessionId: string, note: string) => void;
}

const QUICK_PRESETS = [
  { seconds: 5 * 60, label: '5m' },
  { seconds: 15 * 60, label: '15m' },
  { seconds: 25 * 60, label: '25m' },
  { seconds: 45 * 60, label: '45m' },
  { seconds: 60 * 60, label: '1h' },
  { seconds: 2 * 60 * 60, label: '2h' },
] as const;

const QUICK_ADDS = [
  { delta: 60, label: '+1m' },
  { delta: 5 * 60, label: '+5m' },
  { delta: 15 * 60, label: '+15m' },
] as const;

const SOUND_OPTIONS: { id: FocusSoundPreset; label: string }[] = [
  { id: 'none', label: 'Silent' },
  { id: 'brown', label: 'Brown Noise' },
  { id: 'pink', label: 'Soft Rain' },
  { id: 'gamma_40hz', label: '40Hz Focus' },
];

const DIAL_RADIUS = 96;
const DIAL_CIRCUMFERENCE = 2 * Math.PI * DIAL_RADIUS;
const DIAL_TICKS = Array.from({ length: 60 }, (_, i) => i);

type SegmentKey = 'hours' | 'minutes' | 'seconds';

interface TimeColumnProps {
  label: string;
  value: number;
  max: number;
  disabled?: boolean;
  onChange: (next: number) => void;
  onStep: (delta: number) => void;
  onEnter: () => void;
}

function TimeColumn({
  label,
  value,
  max,
  disabled,
  onChange,
  onStep,
  onEnter,
}: TimeColumnProps) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() => String(value).padStart(2, '0'));
  const columnRef = useRef<HTMLDivElement | null>(null);
  const onStepRef = useRef(onStep);
  onStepRef.current = onStep;
  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;

  useEffect(() => {
    if (!focused) {
      setDraft(String(value).padStart(2, '0'));
    }
  }, [value, focused]);

  useEffect(() => {
    const el = columnRef.current;
    if (!el) return;
    const onNativeWheel = (e: globalThis.WheelEvent) => {
      if (disabledRef.current) return;
      e.preventDefault();
      if (Math.abs(e.deltaY) < 4) return;
      onStepRef.current(e.deltaY < 0 ? 1 : -1);
    };
    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', onNativeWheel);
  }, []);

  const commitDraft = useCallback(
    (raw: string) => {
      const digits = raw.replace(/\D/g, '');
      if (digits === '') {
        onChange(0);
        setDraft('00');
        return;
      }
      const parsed = Math.min(max, Math.max(0, Number.parseInt(digits, 10)));
      onChange(parsed);
      setDraft(String(parsed).padStart(2, '0'));
    },
    [max, onChange]
  );

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      onStep(1);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      onStep(-1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      commitDraft(draft);
      onEnter();
    }
  };

  return (
    <div
      ref={columnRef}
      className="flex flex-col items-center select-none"
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() => onStep(1)}
        aria-label={`Increase ${label}`}
        className="w-11 h-8 rounded-xl flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--elevated)] active:scale-90 transition-ui disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
      >
        <ChevronUp className="w-4 h-4" strokeWidth={2.2} />
      </button>

      <input
        type="text"
        inputMode="numeric"
        maxLength={2}
        disabled={disabled}
        value={focused ? draft : String(value).padStart(2, '0')}
        aria-label={`${label} (0 to ${max})`}
        onFocus={(e) => {
          setFocused(true);
          setDraft(String(value).padStart(2, '0'));
          requestAnimationFrame(() => e.target.select());
        }}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, '').slice(0, 2);
          setDraft(digits);
          if (digits !== '') {
            const parsed = Math.min(max, Math.max(0, Number.parseInt(digits, 10)));
            onChange(parsed);
          } else {
            onChange(0);
          }
        }}
        onBlur={() => {
          setFocused(false);
          commitDraft(draft);
        }}
        onKeyDown={handleKeyDown}
        className="focus-digit-input num w-[72px] sm:w-[88px] h-[66px] sm:h-[78px] rounded-2xl text-center text-[42px] sm:text-[52px] font-semibold tracking-[-0.04em] leading-none"
      />

      <button
        type="button"
        disabled={disabled}
        onClick={() => onStep(-1)}
        aria-label={`Decrease ${label}`}
        className="w-11 h-8 rounded-xl flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--elevated)] active:scale-90 transition-ui disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
      >
        <ChevronDown className="w-4 h-4" strokeWidth={2.2} />
      </button>

      <span className="text-[10.5px] uppercase tracking-[0.12em] font-medium text-[var(--ink-muted)] mt-0.5">
        {label}
      </span>
    </div>
  );
}

export const FocusView = memo(function FocusView({
  sessions,
  todayDate,
  focusTimer,
}: FocusViewProps) {
  const {
    selectedSeconds,
    taskName,
    soundPreset,
    volume,
    justFinished,
    secondsLeft,
    totalSeconds,
    running,
    canStart,
    setDurationSeconds,
    addSeconds,
    setTaskName,
    setSoundPreset,
    setVolume,
    toggleRun,
    resetTimer,
  } = focusTimer;

  const [editingWhilePaused, setEditingWhilePaused] = useState(false);

  const todayKey = todayDate ?? formatDateKey();
  const { todayMinutes, recentSessions } = useMemo(() => {
    const valid = sessions.filter((s) => s.status !== 'abandoned' && s.kind !== 'nsdr');
    const mins = valid
      .filter((s) => getSessionLocalDate(s) === todayKey)
      .reduce((sum, s) => sum + s.durationMinutes, 0);
    return { todayMinutes: mins, recentSessions: valid.slice(0, 3) };
  }, [sessions, todayKey]);

  const elapsed = Math.max(0, totalSeconds - secondsLeft);
  const isMidSession = elapsed > 0 && secondsLeft > 0 && !justFinished;
  const showDial = running || justFinished || (isMidSession && !editingWhilePaused);

  useEffect(() => {
    if (running) setEditingWhilePaused(false);
  }, [running]);

  const { hours, minutes, seconds } = splitFocusHMS(selectedSeconds);
  const isMaxed24 = hours >= MAX_FOCUS_HOURS;

  const updateSegment = useCallback(
    (segment: SegmentKey, nextVal: number) => {
      const nextHours = segment === 'hours' ? nextVal : hours;
      const nextMinutes = segment === 'minutes' ? nextVal : minutes;
      const nextSeconds = segment === 'seconds' ? nextVal : seconds;
      setDurationSeconds(combineFocusHMS(nextHours, nextMinutes, nextSeconds));
    },
    [hours, minutes, seconds, setDurationSeconds]
  );

  const stepSegment = useCallback(
    (segment: SegmentKey, delta: number) => {
      if (segment === 'hours') {
        const next = (hours + delta + (MAX_FOCUS_HOURS + 1)) % (MAX_FOCUS_HOURS + 1);
        updateSegment('hours', next);
        return;
      }
      if (isMaxed24) return;
      const cur = segment === 'minutes' ? minutes : seconds;
      const next = (cur + delta + 60) % 60;
      updateSegment(segment, next);
    },
    [hours, minutes, seconds, isMaxed24, updateSegment]
  );

  const progress = totalSeconds > 0 ? Math.min(1, elapsed / totalSeconds) : 0;
  const strokeDashoffset = DIAL_CIRCUMFERENCE * (1 - progress);
  const dotAngleRad = progress * 2 * Math.PI - Math.PI / 2;
  const dotX = 112 + DIAL_RADIUS * Math.cos(dotAngleRad);
  const dotY = 112 + DIAL_RADIUS * Math.sin(dotAngleRad);

  const endsAtLabel = useMemo(() => {
    if (showDial) {
      return secondsLeft > 0 ? formatEndsAtTime(secondsLeft) : null;
    }
    return selectedSeconds > 0 ? formatEndsAtTime(selectedSeconds) : null;
  }, [showDial, secondsLeft, selectedSeconds]);

  const activeClockLabel = formatFocusClock(secondsLeft);
  const isLongClock = secondsLeft >= 3600;

  return (
    <div className="space-y-5 animate-panel-in">
      {/* Header */}
      <header className="flex items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/icons/focus-timer.webp"
            alt="Study focus timer"
            width={44}
            height={44}
            className="w-11 h-11 object-contain shrink-0 select-none"
          />
          <div className="min-w-0">
            <h1 className="text-[22px] sm:text-[24px] font-semibold tracking-[-0.03em] text-[var(--ink)] leading-tight">
              Study Focus
            </h1>
            <p className="text-[13px] text-[var(--ink-secondary)]">
              Type or dial any time from 0:00:00 to 24:00:00.
            </p>
          </div>
        </div>

        <span className="px-2.5 py-1 rounded-full bg-[var(--sage-soft)] border border-[var(--sage-border)] text-[var(--sage-strong)] text-[11.5px] font-semibold num shrink-0">
          {todayMinutes}m today
        </span>
      </header>

      {/* Minimalist Deeper Timer Stage */}
      <section
        className="focus-stage rounded-3xl p-5 sm:p-7 space-y-5"
        data-running={running ? 'true' : 'false'}
      >
        <div className="focus-stage-aura" aria-hidden="true" />

        <div className="relative z-10 space-y-5">
          {/* Task Intention Input */}
          <div className="max-w-sm mx-auto">
            <input
              type="text"
              maxLength={80}
              placeholder="What are you focusing on?"
              value={taskName}
              onChange={(e) => setTaskName(e.target.value)}
              className="calm-input w-full min-h-[40px] rounded-full px-4 text-[13px] text-center bg-transparent"
            />
          </div>

          {!showDial ? (
            /* Clock-App HH : MM : SS Picker Mode */
            <div key="picker" className="focus-stage-swap space-y-5">
              <div
                className="flex items-center justify-center gap-1 sm:gap-2 py-2"
                role="group"
                aria-label="Timer duration picker"
              >
                <TimeColumn
                  label="Hours"
                  value={hours}
                  max={MAX_FOCUS_HOURS}
                  onChange={(v) => updateSegment('hours', v)}
                  onStep={(d) => stepSegment('hours', d)}
                  onEnter={() => {
                    if (canStart) toggleRun();
                  }}
                />

                <span
                  aria-hidden="true"
                  className="num text-[34px] sm:text-[42px] font-light text-[var(--ink-muted)] pb-5 leading-none select-none"
                >
                  :
                </span>

                <TimeColumn
                  label="Minutes"
                  value={minutes}
                  max={59}
                  disabled={isMaxed24}
                  onChange={(v) => updateSegment('minutes', v)}
                  onStep={(d) => stepSegment('minutes', d)}
                  onEnter={() => {
                    if (canStart) toggleRun();
                  }}
                />

                <span
                  aria-hidden="true"
                  className="num text-[34px] sm:text-[42px] font-light text-[var(--ink-muted)] pb-5 leading-none select-none"
                >
                  :
                </span>

                <TimeColumn
                  label="Seconds"
                  value={seconds}
                  max={59}
                  disabled={isMaxed24}
                  onChange={(v) => updateSegment('seconds', v)}
                  onStep={(d) => stepSegment('seconds', d)}
                  onEnter={() => {
                    if (canStart) toggleRun();
                  }}
                />
              </div>

              {/* ETA / Hint line */}
              <div className="flex items-center justify-center gap-1.5 text-[12px] text-[var(--ink-muted)]">
                <Clock className="w-3.5 h-3.5 opacity-75" aria-hidden="true" />
                {canStart && endsAtLabel ? (
                  <span>
                    {formatDurationSummary(selectedSeconds)} · Ends at{' '}
                    <span className="num text-[var(--ink-secondary)] font-medium">
                      {endsAtLabel}
                    </span>
                  </span>
                ) : (
                  <span>Set a time from 0:00:01 to 24:00:00</span>
                )}
              </div>

              {/* Quick Presets */}
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {QUICK_PRESETS.map((p) => {
                  const active = selectedSeconds === p.seconds;
                  return (
                    <button
                      key={p.seconds}
                      type="button"
                      onClick={() => setDurationSeconds(p.seconds)}
                      className={`min-h-[34px] px-3 rounded-full text-[12px] font-medium num border transition-ui active:scale-95 cursor-pointer ${
                        active
                          ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--sage-strong)]'
                          : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>

              {/* Quick Add & Clear */}
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {QUICK_ADDS.map((q) => (
                  <button
                    key={q.delta}
                    type="button"
                    disabled={isMaxed24}
                    onClick={() => addSeconds(q.delta)}
                    className="min-h-[30px] px-2.5 rounded-full text-[11.5px] font-medium num border border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)] hover:border-[var(--border-strong)] transition-ui active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {q.label}
                  </button>
                ))}
                {selectedSeconds > 0 && (
                  <button
                    type="button"
                    onClick={() => setDurationSeconds(0)}
                    className="min-h-[30px] px-2.5 rounded-full text-[11.5px] font-medium border border-transparent text-[var(--ink-muted)] hover:text-[var(--ink)] transition-ui active:scale-95 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          ) : (
            /* Active Minimalist Clock Dial Mode */
            <div key="dial" className="focus-stage-swap flex flex-col items-center py-2">
              <div className="relative w-56 h-56 sm:w-60 sm:h-60 flex items-center justify-center">
                {justFinished && (
                  <span
                    aria-hidden="true"
                    className="focus-complete-pulse absolute inset-2 rounded-full border-2 border-[var(--sage)]"
                  />
                )}

                <svg
                  className="w-full h-full"
                  viewBox="0 0 224 224"
                  aria-hidden="true"
                >
                  {/* Subtle clock ticks */}
                  <g className="text-[var(--ink)]">
                    {DIAL_TICKS.map((tick) => {
                      const isMajor = tick % 5 === 0;
                      const angle = (tick / 60) * 2 * Math.PI - Math.PI / 2;
                      const inner = isMajor ? DIAL_RADIUS - 12 : DIAL_RADIUS - 8;
                      const outer = DIAL_RADIUS - 5;
                      return (
                        <line
                          key={tick}
                          x1={112 + inner * Math.cos(angle)}
                          y1={112 + inner * Math.sin(angle)}
                          x2={112 + outer * Math.cos(angle)}
                          y2={112 + outer * Math.sin(angle)}
                          stroke="currentColor"
                          strokeWidth={isMajor ? 1.5 : 1}
                          strokeLinecap="round"
                          opacity={isMajor ? 0.16 : 0.06}
                        />
                      );
                    })}
                  </g>

                  {/* Track ring */}
                  <circle
                    cx="112"
                    cy="112"
                    r={DIAL_RADIUS}
                    fill="none"
                    stroke="var(--ring-track)"
                    strokeWidth="4.5"
                  />

                  {/* Progress arc */}
                  <circle
                    cx="112"
                    cy="112"
                    r={DIAL_RADIUS}
                    fill="none"
                    stroke="var(--sage)"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    strokeDasharray={DIAL_CIRCUMFERENCE}
                    strokeDashoffset={strokeDashoffset}
                    transform="rotate(-90 112 112)"
                    className="transition-[stroke-dashoffset] duration-500 ease-linear"
                  />

                  {/* Minimalist leading bead on the arc */}
                  {progress > 0.002 && progress < 1 && (
                    <circle
                      cx={dotX}
                      cy={dotY}
                      r={running ? 4.5 : 3.5}
                      fill="var(--sage)"
                      className="transition-[cx,cy] duration-500 ease-linear"
                    />
                  )}
                </svg>

                <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
                  <span
                    className={`num font-semibold tracking-[-0.04em] text-[var(--ink)] leading-none ${
                      isLongClock
                        ? 'text-[32px] sm:text-[36px]'
                        : 'text-[44px] sm:text-[48px]'
                    }`}
                  >
                    {running
                      ? activeClockLabel.split(':').map((part, idx, arr) => (
                          <span key={idx}>
                            {part}
                            {idx < arr.length - 1 && (
                              <span className="focus-colon-pulse">:</span>
                            )}
                          </span>
                        ))
                      : activeClockLabel}
                  </span>

                  <span className="mt-2.5 inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--ink-muted)]">
                    {justFinished ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[var(--sage)]" strokeWidth={2.5} />
                        <span className="text-[var(--sage-strong)]">Session complete</span>
                      </>
                    ) : running && endsAtLabel ? (
                      <>
                        <Clock className="w-3 h-3 opacity-75" aria-hidden="true" />
                        <span className="num">Ends {endsAtLabel}</span>
                      </>
                    ) : (
                      <span>Paused</span>
                    )}
                  </span>

                  <span className="num text-[10.5px] text-[var(--ink-muted)]/75 mt-1">
                    of {formatDurationSummary(totalSeconds)}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Primary Controls */}
          <div className="flex items-center justify-center gap-2.5 max-w-xs mx-auto pt-1">
            {justFinished ? (
              <>
                <button
                  type="button"
                  onClick={toggleRun}
                  className="flex-1 min-h-[46px] px-5 rounded-full calm-btn-primary text-[14px] font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.97] transition-ui cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Repeat
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetTimer();
                    setEditingWhilePaused(false);
                  }}
                  aria-label="Edit timer duration"
                  className="min-h-[46px] px-4 rounded-full calm-btn-secondary text-[13px] font-medium inline-flex items-center gap-1.5 active:scale-[0.97] transition-ui cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Set time
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={!running && !canStart}
                  onClick={toggleRun}
                  className="flex-1 min-h-[46px] px-6 rounded-full calm-btn-primary text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.97] transition-ui disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  {running ? (
                    <>
                      <Pause className="w-4 h-4" />
                      Pause
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current" />
                      {isMidSession ? 'Resume' : 'Start Focus'}
                    </>
                  )}
                </button>

                {(elapsed > 0 || (isMidSession && editingWhilePaused)) && (
                  <button
                    type="button"
                    onClick={() => {
                      resetTimer();
                      setEditingWhilePaused(false);
                    }}
                    aria-label="Reset timer"
                    className="min-h-[46px] w-12 rounded-full calm-btn-secondary flex items-center justify-center active:scale-[0.95] transition-ui cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                )}

                {!running && isMidSession && (
                  <button
                    type="button"
                    onClick={() => setEditingWhilePaused((v) => !v)}
                    aria-label={editingWhilePaused ? 'Back to timer dial' : 'Edit timer duration'}
                    className="min-h-[46px] w-12 rounded-full calm-btn-secondary flex items-center justify-center active:scale-[0.95] transition-ui cursor-pointer"
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </section>

      {/* Focus Sound Bar */}
      <section className="calm-card rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[13.5px] font-semibold text-[var(--ink)] flex items-center gap-2">
            {soundPreset === 'none' ? (
              <VolumeX className="w-4 h-4 text-[var(--ink-muted)]" />
            ) : (
              <Volume2 className="w-4 h-4 text-[var(--sage)]" />
            )}
            Focus Sound
          </h2>
          <span className="text-[11.5px] text-[var(--ink-muted)]">
            Plays automatically while timer runs
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {SOUND_OPTIONS.map((opt) => {
            const active = soundPreset === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSoundPreset(opt.id)}
                className={`min-h-[36px] px-3 rounded-xl text-[12.5px] font-medium border transition-ui active:scale-[0.97] cursor-pointer ${
                  active
                    ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--sage-strong)]'
                    : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {soundPreset !== 'none' && (
          <div className="flex items-center gap-3 pt-1">
            <span className="text-[12px] text-[var(--ink-muted)]">Volume</span>
            <input
              type="range"
              min={0.05}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="focus-range flex-1"
              aria-label="Focus sound volume"
            />
            <span className="num text-[11.5px] text-[var(--ink-muted)] w-8 text-right">
              {Math.round(volume * 100)}%
            </span>
          </div>
        )}
      </section>

      {/* Recent Completed Sessions */}
      {recentSessions.length > 0 && (
        <section className="calm-card rounded-2xl p-4 sm:p-5 space-y-2.5">
          <h2 className="text-[13px] font-semibold text-[var(--ink-secondary)]">
            Recent sessions
          </h2>
          <div className="space-y-2">
            {recentSessions.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-3 rounded-xl bg-[var(--inset-well)] px-3.5 py-2.5 border border-[var(--border-subtle)]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Check className="w-3.5 h-3.5 text-[var(--sage)] shrink-0" strokeWidth={2.5} />
                  <span className="text-[13px] text-[var(--ink)] truncate">{s.intention}</span>
                </div>
                <span className="num text-[12px] font-medium text-[var(--ink-muted)] shrink-0">
                  {s.durationMinutes} min
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
});
