import { memo, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Pause,
  Play,
  RotateCcw,
  AlertTriangle,
  Coffee,
  Headphones,
  SlidersHorizontal,
  Smartphone,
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
import type { AuthRole } from '../services/permissions';
import type { FocusSessionRecord, FocusSoundPreset } from '../types';
import { Modal } from './ui/Modal';

interface FocusViewProps {
  sessions: FocusSessionRecord[];
  todayDate?: string;
  focusTimer: FocusTimerController;
  role?: AuthRole;
  onSignIn?: () => void;
  onCompleteSession?: (record: FocusSessionRecord) => void;
  onUpdateResumeNote?: (sessionId: string, note: string) => void;
  todayDeepMinutes?: number;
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
        className="w-11 h-9 rounded-xl flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--elevated)] active:scale-90 transition-ui disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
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
        className="w-11 h-9 rounded-xl flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--elevated)] active:scale-90 transition-ui disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
      >
        <ChevronDown className="w-4 h-4" strokeWidth={2.2} />
      </button>

      <span className="text-[10.5px] uppercase tracking-[0.12em] font-medium text-[var(--ink-muted)] mt-0.5">
        {label}
      </span>
    </div>
  );
}

const FOCUS_CAP_MINUTES = 240;
const DELIVERABLE_STORAGE_KEY = 'elohabit.focusDeliverable.v1';

export const FocusView = memo(function FocusView({
  sessions,
  focusTimer,
  onUpdateResumeNote,
  todayDeepMinutes,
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

  // Pre-flight checklist state (persisted locally for the session)
  const [deliverable, setDeliverable] = useState<string>(() => {
    try {
      return typeof window !== 'undefined'
        ? window.localStorage.getItem(DELIVERABLE_STORAGE_KEY) ?? ''
        : '';
    } catch {
      return '';
    }
  });
  const [zeroLayeringAudio, setZeroLayeringAudio] = useState(false);
  const [phoneOutOfRoom, setPhoneOutOfRoom] = useState(false);

  // End-of-block 30s Ready-to-Resume modal
  const [resumeModalOpen, setResumeModalOpen] = useState(false);
  const [resumeDraft, setResumeDraft] = useState('');
  const [resumeSavedToast, setResumeSavedToast] = useState(false);
  const prevJustFinishedRef = useRef(justFinished);

  // Post-block Screen-Free Cooldown (offered after >= 50m blocks)
  const [cooldownSecondsLeft, setCooldownSecondsLeft] = useState<number>(0);
  const [cooldownRunning, setCooldownRunning] = useState(false);
  const [cooldownTargetMins, setCooldownTargetMins] = useState<15 | 20>(15);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(DELIVERABLE_STORAGE_KEY, deliverable);
      }
    } catch {
      // ignore
    }
  }, [deliverable]);

  useEffect(() => {
    if (justFinished && !prevJustFinishedRef.current) {
      setResumeDraft('');
      setResumeSavedToast(false);
      setResumeModalOpen(true);
    }
    prevJustFinishedRef.current = justFinished;
  }, [justFinished]);

  useEffect(() => {
    if (!cooldownRunning || cooldownSecondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setCooldownSecondsLeft((prev) => {
        if (prev <= 1) {
          setCooldownRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [cooldownRunning, cooldownSecondsLeft]);

  const effectiveTodayDeepMins = useMemo(() => {
    if (typeof todayDeepMinutes === 'number' && Number.isFinite(todayDeepMinutes)) {
      return Math.max(0, Math.round(todayDeepMinutes));
    }
    const todayPrefix = new Date().toISOString().slice(0, 10);
    return sessions
      .filter((s) => s.status !== 'abandoned' && s.kind !== 'nsdr' && s.completedAt.startsWith(todayPrefix))
      .reduce((sum, s) => sum + s.durationMinutes, 0);
  }, [todayDeepMinutes, sessions]);

  const capApproaching = effectiveTodayDeepMins >= 210;
  const capExceeded = effectiveTodayDeepMins >= FOCUS_CAP_MINUTES;
  const showCooldownOffer = justFinished && totalSeconds >= 50 * 60;
  const latestSessionId = sessions[0]?.id ?? null;

  const handleToggleZeroLayering = () => {
    setZeroLayeringAudio((prev) => {
      const next = !prev;
      if (next && soundPreset !== 'none' && soundPreset !== 'brown') {
        setSoundPreset('brown');
      }
      return next;
    });
  };

  const handleSaveResumeNote = () => {
    const clean = resumeDraft.trim();
    if (clean && latestSessionId && onUpdateResumeNote) {
      onUpdateResumeNote(latestSessionId, clean);
      setResumeSavedToast(true);
    }
    setResumeModalOpen(false);
  };

  const handleStartCooldown = (mins: 15 | 20) => {
    setCooldownTargetMins(mins);
    setCooldownSecondsLeft(mins * 60);
    setCooldownRunning(true);
  };

  const recentSessions = useMemo(() => {
    return sessions
      .filter((s) => s.status !== 'abandoned' && s.kind !== 'nsdr')
      .slice(0, 3);
  }, [sessions]);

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
      {/* Deep-Work Lantern Chamber */}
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
              className="calm-input w-full min-h-[42px] rounded-full px-4 text-[13.5px] text-center bg-transparent"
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
                      className={`min-h-[36px] px-3.5 rounded-full text-[12.5px] font-medium num border transition-ui active:scale-95 cursor-pointer ${
                        active
                          ? 'bg-[var(--amber-soft)] border-[var(--amber-border)] text-[var(--amber)] font-semibold'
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
                    className="min-h-[32px] px-2.5 rounded-full text-[11.5px] font-medium num border border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)] hover:border-[var(--border-strong)] transition-ui active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {q.label}
                  </button>
                ))}
                {selectedSeconds > 0 && (
                  <button
                    type="button"
                    onClick={() => setDurationSeconds(0)}
                    className="min-h-[32px] px-2.5 rounded-full text-[11.5px] font-medium border border-transparent text-[var(--ink-muted)] hover:text-[var(--ink)] transition-ui active:scale-95 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          ) : (
            /* Active Minimalist Lantern Clock Dial Mode */
            <div key="dial" className="focus-stage-swap flex flex-col items-center py-2">
              <div className="relative w-56 h-56 sm:w-64 sm:h-64 flex items-center justify-center">
                {justFinished && (
                  <span
                    aria-hidden="true"
                    className="focus-complete-pulse absolute inset-2 rounded-full border-2 border-[var(--amber)]"
                  />
                )}

                <svg
                  className="w-full h-full overflow-visible"
                  viewBox="0 0 224 224"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="focusLanternArc" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="var(--amber)" />
                      <stop offset="100%" stopColor="var(--lantern-bright)" />
                    </linearGradient>
                  </defs>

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
                          opacity={isMajor ? 0.18 : 0.07}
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
                    strokeWidth="5"
                  />

                  {/* Warm lantern progress arc */}
                  <circle
                    cx="112"
                    cy="112"
                    r={DIAL_RADIUS}
                    fill="none"
                    stroke="url(#focusLanternArc)"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray={DIAL_CIRCUMFERENCE}
                    strokeDashoffset={strokeDashoffset}
                    transform="rotate(-90 112 112)"
                    className="transition-[stroke-dashoffset] duration-500 ease-linear"
                    style={running ? { filter: 'drop-shadow(0 0 6px var(--amber-glow))' } : undefined}
                  />

                  {/* Glowing leading lantern bead on the arc */}
                  {progress > 0.002 && progress < 1 && (
                    <g className="transition-[transform] duration-500 ease-linear">
                      {running && (
                        <circle
                          cx={dotX}
                          cy={dotY}
                          r={9}
                          fill="var(--amber)"
                          opacity="0.24"
                        />
                      )}
                      <circle
                        cx={dotX}
                        cy={dotY}
                        r={running ? 4.8 : 3.6}
                        fill="var(--lantern-bright)"
                        stroke="var(--amber)"
                        strokeWidth="1.5"
                      />
                    </g>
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
                        <Check className="w-3.5 h-3.5 text-[var(--sage-strong)]" strokeWidth={2.5} />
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
                  data-tour-page="focus-start"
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

      {/* Pre-Flight Setup Strip & 240m Daily Cap Guard */}
      <section aria-label="Focus pre-flight checklist" className="calm-card rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[13.5px] font-semibold text-[var(--ink)]">Quick Focus Setup</h2>
          <span
            className={`num text-[12px] font-semibold px-2.5 py-0.5 rounded-full border ${
              capExceeded
                ? 'bg-[var(--terracotta-soft)] border-[var(--terracotta-border)] text-[var(--terracotta)]'
                : capApproaching
                  ? 'bg-[var(--amber-soft)] border-[var(--amber-border)] text-[var(--amber)]'
                  : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)]'
            }`}
          >
            Today: {effectiveTodayDeepMins} / {FOCUS_CAP_MINUTES}m cap
          </span>
        </div>

        {(capApproaching || capExceeded) && (
          <div
            role="status"
            className="rounded-xl bg-[var(--amber-soft)] border border-[var(--amber-border)] px-3.5 py-2.5 flex items-start gap-2 text-[12.5px] text-[var(--ink)]"
          >
            <AlertTriangle className="w-4 h-4 text-[var(--amber)] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              {capExceeded
                ? 'You hit the 4-hour deep focus ceiling today. Wrap up cleanly so tomorrow stays sharp.'
                : 'You are close to today’s 4-hour deep focus ceiling. Make this block count, then rest.'}
            </span>
          </div>
        )}

        <div>
          <label htmlFor="focus-deliverable" className="sr-only">
            What single deliverable ends this block?
          </label>
          <input
            id="focus-deliverable"
            type="text"
            maxLength={120}
            value={deliverable}
            onChange={(e) => setDeliverable(e.target.value)}
            placeholder="What single deliverable ends this block?"
            className="calm-input w-full min-h-[44px] rounded-xl px-3.5 text-[13.5px]"
          />
        </div>

        <div className="grid sm:grid-cols-2 gap-2">
          <button
            type="button"
            role="checkbox"
            aria-checked={phoneOutOfRoom}
            onClick={() => setPhoneOutOfRoom((v) => !v)}
            className={`min-h-[48px] px-3.5 py-2 rounded-xl border text-left flex items-center gap-2.5 transition-ui cursor-pointer ${
              phoneOutOfRoom
                ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--ink)]'
                : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            <Smartphone className="w-4 h-4 shrink-0 text-[var(--amber)]" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-[13px] font-semibold leading-tight">Phone out of the room</p>
              <p className="text-[11px] text-[var(--ink-muted)] leading-snug">
                Removes visual cues and surprise interruptions
              </p>
            </div>
          </button>

          <button
            type="button"
            role="checkbox"
            aria-checked={zeroLayeringAudio}
            onClick={handleToggleZeroLayering}
            className={`min-h-[48px] px-3.5 py-2 rounded-xl border text-left flex items-center gap-2.5 transition-ui cursor-pointer ${
              zeroLayeringAudio
                ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--ink)]'
                : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            <Headphones className="w-4 h-4 shrink-0 text-[var(--urge)]" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-[13px] font-semibold leading-tight">No-lyrics audio mode</p>
              <p className="text-[11px] text-[var(--ink-muted)] leading-snug">
                Skip lyrics, podcasts &amp; videos; pair with Silent or Brown Noise
              </p>
            </div>
          </button>
        </div>

        {resumeSavedToast && (
          <p role="status" className="text-[12.5px] font-medium text-[var(--sage-strong)]">
            Saved your next-time pickup note. Your mind can rest cleanly now.
          </p>
        )}
      </section>

      {/* Post-Block Non-Screen Cooldown (offered after >= 50m blocks or while running) */}
      {(showCooldownOffer || cooldownRunning || cooldownSecondsLeft > 0) && (
        <section
          aria-label="Screen-free cooldown break"
          className="calm-card rounded-2xl p-4 sm:p-5 space-y-3 border-[var(--sage-border)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Coffee className="w-4 h-4 text-[var(--sage-strong)]" aria-hidden="true" />
              <h2 className="text-[14px] font-semibold text-[var(--ink)]">
                Screen-Free Cooldown Break
              </h2>
            </div>
            {cooldownSecondsLeft > 0 && (
              <span className="num text-[18px] font-bold text-[var(--sage-strong)]">
                {formatFocusClock(cooldownSecondsLeft)}
              </span>
            )}
          </div>
          <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed">
            You finished a long block. Step away from screens for 15–20 minutes — walk around, drink water, stretch, and look out a window so your focus resets cleanly.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {cooldownRunning ? (
              <button
                type="button"
                onClick={() => {
                  setCooldownRunning(false);
                  setCooldownSecondsLeft(0);
                }}
                className="min-h-[44px] px-4 rounded-xl calm-btn-secondary text-[13px] font-semibold cursor-pointer"
              >
                End break early
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => handleStartCooldown(15)}
                  className={`min-h-[44px] px-4 rounded-xl text-[13px] font-semibold cursor-pointer ${
                    cooldownTargetMins === 15 ? 'calm-btn-primary' : 'calm-btn-secondary'
                  }`}
                >
                  Start 15m screen-free break
                </button>
                <button
                  type="button"
                  onClick={() => handleStartCooldown(20)}
                  className={`min-h-[44px] px-4 rounded-xl text-[13px] font-semibold cursor-pointer ${
                    cooldownTargetMins === 20 ? 'calm-btn-primary' : 'calm-btn-secondary'
                  }`}
                >
                  Start 20m break
                </button>
              </>
            )}
          </div>
        </section>
      )}

      {/* Focus Sound Bar */}
      <section className="calm-card rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[13.5px] font-semibold text-[var(--ink)] flex items-center gap-2">
            {soundPreset === 'none' ? (
              <VolumeX className="w-4 h-4 text-[var(--ink-muted)]" />
            ) : (
              <Volume2 className="w-4 h-4 text-[var(--amber)]" />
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
                className={`min-h-[40px] px-3 rounded-xl text-[12.5px] font-medium border transition-ui active:scale-[0.97] cursor-pointer ${
                  active
                    ? 'bg-[var(--amber-soft)] border-[var(--amber-border)] text-[var(--amber)] font-semibold'
                    : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:border-[var(--border-strong)]'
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
                  <Check className="w-3.5 h-3.5 text-[var(--sage-strong)] shrink-0" strokeWidth={2.5} />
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
      {/* End-of-Block 30s Ready-to-Resume Modal */}
      {resumeModalOpen && (
        <Modal
          open
          onClose={() => setResumeModalOpen(false)}
          titleId="focus-resume-title"
          title="30-Second Wrap-Up"
          subtitle="Jot where you stopped and the first 2-minute step for next time so your mind can let go cleanly."
          testId="focus-resume-modal"
        >
          <div className="space-y-3">
            {deliverable.trim() && (
              <p className="rounded-xl bg-[var(--inset-well)] border border-[var(--border-subtle)] px-3.5 py-2 text-[12.5px] text-[var(--ink-secondary)]">
                Block goal: <strong className="text-[var(--ink)]">{deliverable.trim()}</strong>
              </p>
            )}
            <label className="block space-y-1.5">
              <span className="text-[13px] font-semibold text-[var(--ink)]">
                Where I stopped + next 2-minute step
              </span>
              <textarea
                rows={3}
                maxLength={240}
                value={resumeDraft}
                onChange={(e) => setResumeDraft(e.target.value)}
                placeholder="e.g. Finished section 2. Next time: open page 44 and solve example 1."
                className="calm-input w-full rounded-2xl px-3.5 py-2.5 text-[14.5px] leading-relaxed"
                autoFocus
              />
            </label>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setResumeModalOpen(false)}
                className="min-h-[46px] px-4 rounded-xl calm-btn-secondary text-[13.5px] font-medium cursor-pointer"
              >
                Skip
              </button>
              <button
                type="button"
                onClick={handleSaveResumeNote}
                className="flex-1 min-h-[46px] px-5 rounded-xl calm-btn-primary text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
                Save pickup note
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
});
