import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Eye,
  Lock,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { formatDateKey, LOCK_BYPASS_CHEAT_ELO, LOCK_BYPASS_CHEAT_HONOR } from '../../engine/eloEngine';
import { getFocusAudioEngine } from '../../services/focusAudio';
import {
  checkDailyBoutCap,
  createFocusRecord,
  estimateAttentionSwitchTaxMinutes,
  FOCUS_TIER_PRESETS,
  formatFocusClock,
  GAP_MICRO_REST_SECONDS,
  GAZE_LOCK_SECONDS,
  getFocusPortfolioStats,
  getLastResumeNote,
  isRestlessWarmup,
  pickNextGapRestDelaySeconds,
} from '../../services/focusService';
import { canAccess, type AuthRole } from '../../services/permissions';
import type {
  FocusAudioIntensity,
  FocusChamberPhase,
  FocusGapMode,
  FocusSessionRecord,
  FocusSoundPreset,
  FocusTierPreset,
} from '../../types';
import { FeatureGate } from '../ui/FeatureGate';
import { PageHeader } from '../ui/PageHeader';
import { FocusAudioControls } from './FocusAudioControls';
import { NsdrDock } from './NsdrDock';

interface FocusChamberViewProps {
  sessions: FocusSessionRecord[];
  role?: AuthRole;
  onSignIn?: () => void;
  onCompleteSession: (record: FocusSessionRecord) => void;
  onUpdateResumeNote: (sessionId: string, note: string) => void;
}

type WakeLockSentinelLike = {
  released?: boolean;
  release: () => Promise<void>;
};

export const FocusChamberView = memo(function FocusChamberView({
  sessions,
  role = 'member',
  onSignIn = () => {},
  onCompleteSession,
  onUpdateResumeNote,
}: FocusChamberViewProps) {
  const canAdvancedFocus = canAccess(role, 'focus_advanced');
  const [workspaceTab, setWorkspaceTab] = useState<'focus' | 'nsdr'>('focus');
  const [phase, setPhase] = useState<FocusChamberPhase>('setup');
  const [selectedTier, setSelectedTier] = useState<FocusTierPreset>(FOCUS_TIER_PRESETS[1]); // 25/5 Classic
  const [intention, setIntention] = useState<string>('');
  const [strictMode, setStrictMode] = useState<boolean>(false);
  const [gazeLockEnabled, setGazeLockEnabled] = useState<boolean>(true);
  const [gapMode, setGapMode] = useState<FocusGapMode>('off');
  const [soundPreset, setSoundPreset] = useState<FocusSoundPreset>('brown');
  const [audioVolume, setAudioVolume] = useState<number>(0.45);
  const [audioIntensity, setAudioIntensity] = useState<FocusAudioIntensity>('medium');
  const [soundMuted, setSoundMuted] = useState<boolean>(false);

  // Timers
  const [gazeSecondsLeft, setGazeSecondsLeft] = useState<number>(GAZE_LOCK_SECONDS);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(25 * 60);
  const [running, setRunning] = useState<boolean>(false);
  const [tabSwitches, setTabSwitches] = useState<number>(0);
  const [gapRestLeft, setGapRestLeft] = useState<number>(0);
  const [cooldownSecondsLeft, setCooldownSecondsLeft] = useState<number>(5 * 60);
  const [resumeNoteInput, setResumeNoteInput] = useState<string>('');
  const [resumeNoteSaved, setResumeNoteSaved] = useState<boolean>(false);
  const [lastCompletedId, setLastCompletedId] = useState<string | null>(null);
  const [confirmExitOpen, setConfirmExitOpen] = useState<boolean>(false);
  const [wakeLockActive, setWakeLockActive] = useState<boolean>(false);

  const endTimeRef = useRef<number | null>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const nextGapAtElapsedRef = useRef<number | null>(null);
  const sprintCompletedRef = useRef<boolean>(false);
  const hiddenDuringSprintRef = useRef<boolean>(false);

  const todayKey = useMemo(() => formatDateKey(), []);
  const boutCap = useMemo(() => checkDailyBoutCap(sessions, todayKey), [sessions, todayKey]);
  const portfolio = useMemo(() => getFocusPortfolioStats(sessions, todayKey), [sessions, todayKey]);
  const lastResumeNote = useMemo(() => getLastResumeNote(sessions), [sessions]);

  const totalSprintSeconds = selectedTier.focusMinutes * 60;
  const elapsedSprintSeconds = Math.max(0, totalSprintSeconds - remainingSeconds);
  const sprintProgress = Math.min(1, Math.max(0, elapsedSprintSeconds / totalSprintSeconds));
  const inWarmup = phase === 'active' && isRestlessWarmup(elapsedSprintSeconds);
  const taxMinutes = estimateAttentionSwitchTaxMinutes(tabSwitches);

  // Release Screen Wake Lock safely
  const releaseWakeLock = useCallback(async () => {
    const sentinel = wakeLockRef.current;
    wakeLockRef.current = null;
    setWakeLockActive(false);
    if (sentinel && !sentinel.released) {
      try {
        await sentinel.release();
      } catch {
        // Ignore release errors
      }
    }
  }, []);

  // Request Screen Wake Lock safely with graceful fallback when unsupported
  const acquireWakeLock = useCallback(async () => {
    if (
      typeof navigator === 'undefined' ||
      !('wakeLock' in navigator) ||
      typeof (navigator as Navigator & { wakeLock?: { request: (t: string) => Promise<WakeLockSentinelLike> } }).wakeLock?.request !== 'function'
    ) {
      setWakeLockActive(false);
      return;
    }
    try {
      const sentinel = await (
        navigator as Navigator & { wakeLock: { request: (t: string) => Promise<WakeLockSentinelLike> } }
      ).wakeLock.request('screen');
      if (!mountedRef.current || !sprintActiveRef.current) {
        void sentinel.release().catch(() => {});
        return;
      }
      wakeLockRef.current = sentinel;
      setWakeLockActive(true);
    } catch {
      setWakeLockActive(false);
    }
  }, []);

  const mountedRef = useRef(true);
  const sprintActiveRef = useRef(false);
  sprintActiveRef.current = phase === 'active' && running && workspaceTab === 'focus';

  // Cleanup audio & wake lock on unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      getFocusAudioEngine().stopSoundscape();
      void releaseWakeLock();
    };
  }, [releaseWakeLock]);

  // Keep live audio engine in sync during active sprint (never override NSDR tab)
  useEffect(() => {
    const engine = getFocusAudioEngine();
    if (workspaceTab !== 'focus') return;
    if (phase === 'active' && running && !soundMuted && soundPreset !== 'none') {
      engine.setVolume(audioVolume);
      engine.setIntensity(audioIntensity);
      if (engine.getActiveMode() !== soundPreset) {
        engine.startSoundscape(soundPreset, audioVolume, audioIntensity);
      }
    } else {
      engine.stopSoundscape();
    }
  }, [audioIntensity, audioVolume, phase, running, soundMuted, soundPreset, workspaceTab]);

  // Page Visibility API: Attention Switch Tax + Wake Lock re-acquisition
  useEffect(() => {
    if (phase !== 'active') return;
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (running) {
          hiddenDuringSprintRef.current = true;
          setTabSwitches((c) => c + 1);
        }
      } else if (document.visibilityState === 'visible') {
        if (running) {
          void acquireWakeLock();
          if (hiddenDuringSprintRef.current) {
            hiddenDuringSprintRef.current = false;
            getFocusAudioEngine().playChime('return', !soundMuted);
          }
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [acquireWakeLock, phase, running, soundMuted]);

  const enterActiveSprint = useCallback(() => {
    setPhase('active');
    setRemainingSeconds(selectedTier.focusMinutes * 60);
    setTabSwitches(0);
    setGapRestLeft(0);
    sprintCompletedRef.current = false;
    hiddenDuringSprintRef.current = false;
    const firstDelay = pickNextGapRestDelaySeconds(gapMode);
    nextGapAtElapsedRef.current = firstDelay;
    endTimeRef.current = Date.now() + selectedTier.focusMinutes * 60 * 1000;
    setRunning(true);
    void acquireWakeLock();
    const engine = getFocusAudioEngine();
    engine.unlock();
    engine.playChime('start', !soundMuted);
    if (!soundMuted && soundPreset !== 'none') {
      engine.startSoundscape(soundPreset, audioVolume, audioIntensity);
    }
  }, [acquireWakeLock, audioIntensity, audioVolume, gapMode, selectedTier.focusMinutes, soundMuted, soundPreset]);

  // Phase A: 30s Visual Gaze Lock timer
  useEffect(() => {
    if (phase !== 'gaze_lock') return;
    setGazeSecondsLeft(GAZE_LOCK_SECONDS);
    const id = window.setInterval(() => {
      setGazeSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  useEffect(() => {
    if (phase === 'gaze_lock' && gazeSecondsLeft === 0) {
      enterActiveSprint();
    }
  }, [enterActiveSprint, gazeSecondsLeft, phase]);

  const remainingSecondsRef = useRef(remainingSeconds);
  remainingSecondsRef.current = remainingSeconds;

  // Phase B: Active Focus Sprint clock
  useEffect(() => {
    if (phase !== 'active' || !running) return;
    if (endTimeRef.current === null) {
      endTimeRef.current = Date.now() + remainingSecondsRef.current * 1000;
    }
    const id = window.setInterval(() => {
      if (endTimeRef.current === null) return;
      const left = Math.ceil((endTimeRef.current - Date.now()) / 1000);
      if (left <= 0) {
        window.clearInterval(id);
        setRemainingSeconds(0);
        setRunning(false);
        endTimeRef.current = null;
      } else {
        setRemainingSeconds(left);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [phase, running]);

  // Trigger randomized 10s Gap-Effect Micro-Rests during Phase B
  useEffect(() => {
    if (phase !== 'active' || !running || gapMode === 'off' || gapRestLeft > 0) return;
    if (
      nextGapAtElapsedRef.current !== null &&
      elapsedSprintSeconds >= nextGapAtElapsedRef.current &&
      remainingSeconds > 30
    ) {
      setGapRestLeft(GAP_MICRO_REST_SECONDS);
      getFocusAudioEngine().playChime('micro_rest', !soundMuted);
      const nextOffset = pickNextGapRestDelaySeconds(gapMode);
      nextGapAtElapsedRef.current = nextOffset ? elapsedSprintSeconds + nextOffset : null;
    }
  }, [elapsedSprintSeconds, gapMode, gapRestLeft, phase, remainingSeconds, running, soundMuted]);

  // Countdown inside 10s micro-rest overlay
  const gapRestActive = gapRestLeft > 0;
  useEffect(() => {
    if (!gapRestActive) return;
    const id = window.setInterval(() => {
      setGapRestLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [gapRestActive]);

  // Sprint completion transition -> Phase C Cooldown
  useEffect(() => {
    if (phase === 'active' && remainingSeconds === 0 && !sprintCompletedRef.current) {
      sprintCompletedRef.current = true;
      getFocusAudioEngine().stopSoundscape();
      getFocusAudioEngine().playChime('complete', !soundMuted);
      void releaseWakeLock();
      const record = createFocusRecord({
        durationMinutes: selectedTier.focusMinutes,
        breakMinutes: selectedTier.breakMinutes,
        intention,
        status: 'completed',
        kind: 'focus',
        strictMode,
        tabSwitches,
        soundPreset,
        gapMode,
      });
      setLastCompletedId(record.id);
      setResumeNoteInput('');
      setResumeNoteSaved(false);
      setCooldownSecondsLeft(selectedTier.breakMinutes * 60);
      setPhase('cooldown');
      onCompleteSession(record);
    }
  }, [
    gapMode,
    intention,
    onCompleteSession,
    phase,
    releaseWakeLock,
    remainingSeconds,
    selectedTier.breakMinutes,
    selectedTier.focusMinutes,
    soundMuted,
    soundPreset,
    strictMode,
    tabSwitches,
  ]);

  // Phase C: Mandatory Panoramic Defocus Cooldown clock
  useEffect(() => {
    if (phase !== 'cooldown' || cooldownSecondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setCooldownSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [cooldownSecondsLeft, phase]);

  const handleStartFromSetup = useCallback(() => {
    getFocusAudioEngine().unlock();
    setConfirmExitOpen(false);
    if (gazeLockEnabled) {
      setGazeSecondsLeft(GAZE_LOCK_SECONDS);
      setPhase('gaze_lock');
    } else {
      enterActiveSprint();
    }
  }, [enterActiveSprint, gazeLockEnabled]);

  const handleTogglePause = useCallback(() => {
    if (phase !== 'active') return;
    if (running) {
      setRunning(false);
      endTimeRef.current = null;
      void releaseWakeLock();
    } else {
      endTimeRef.current = Date.now() + remainingSeconds * 1000;
      setRunning(true);
      void acquireWakeLock();
    }
  }, [acquireWakeLock, phase, releaseWakeLock, remainingSeconds, running]);

  const handleConfirmAbandon = useCallback(() => {
    const elapsedMins = Math.max(1, Math.round(elapsedSprintSeconds / 60));
    getFocusAudioEngine().stopSoundscape();
    void releaseWakeLock();
    setRunning(false);
    setConfirmExitOpen(false);
    endTimeRef.current = null;
    const abandoned = createFocusRecord({
      durationMinutes: elapsedMins,
      breakMinutes: selectedTier.breakMinutes,
      intention,
      status: 'abandoned',
      kind: 'focus',
      strictMode,
      tabSwitches,
      soundPreset,
      gapMode,
    });
    onCompleteSession(abandoned);
    setPhase('setup');
    setRemainingSeconds(selectedTier.focusMinutes * 60);
  }, [
    elapsedSprintSeconds,
    gapMode,
    intention,
    onCompleteSession,
    releaseWakeLock,
    selectedTier.breakMinutes,
    selectedTier.focusMinutes,
    soundPreset,
    strictMode,
    tabSwitches,
  ]);

  const handleSaveResumeNote = () => {
    if (lastCompletedId && resumeNoteInput.trim()) {
      onUpdateResumeNote(lastCompletedId, resumeNoteInput.trim());
      setResumeNoteSaved(true);
    }
  };

  // Keyboard shortcuts: Space to start/pause (outside inputs), Esc to close modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && confirmExitOpen) {
        setConfirmExitOpen(false);
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'BUTTON' ||
          target.tagName === 'A' ||
          Boolean(target.closest('[role="button"], [role="tab"], [role="radio"], [role="switch"]')))
      ) {
        return;
      }
      if (workspaceTab !== 'focus') return;
      if (e.code === 'Space') {
        if (phase === 'setup') {
          e.preventDefault();
          handleStartFromSetup();
        } else if (phase === 'active' && !strictMode) {
          e.preventDefault();
          handleTogglePause();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmExitOpen, handleStartFromSetup, handleTogglePause, phase, strictMode, workspaceTab]);

  // SVG Ring geometry
  const ringSize = 208;
  const strokeW = 6;
  const radius = (ringSize - strokeW * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - sprintProgress);

  return (
    <div className="space-y-5 animate-panel-in" data-testid="focus-chamber">
      <PageHeader
        emoji="focus"
        title="Focus"
        active={phase === 'active' && running}
        action={
          <div className="flex items-center gap-2.5">
            <span className="hidden sm:inline num text-[11.5px] font-medium px-2.5 py-1 rounded-full bg-[var(--elevated)] border border-[var(--border)] text-[var(--ink-secondary)]">
              {portfolio.todayCompleted} blocks · {portfolio.todayMinutes}m
            </span>
            <div
              className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--inset-well)] p-1 gap-0.5"
              role="tablist"
              aria-label="Focus workspace mode"
            >
              <button
                type="button"
                role="tab"
                aria-selected={workspaceTab === 'focus'}
                onClick={() => setWorkspaceTab('focus')}
                data-testid="workspace-tab-focus"
                className={`min-h-[32px] px-3.5 rounded-lg text-[12px] font-medium cursor-pointer transition-ui border ${
                  workspaceTab === 'focus'
                    ? 'segment-active'
                    : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                }`}
              >
                Focus
              </button>
              <button
                type="button"
                role="tab"
                disabled={!canAdvancedFocus}
                aria-selected={workspaceTab === 'nsdr'}
                onClick={() => {
                  if (!canAdvancedFocus) return;
                  getFocusAudioEngine().stopSoundscape();
                  setWorkspaceTab('nsdr');
                }}
                data-testid="workspace-tab-nsdr"
                className={`min-h-[32px] px-3.5 rounded-lg text-[12px] font-medium transition-ui inline-flex items-center gap-1 border ${
                  !canAdvancedFocus
                    ? 'border-transparent text-[var(--ink-muted)] opacity-55 cursor-not-allowed'
                    : workspaceTab === 'nsdr'
                    ? 'segment-active cursor-pointer'
                    : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer'
                }`}
              >
                {!canAdvancedFocus && <Lock className="w-3 h-3" aria-hidden="true" />}
                NSDR
              </button>
            </div>
          </div>
        }
      />

      {!canAdvancedFocus && (
        <FeatureGate permission="focus_advanced" onSignIn={onSignIn} compact />
      )}

      {workspaceTab === 'nsdr' ? (
        <NsdrDock
          initialDuration={10}
          onCompleteSession={onCompleteSession}
          onBackToFocus={() => setWorkspaceTab('focus')}
        />
      ) : (
        <>
          {/* Daily Bout Cap Advisor */}
          {boutCap.capReached && boutCap.message && phase === 'setup' && (
            <div
              role="status"
              data-testid="bout-cap-advisor"
              className="rounded-2xl border border-[var(--amber-border)] bg-[var(--amber-soft)] px-4 py-3 text-[12px] sm:text-[13px] text-[var(--ink)] leading-snug"
            >
              {boutCap.message}
            </div>
          )}

          {/* SETUP PHASE (designed to fit cleanly above the fold on 360px mobile) */}
          {phase === 'setup' && (
            <section
              className="calm-card rounded-3xl p-4 sm:p-7 space-y-4 sm:space-y-5"
              data-testid="focus-phase-setup"
            >
              {/* Tier Presets */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-medium text-[var(--ink-secondary)]">Duration</span>
                  <span className="text-[var(--ink-muted)]">{selectedTier.subtitle}</span>
                </div>
                <div className="grid grid-cols-4 gap-1 p-1 rounded-xl border border-[var(--border)] bg-[var(--inset-well)]" role="radiogroup" aria-label="Focus duration tier">
                  {FOCUS_TIER_PRESETS.map((tier) => {
                    const active = selectedTier.id === tier.id;
                    const locked = !canAdvancedFocus && tier.focusMinutes > 25;
                    return (
                      <button
                        key={tier.id}
                        type="button"
                        role="radio"
                        disabled={locked}
                        aria-checked={active}
                        onClick={() => {
                          if (locked) return;
                          setSelectedTier(tier);
                          setRemainingSeconds(tier.focusMinutes * 60);
                        }}
                        data-testid={`tier-${tier.id}`}
                        className={`num min-h-[40px] rounded-lg border text-[13px] font-semibold transition-ui inline-flex items-center justify-center gap-1 ${
                          locked
                            ? 'border-transparent text-[var(--ink-muted)] opacity-45 cursor-not-allowed'
                            : active
                            ? 'segment-active text-[var(--sage)] cursor-pointer'
                            : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer'
                        }`}
                      >
                        {locked && <Lock className="w-3 h-3" aria-hidden="true" />}
                        {tier.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Concrete Observable Intention */}
              <div className="space-y-1.5">
                <label
                  htmlFor="focus-intention-input"
                  className="block text-[12px] font-medium text-[var(--ink-secondary)]"
                >
                  Target outcome
                </label>
                <input
                  id="focus-intention-input"
                  type="text"
                  value={intention}
                  onChange={(e) => setIntention(e.target.value)}
                  placeholder="What will you finish?"
                  className="calm-input w-full min-h-[46px] rounded-xl px-3.5 text-[14px]"
                />
                {lastResumeNote && !intention && (
                  <button
                    type="button"
                    onClick={() => setIntention(lastResumeNote)}
                    className="text-[11px] text-[var(--sage)] font-medium cursor-pointer hover:underline text-left"
                  >
                    Resume: &ldquo;{lastResumeNote}&rdquo;
                  </button>
                )}
              </div>

              {/* Primary Start CTA right above the fold on 360px */}
              <button
                type="button"
                onClick={handleStartFromSetup}
                data-testid="focus-start-btn"
                className="btn-shimmer calm-btn-primary w-full min-h-[48px] px-6 rounded-xl text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4" strokeWidth={2.2} aria-hidden="true" />
                <span>Start {selectedTier.focusMinutes}m</span>
              </button>

              {/* Web Audio Soundscape Controls */}
              <FocusAudioControls
                preset={soundPreset}
                volume={audioVolume}
                intensity={audioIntensity}
                onChangePreset={setSoundPreset}
                onChangeVolume={setAudioVolume}
                onChangeIntensity={setAudioIntensity}
              />

              {/* Compact protocol options */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  aria-pressed={gazeLockEnabled}
                  onClick={() => setGazeLockEnabled((v) => !v)}
                  className={`min-h-[44px] px-3.5 rounded-xl border text-left flex items-center justify-between gap-2 text-[12px] cursor-pointer transition-ui ${
                    gazeLockEnabled
                      ? 'border-[var(--sage-border)] bg-[var(--sage-soft)] text-[var(--ink)]'
                      : 'border-[var(--border)] bg-[var(--inset-well)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <span className="flex items-center gap-2 font-medium">
                    <Eye className={`w-4 h-4 shrink-0 ${gazeLockEnabled ? 'text-[var(--sage)]' : 'text-[var(--ink-muted)]'}`} aria-hidden="true" />
                    Gaze lock (30s)
                  </span>
                  <span className={`text-[11px] font-semibold ${gazeLockEnabled ? 'text-[var(--sage)]' : 'text-[var(--ink-muted)]'}`}>
                    {gazeLockEnabled ? 'On' : 'Off'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!canAdvancedFocus}
                  aria-pressed={strictMode && canAdvancedFocus}
                  onClick={() => {
                    if (!canAdvancedFocus) return;
                    setStrictMode((v) => !v);
                  }}
                  data-testid="strict-mode-toggle"
                  className={`min-h-[44px] px-3.5 rounded-xl border text-left flex items-center justify-between gap-2 text-[12px] transition-ui ${
                    !canAdvancedFocus
                      ? 'border-[var(--border)] bg-[var(--inset-well)] text-[var(--ink-muted)] opacity-60 cursor-not-allowed'
                      : strictMode
                      ? 'border-[var(--amber-border)] bg-[var(--amber-soft)] text-[var(--ink)] cursor-pointer'
                      : 'border-[var(--border)] bg-[var(--inset-well)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] cursor-pointer'
                  }`}
                >
                  <span className="flex items-center gap-2 font-medium">
                    <Lock className={`w-4 h-4 shrink-0 ${strictMode && canAdvancedFocus ? 'text-[var(--amber)]' : 'text-[var(--ink-muted)]'}`} aria-hidden="true" />
                    Strict mode
                  </span>
                  <span className={`text-[11px] font-semibold ${strictMode && canAdvancedFocus ? 'text-[var(--amber)]' : 'text-[var(--ink-muted)]'}`}>
                    {!canAdvancedFocus ? 'Sign in' : strictMode ? 'On' : 'Off'}
                  </span>
                </button>
              </div>

              {strictMode && (
                <p className="text-[11px] text-[var(--ink-secondary)] flex items-start gap-1.5 leading-snug">
                  <AlertTriangle className="w-3.5 h-3.5 text-[var(--amber)] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    Early exit penalty: {LOCK_BYPASS_CHEAT_ELO} Elo, {LOCK_BYPASS_CHEAT_HONOR} Honor.
                  </span>
                </p>
              )}

              {/* Gap-Effect Random Micro-Rests selector */}
              <div className="space-y-1.5">
                <span className="block text-[12px] font-medium text-[var(--ink-secondary)]">
                  Micro-rests
                </span>
                <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Gap rest cadence">
                  {([
                    { id: 'off', label: 'Off' },
                    { id: 'skill', label: 'Skill (2–3m)' },
                    { id: 'deep', label: 'Deep (10–15m)' },
                  ] as const).map((opt) => {
                    const active = gapMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setGapMode(opt.id)}
                        className={`min-h-[38px] px-2 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                          active
                            ? 'border-[var(--slate-border)] bg-[var(--slate-soft)] text-[var(--slate)]'
                            : 'border-[var(--border)] bg-[var(--inset-well)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {/* PHASE A — 30-SECOND VISUAL GAZE LOCK */}
          {phase === 'gaze_lock' && (
            <section
              className="calm-card rounded-3xl p-6 sm:p-10 flex flex-col items-center text-center gap-6"
              data-testid="focus-phase-gaze-lock"
            >
              <div className="space-y-1">
                <p className="text-[12px] text-[var(--ink-muted)]">Phase A · Visual target lock</p>
                <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
                  Rest your gaze on the center dot
                </h2>
                <p className="text-[13px] text-[var(--ink-secondary)]">
                  30 seconds of calm visual anchoring primes top-down focus before the clock begins.
                </p>
              </div>

              <div className="relative w-44 h-44 rounded-full border border-[var(--border)] bg-[var(--inset-well)] flex items-center justify-center">
                <div className="w-5 h-5 rounded-full bg-[var(--ink)]" aria-hidden="true" />
                <span className="num absolute bottom-4 text-[13px] font-semibold text-[var(--ink-secondary)]">
                  {gazeSecondsLeft}s
                </span>
              </div>

              <button
                type="button"
                onClick={enterActiveSprint}
                data-testid="skip-gaze-lock-btn"
                className="calm-btn-secondary min-h-[44px] px-5 rounded-xl text-[13px] font-medium cursor-pointer transition-colors"
              >
                Skip to sprint
              </button>
            </section>
          )}

          {/* PHASE B — ACTIVE FOCUS CANVAS */}
          {phase === 'active' && (
            <section
              className="calm-card rounded-3xl p-5 sm:p-8 flex flex-col items-center text-center gap-5 relative"
              data-testid="focus-phase-active"
            >
              {/* Active intention & live Attention Switch Tax */}
              <div className="w-full flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <span className="text-[var(--ink-secondary)] truncate max-w-[60%]">
                  {intention.trim() || 'Focused work block'}
                </span>
                <span
                  data-testid="switch-tax-counter"
                  className="num text-[var(--ink-secondary)] whitespace-nowrap"
                >
                  {tabSwitches} switch{tabSwitches === 1 ? '' : 'es'}
                  {tabSwitches > 0 ? ` (~${taxMinutes}m tax)` : ''}
                </span>
              </div>

              {/* Gap-Effect 10-second micro-rest calm prompt */}
              {gapRestLeft > 0 && (
                <div
                  role="status"
                  data-testid="gap-rest-banner"
                  className="w-full rounded-2xl border border-[var(--sage-border)] bg-[var(--sage-soft)] p-3.5 text-center"
                >
                  <p className="text-[13px] font-semibold text-[var(--sage)] num">
                    10s gap rest ({gapRestLeft}s) — look away and do nothing
                  </p>
                  <p className="text-[11px] text-[var(--ink-secondary)] mt-0.5">
                    Brief blank pauses help your brain replay and lock in what you just worked on.
                  </p>
                </div>
              )}

              {/* Restless Warm-Up Reassurance (Minutes 0–8) */}
              {inWarmup && gapRestLeft === 0 && (
                <p
                  data-testid="warmup-reassurance"
                  className="text-[12px] text-[var(--ink-secondary)] max-w-[44ch] leading-relaxed"
                >
                  Warm-up phase — early restlessness is epinephrine mobilizing focus. Stay with the friction.
                </p>
              )}

              {/* Circular Clock */}
              <div className="relative w-[208px] h-[208px] flex items-center justify-center select-none">
                <svg
                  width={ringSize}
                  height={ringSize}
                  viewBox={`0 0 ${ringSize} ${ringSize}`}
                  fill="none"
                  aria-hidden="true"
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
                    stroke={strictMode ? 'var(--amber)' : 'var(--sage)'}
                    strokeWidth={strokeW}
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                    transform={`rotate(-90 ${ringSize / 2} ${ringSize / 2})`}
                    style={{ transition: 'stroke-dashoffset 250ms linear' }}
                  />
                </svg>

                <div className="absolute inset-0 flex flex-col items-center justify-center px-4">
                  <span
                    data-testid="focus-clock"
                    className="num text-[44px] font-semibold tracking-[-0.04em] text-[var(--ink)] leading-none"
                  >
                    {formatFocusClock(remainingSeconds)}
                  </span>
                  <span className="text-[11px] text-[var(--ink-muted)] mt-2">
                    {strictMode ? 'Strict lock' : running ? 'Deep focus' : 'Paused'}
                    {wakeLockActive ? ' · Screen awake' : ''}
                  </span>
                </div>
              </div>

              {/* Active Controls */}
              <div className="flex flex-wrap items-center justify-center gap-2.5 w-full max-w-sm">
                {!strictMode && (
                  <button
                    type="button"
                    onClick={handleTogglePause}
                    data-testid="focus-pause-btn"
                    className="calm-btn-primary flex-1 min-w-[130px] min-h-[48px] px-5 rounded-xl text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    {running ? (
                      <>
                        <Pause className="w-4 h-4" aria-hidden="true" />
                        Pause
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4" aria-hidden="true" />
                        Resume
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setSoundMuted((m) => !m)}
                  aria-label={soundMuted ? 'Unmute audio' : 'Mute audio'}
                  className="calm-btn-secondary min-h-[48px] min-w-[48px] px-4 rounded-xl inline-flex items-center justify-center cursor-pointer transition-colors"
                >
                  {soundMuted ? (
                    <VolumeX className="w-4 h-4 text-[var(--ink-secondary)]" aria-hidden="true" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-[var(--sage)]" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmExitOpen(true)}
                  data-testid="focus-quit-btn"
                  className={`min-h-[48px] px-4 rounded-xl border text-[13px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    strictMode
                      ? 'border-[var(--amber-border)] bg-[var(--amber-soft)] text-[var(--amber)] flex-1'
                      : 'calm-btn-secondary'
                  }`}
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  <span>{strictMode ? 'Quit strict block' : 'End'}</span>
                </button>
              </div>

              {confirmExitOpen && (
                <div
                  role="alertdialog"
                  aria-modal="true"
                  aria-labelledby="quit-dialog-title"
                  className="w-full max-w-sm rounded-2xl border border-[var(--amber-border)] bg-[var(--surface)] p-4 text-left space-y-3"
                >
                  <p id="quit-dialog-title" className="text-[14px] font-semibold text-[var(--ink)]">
                    {strictMode
                      ? 'End Strict Deep Focus early?'
                      : 'End this focus block early?'}
                  </p>
                  <p className="text-[12px] text-[var(--ink-secondary)] leading-relaxed">
                    {strictMode
                      ? `This records a Lock Bypass (${LOCK_BYPASS_CHEAT_ELO} Elo, ${LOCK_BYPASS_CHEAT_HONOR} Honor) and adds a weathered mark to your Living Focus Portfolio.`
                      : 'This adds an honest weathered mark to your portfolio with no Elo penalty.'}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmExitOpen(false)}
                      className="calm-btn-primary flex-1 min-h-[42px] px-3 rounded-xl text-[13px] font-semibold cursor-pointer transition-colors"
                    >
                      Keep focusing
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmAbandon}
                      data-testid="confirm-abandon-btn"
                      className="calm-btn-secondary min-h-[42px] px-3 rounded-xl text-[13px] font-medium cursor-pointer transition-colors"
                    >
                      End block
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* PHASE C — MANDATORY SCREEN-FREE PANORAMIC DEFOCUS COOLDOWN */}
          {phase === 'cooldown' && (
            <section
              className="calm-card rounded-3xl p-5 sm:p-8 text-center space-y-5"
              data-testid="focus-phase-cooldown"
            >
              <div className="mx-auto w-12 h-12 rounded-2xl bg-[var(--sage-soft)] border border-[var(--sage-border)] flex items-center justify-center">
                <ShieldCheck className="w-6 h-6 text-[var(--sage)]" aria-hidden="true" />
              </div>

              <div className="space-y-1.5">
                <p className="text-[12px] text-[var(--sage)] font-semibold">Block complete</p>
                <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-[var(--ink)] [text-wrap:balance]">
                  Do NOT scroll — step away &amp; look far
                </h2>
                <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed max-w-[44ch] mx-auto">
                  Look at the horizon, drink water, stretch, or run a 10-min NSDR before your next block.
                </p>
              </div>

              <div className="rounded-2xl border border-[var(--slate-border)] bg-[var(--slate-soft)] py-4 px-5">
                <span className="num text-[42px] font-semibold tracking-[-0.04em] text-[var(--ink)] leading-none">
                  {formatFocusClock(cooldownSecondsLeft)}
                </span>
                <p className="text-[12px] text-[var(--ink-secondary)] mt-1.5">
                  {cooldownSecondsLeft === 0
                    ? 'Cooldown complete — close this tab or begin fresh.'
                    : 'Panoramic defocus cooldown'}
                </p>
              </div>

              {/* Short Resume Note (FocusKit style) */}
              <div className="space-y-2 text-left">
                <label
                  htmlFor="focus-resume-note"
                  className="block text-[12px] font-medium text-[var(--ink-secondary)]"
                >
                  Write 1 short resume line for your next block
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="focus-resume-note"
                    type="text"
                    value={resumeNoteInput}
                    onChange={(e) => {
                      setResumeNoteInput(e.target.value);
                      setResumeNoteSaved(false);
                    }}
                    placeholder="e.g., Next: write error cases for parser"
                    className="calm-input flex-1 min-h-[44px] rounded-xl px-3.5 text-[14px]"
                  />
                  <button
                    type="button"
                    onClick={handleSaveResumeNote}
                    className="calm-btn-secondary min-h-[44px] px-4 rounded-xl text-[13px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    {resumeNoteSaved && <Check className="w-4 h-4 text-[var(--sage)]" aria-hidden="true" />}
                    <span>{resumeNoteSaved ? 'Saved' : 'Save note'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setWorkspaceTab('nsdr')}
                  className="min-h-[46px] px-4 rounded-xl border border-[var(--sage-border)] bg-[var(--sage-soft)] text-[var(--sage)] text-[13px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Wind className="w-4 h-4" aria-hidden="true" />
                  <span>Run 10-min NSDR</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPhase('setup');
                    setRemainingSeconds(selectedTier.focusMinutes * 60);
                  }}
                  className="calm-btn-primary min-h-[46px] px-4 rounded-xl text-[13px] font-semibold cursor-pointer transition-colors"
                >
                  Done — return to setup
                </button>
              </div>
            </section>
          )}

          {/* LIVING FOCUS PORTFOLIO */}
          {portfolio.portfolioTiles.length > 0 && (
            <section className="calm-card rounded-2xl p-5 space-y-4" data-testid="focus-portfolio">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-[14px] font-semibold text-[var(--ink)]">Living Focus Portfolio</h2>
                <span className="num text-[12px] text-[var(--ink-secondary)]">
                  {portfolio.totalCompleted} intact · {portfolio.totalAbandoned} weathered
                </span>
              </div>

              {/* Honest visual tile grid */}
              <div
                className="flex flex-wrap gap-1.5"
                aria-label="Recent focus blocks portfolio"
              >
                {portfolio.portfolioTiles.map((tile) => {
                  const isWeathered = tile.status === 'abandoned';
                  return (
                    <span
                      key={tile.id}
                      title={`${tile.durationMinutes}m · ${tile.intention} (${isWeathered ? 'weathered' : 'completed'})`}
                      className={`w-6 h-6 rounded-md border flex items-center justify-center text-[10px] num font-semibold ${
                        isWeathered
                          ? 'bg-[var(--terracotta-soft)] border-[var(--terracotta-border)] text-[var(--terracotta)]'
                          : 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--sage)]'
                      }`}
                    >
                      {tile.durationMinutes >= 50 ? 'L' : ''}
                    </span>
                  );
                })}
              </div>

              <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] pt-1">
                {portfolio.portfolioTiles.slice(0, 5).map((s) => (
                  <li
                    key={s.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-[12px] sm:text-[13px]"
                  >
                    <div className="min-w-0">
                      <p className="text-[var(--ink)] truncate">{s.intention}</p>
                      {s.resumeNote && (
                        <p className="text-[11px] text-[var(--ink-muted)] truncate">
                          Next: {s.resumeNote}
                        </p>
                      )}
                    </div>
                    <span className="num text-[11px] sm:text-[12px] text-[var(--ink-secondary)] whitespace-nowrap shrink-0">
                      {s.status === 'abandoned' ? 'Weathered · ' : ''}
                      {s.durationMinutes}m
                      {(s.tabSwitches ?? 0) > 0 ? ` · ${s.tabSwitches} sw` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
});
