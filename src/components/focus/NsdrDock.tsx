import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Info, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { getFocusAudioEngine } from '../../services/focusAudio';
import { createFocusRecord, formatFocusClock } from '../../services/focusService';
import type { FocusSessionRecord } from '../../types';

interface NsdrDockProps {
  initialDuration?: 10 | 20;
  onCompleteSession: (record: FocusSessionRecord) => void;
  onBackToFocus: () => void;
}

interface NsdrCue {
  atFraction: number;
  title: string;
  script: string;
}

const NSDR_CUES: readonly NsdrCue[] = [
  {
    atFraction: 0.0,
    title: 'Settle & soften',
    script: 'Lie down or lean back comfortably. Let your eyes close and take one long slow exhale.',
  },
  {
    atFraction: 0.14,
    title: 'Physiological sigh',
    script: 'Inhale deeply through your nose, add a short second sip of air, then sigh slowly out through your mouth.',
  },
  {
    atFraction: 0.28,
    title: 'Right side body scan',
    script: 'Move attention lightly to your right hand, right arm, right shoulder, and right foot. Let each soften heavy.',
  },
  {
    atFraction: 0.44,
    title: 'Left side body scan',
    script: 'Now shift awareness to your left hand, left arm, left shoulder, and left foot. Nothing to force or fix.',
  },
  {
    atFraction: 0.60,
    title: 'Jaw, face & forehead',
    script: 'Release your tongue from the roof of your mouth. Unclench the jaw and let the space behind your eyes widen.',
  },
  {
    atFraction: 0.76,
    title: 'Passive resting awareness',
    script: 'Notice the quiet rise and fall of your breath without steering it. Let thoughts drift by like weather.',
  },
  {
    atFraction: 0.90,
    title: 'Gentle return',
    script: 'Deepen one breath. Wiggle fingers and toes slowly, keeping this calm clarity with you.',
  },
] as const;

export const NsdrDock = memo(function NsdrDock({
  initialDuration = 10,
  onCompleteSession,
  onBackToFocus,
}: NsdrDockProps) {
  const [durationMinutes, setDurationMinutes] = useState<10 | 20>(initialDuration);
  const [secondsLeft, setSecondsLeft] = useState(initialDuration * 60);
  const [running, setRunning] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [droneEnabled, setDroneEnabled] = useState(true);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [speechRate, setSpeechRate] = useState(0.82);
  const [showScienceInfo, setShowScienceInfo] = useState(false);

  const speechSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance === 'function';

  const lastCueIdxRef = useRef<number>(-1);
  const endTimeRef = useRef<number | null>(null);
  const completedRef = useRef(false);
  const secondsLeftRef = useRef(secondsLeft);
  secondsLeftRef.current = secondsLeft;

  const totalSeconds = durationMinutes * 60;
  const elapsedFraction = Math.min(1, Math.max(0, (totalSeconds - secondsLeft) / totalSeconds));

  const currentCueIndex = useMemo(() => {
    let idx = 0;
    for (let i = 0; i < NSDR_CUES.length; i++) {
      if (elapsedFraction >= NSDR_CUES[i].atFraction) idx = i;
    }
    return idx;
  }, [elapsedFraction]);

  const currentCue = NSDR_CUES[currentCueIndex];

  const speakCue = useCallback(
    (text: string) => {
      if (!speechSupported || !voiceEnabled) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new window.SpeechSynthesisUtterance(text);
        utter.rate = speechRate;
        utter.pitch = 0.92;
        utter.volume = 0.85;
        window.speechSynthesis.speak(utter);
      } catch {
        // Silent cue fallback
      }
    },
    [speechRate, speechSupported, voiceEnabled]
  );

  const stopAudioAndSpeech = useCallback(() => {
    getFocusAudioEngine().stopSoundscape();
    if (speechSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }, [speechSupported]);

  useEffect(() => {
    return () => {
      stopAudioAndSpeech();
    };
  }, [stopAudioAndSpeech]);

  useEffect(() => {
    if (!running) return;
    if (lastCueIdxRef.current !== currentCueIndex) {
      lastCueIdxRef.current = currentCueIndex;
      speakCue(currentCue.script);
      if (currentCueIndex > 0) {
        getFocusAudioEngine().playChime('micro_rest', droneEnabled);
      }
    }
  }, [currentCue.script, currentCueIndex, droneEnabled, running, speakCue]);

  useEffect(() => {
    if (!running) return;
    if (endTimeRef.current === null) {
      endTimeRef.current = Date.now() + secondsLeftRef.current * 1000;
    }
    const id = window.setInterval(() => {
      if (endTimeRef.current === null) return;
      const left = Math.ceil((endTimeRef.current - Date.now()) / 1000);
      if (left <= 0) {
        window.clearInterval(id);
        setSecondsLeft(0);
        setRunning(false);
        setCompleted(true);
        endTimeRef.current = null;
      } else {
        setSecondsLeft(left);
      }
    }, 300);
    return () => window.clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (completed && !completedRef.current) {
      completedRef.current = true;
      stopAudioAndSpeech();
      getFocusAudioEngine().playChime('complete', droneEnabled);
      onCompleteSession(
        createFocusRecord({
          durationMinutes,
          intention: `${durationMinutes}-min NSDR recovery`,
          status: 'completed',
          kind: 'nsdr',
          soundPreset: droneEnabled ? 'pink' : 'none',
        })
      );
    }
  }, [completed, droneEnabled, durationMinutes, onCompleteSession, stopAudioAndSpeech]);

  const handleToggleRun = () => {
    const engine = getFocusAudioEngine();
    engine.unlock();
    if (completed) {
      completedRef.current = false;
      lastCueIdxRef.current = -1;
      setCompleted(false);
      setSecondsLeft(durationMinutes * 60);
      endTimeRef.current = Date.now() + durationMinutes * 60 * 1000;
      setRunning(true);
      if (droneEnabled) engine.startSoundscape('nsdr_theta', 0.42);
      engine.playChime('start', droneEnabled);
      return;
    }
    if (running) {
      setRunning(false);
      endTimeRef.current = null;
      stopAudioAndSpeech();
    } else {
      endTimeRef.current = Date.now() + secondsLeft * 1000;
      setRunning(true);
      if (droneEnabled) engine.startSoundscape('nsdr_theta', 0.42);
      engine.playChime('start', droneEnabled);
    }
  };

  const handlePickDuration = (mins: 10 | 20) => {
    stopAudioAndSpeech();
    setRunning(false);
    setCompleted(false);
    completedRef.current = false;
    lastCueIdxRef.current = -1;
    endTimeRef.current = null;
    setDurationMinutes(mins);
    setSecondsLeft(mins * 60);
  };

  const handleReset = () => {
    stopAudioAndSpeech();
    setRunning(false);
    setCompleted(false);
    completedRef.current = false;
    lastCueIdxRef.current = -1;
    endTimeRef.current = null;
    setSecondsLeft(durationMinutes * 60);
  };

  const handleToggleDrone = () => {
    const next = !droneEnabled;
    setDroneEnabled(next);
    const engine = getFocusAudioEngine();
    if (running) {
      if (next) engine.startSoundscape('nsdr_theta', 0.42);
      else engine.stopSoundscape();
    }
  };

  return (
    <section
      data-testid="nsdr-dock"
      className="calm-card rounded-3xl p-5 sm:p-7 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-[19px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
            NSDR Recovery Dock
          </h2>
          <p className="text-[12px] sm:text-[13px] text-[var(--ink-secondary)]">
            Guided Non-Sleep Deep Rest with gentle theta drone &amp; calm breath pacing.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowScienceInfo((v) => !v)}
          aria-expanded={showScienceInfo}
          data-testid="nsdr-science-btn"
          className="min-h-[38px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--inset-well)] text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <Info className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Evidence note</span>
        </button>
      </div>

      {showScienceInfo && (
        <div
          role="note"
          data-testid="nsdr-science-note"
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--inset-well)] p-3.5 text-[12px] leading-relaxed text-[var(--ink-secondary)]"
        >
          NSDR lowers autonomic arousal and supports post-focus consolidation. Note: the frequently cited{' '}
          <strong className="text-[var(--ink)]">Kjaer et al. (2002)</strong> PET study measured 8 experienced
          Yoga Nidra teachers during a 72-minute session — it does not prove guaranteed dopamine increases
          for short 10–20 minute audio scripts. Treat this as a calm recovery aid, not medical treatment.
        </div>
      )}

      {/* Duration picker */}
      <div className="flex items-center justify-center gap-2">
        {([10, 20] as const).map((mins) => {
          const active = durationMinutes === mins;
          return (
            <button
              key={mins}
              type="button"
              aria-pressed={active}
              onClick={() => handlePickDuration(mins)}
              className={`num min-h-[42px] px-5 rounded-xl border text-[13px] font-semibold cursor-pointer transition-colors ${
                active
                  ? 'border-[var(--sage-border)] bg-[var(--sage-soft)] text-[var(--sage)]'
                  : 'border-[var(--border)] bg-[var(--inset-well)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
              }`}
            >
              {mins} min NSDR
            </button>
          );
        })}
      </div>

      {/* Synchronized Cue Card */}
      <div className="rounded-2xl border border-[var(--slate-border)] bg-[var(--slate-soft)] p-5 text-center space-y-2.5">
        <span className="num text-[42px] font-semibold tracking-[-0.04em] text-[var(--ink)] leading-none block">
          {formatFocusClock(secondsLeft)}
        </span>
        <p className="text-[14px] font-semibold text-[var(--ink)]">
          {completed ? 'Recovery complete' : currentCue.title}
        </p>
        <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed max-w-[46ch] mx-auto">
          {completed
            ? 'Goal met — take a sip of water and ease back into the room gently.'
            : currentCue.script}
        </p>
        <div className="w-full h-1 rounded-full bg-[var(--border)] overflow-hidden mt-2">
          <div
            className="h-full bg-[var(--sage)] origin-left transition-transform duration-300 ease-linear"
            style={{ transform: `scaleX(${elapsedFraction.toFixed(3)})` }}
          />
        </div>
      </div>

      {/* Audio & Narration Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12px]">
        <button
          type="button"
          onClick={handleToggleDrone}
          aria-pressed={droneEnabled}
          className={`min-h-[44px] px-3.5 rounded-xl border font-medium flex items-center justify-between gap-2 cursor-pointer transition-colors ${
            droneEnabled
              ? 'border-[var(--sage-border)] bg-[var(--sage-soft)] text-[var(--sage)]'
              : 'border-[var(--border)] bg-[var(--inset-well)] text-[var(--ink-secondary)]'
          }`}
        >
          <span>Theta drone &amp; chimes</span>
          {droneEnabled ? <Volume2 className="w-4 h-4" aria-hidden="true" /> : <VolumeX className="w-4 h-4" aria-hidden="true" />}
        </button>

        <button
          type="button"
          disabled={!speechSupported}
          onClick={() => {
            const next = !voiceEnabled;
            setVoiceEnabled(next);
            if (!next && speechSupported) window.speechSynthesis.cancel();
          }}
          aria-pressed={voiceEnabled}
          className={`min-h-[44px] px-3.5 rounded-xl border font-medium flex items-center justify-between gap-2 transition-colors ${
            !speechSupported
              ? 'border-[var(--border-subtle)] bg-[var(--inset-well)] text-[var(--ink-muted)] cursor-not-allowed'
              : voiceEnabled
              ? 'border-[var(--slate-border)] bg-[var(--slate-soft)] text-[var(--slate)] cursor-pointer'
              : 'border-[var(--border)] bg-[var(--inset-well)] text-[var(--ink-secondary)] cursor-pointer'
          }`}
        >
          <span>{speechSupported ? 'Voice narration' : 'Silent cues only'}</span>
          <span className="num">{speechSupported ? (voiceEnabled ? `${speechRate.toFixed(2)}x` : 'Off') : 'N/A'}</span>
        </button>
      </div>

      {speechSupported && voiceEnabled && (
        <div className="flex items-center gap-3 px-1 text-[12px]">
          <label htmlFor="nsdr-pace" className="text-[var(--ink-secondary)] whitespace-nowrap">
            Voice pace
          </label>
          <input
            id="nsdr-pace"
            type="range"
            min={0.75}
            max={0.9}
            step={0.01}
            value={speechRate}
            onChange={(e) => setSpeechRate(Number(e.target.value))}
            className="flex-1 accent-[var(--sage)]"
          />
          <span className="num text-[var(--ink)] w-11 text-right">{speechRate.toFixed(2)}x</span>
        </div>
      )}

      {/* Main action row */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={handleToggleRun}
          data-testid="nsdr-toggle-btn"
          className="calm-btn-primary flex-1 min-w-[140px] min-h-[48px] px-5 rounded-xl text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
        >
          {running ? (
            <>
              <Pause className="w-4 h-4" aria-hidden="true" />
              Pause
            </>
          ) : (
            <>
              <Play className="w-4 h-4" aria-hidden="true" />
              {completed ? 'Run again' : 'Start NSDR'}
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleReset}
          aria-label="Reset NSDR timer"
          className="calm-btn-secondary min-h-[48px] min-w-[48px] px-4 rounded-xl inline-flex items-center justify-center cursor-pointer transition-colors"
        >
          <RotateCcw className="w-4 h-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => {
            stopAudioAndSpeech();
            onBackToFocus();
          }}
          className="calm-btn-secondary min-h-[48px] px-4 rounded-xl text-[13px] font-medium cursor-pointer transition-colors"
        >
          Back to Focus
        </button>
      </div>
    </section>
  );
});
