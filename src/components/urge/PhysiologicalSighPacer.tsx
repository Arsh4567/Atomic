import { memo, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Smartphone } from 'lucide-react';
import { playBreathChime } from '../../utils/chime';
import {
  hapticBreathExhale,
  hapticBreathInhale,
  hapticBreathTopUp,
} from '../../utils/haptics';

interface PhysiologicalSighPacerProps {
  totalSeconds: number;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  onToggleSound: () => void;
  onToggleHaptics: () => void;
  onComplete: () => void;
}

type BreathPhase = 'inhale1' | 'inhale2' | 'exhale';

const INHALE_1_MS = 2500;
const INHALE_2_MS = 1000;
const EXHALE_MS = 6000;
const CYCLE_MS = INHALE_1_MS + INHALE_2_MS + EXHALE_MS; // 9500ms

function getBreathState(cyclePosMs: number): {
  phase: BreathPhase;
  label: string;
  hint: string;
  outerScale: number;
  innerScale: number;
  phaseRemainingSec: number;
} {
  if (cyclePosMs < INHALE_1_MS) {
    const t = cyclePosMs / INHALE_1_MS;
    const eased = 1 - Math.pow(1 - t, 2);
    return {
      phase: 'inhale1',
      label: 'Inhale deeply',
      hint: 'Nose · 2.5s',
      outerScale: 0.72 + eased * 0.24,
      innerScale: 0.68 + eased * 0.22,
      phaseRemainingSec: Math.max(0.1, (INHALE_1_MS - cyclePosMs) / 1000),
    };
  }
  if (cyclePosMs < INHALE_1_MS + INHALE_2_MS) {
    const p = cyclePosMs - INHALE_1_MS;
    const t = p / INHALE_2_MS;
    return {
      phase: 'inhale2',
      label: 'Sharp top-up inhale',
      hint: 'Second sip · 1.0s',
      outerScale: 0.96 + t * 0.14,
      innerScale: 0.9 + t * 0.16,
      phaseRemainingSec: Math.max(0.1, (INHALE_2_MS - p) / 1000),
    };
  }
  const p = cyclePosMs - (INHALE_1_MS + INHALE_2_MS);
  const t = p / EXHALE_MS;
  const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  return {
    phase: 'exhale',
    label: 'Long slow exhale',
    hint: 'Mouth · 6.0s',
    outerScale: 1.1 - eased * 0.38,
    innerScale: 1.06 - eased * 0.38,
    phaseRemainingSec: Math.max(0.1, (EXHALE_MS - p) / 1000),
  };
}

export const PhysiologicalSighPacer = memo(function PhysiologicalSighPacer({
  totalSeconds,
  soundEnabled,
  hapticsEnabled,
  onToggleSound,
  onToggleHaptics,
  onComplete,
}: PhysiologicalSighPacerProps) {
  const [selectedCycles, setSelectedCycles] = useState<number>(() =>
    Math.min(6, Math.max(3, Math.round(totalSeconds / 9.5)))
  );
  const targetMs = Math.max(totalSeconds * 1000, selectedCycles * CYCLE_MS);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [done, setDone] = useState(false);

  const lastPhaseRef = useRef<BreathPhase | null>(null);
  const completedRef = useRef(false);
  const startTimeRef = useRef<number>(Date.now());
  const soundRef = useRef(soundEnabled);
  const hapticsRef = useRef(hapticsEnabled);
  soundRef.current = soundEnabled;
  hapticsRef.current = hapticsEnabled;

  useEffect(() => {
    startTimeRef.current = Date.now();
    completedRef.current = false;
    setElapsedMs(0);
    setDone(false);
    lastPhaseRef.current = null;
  }, [totalSeconds, selectedCycles]);

  useEffect(() => {
    if (done) return;
    const tick = () => {
      const nowElapsed = Math.min(targetMs, Date.now() - startTimeRef.current);
      setElapsedMs(nowElapsed);

      const currentCyclePos = nowElapsed % CYCLE_MS;
      const info = getBreathState(currentCyclePos);

      if (info.phase !== lastPhaseRef.current && nowElapsed < targetMs) {
        lastPhaseRef.current = info.phase;
        if (soundRef.current) {
          playBreathChime(info.phase, true);
        }
        if (hapticsRef.current) {
          if (info.phase === 'inhale1') hapticBreathInhale();
          else if (info.phase === 'inhale2') hapticBreathTopUp();
          else hapticBreathExhale();
        }
      }

      if (nowElapsed >= targetMs && !completedRef.current) {
        completedRef.current = true;
        setDone(true);
        if (soundRef.current) playBreathChime('complete', true);
        onComplete();
      }
    };

    tick();
    const id = window.setInterval(tick, 80);
    return () => window.clearInterval(id);
  }, [done, onComplete, targetMs]);

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const breath = getBreathState(elapsedMs % CYCLE_MS);
  const remainingSec = Math.max(0, Math.ceil((targetMs - elapsedMs) / 1000));
  const currentCycle = Math.min(
    Math.ceil(targetMs / CYCLE_MS),
    Math.floor(elapsedMs / CYCLE_MS) + 1
  );
  const totalCycles = Math.ceil(targetMs / CYCLE_MS);

  const ringColor =
    breath.phase === 'exhale'
      ? 'var(--sage)'
      : breath.phase === 'inhale2'
      ? 'var(--amber)'
      : 'var(--slate)';
  const ringSoft =
    breath.phase === 'exhale'
      ? 'var(--sage-soft)'
      : breath.phase === 'inhale2'
      ? 'var(--amber-soft)'
      : 'var(--slate-soft)';

  return (
    <div className="space-y-5" data-testid="physiological-sigh-pacer">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--ink-secondary)]">
        <span className="num">
          Cycle {currentCycle} of {totalCycles} · {remainingSec}s left
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? 'Mute breath chime' : 'Enable breath chime'}
            className="min-h-[36px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--inset-well)] text-[var(--ink-secondary)] hover:text-[var(--ink)] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span className="text-[11px] font-medium">Chime</span>
          </button>
          <button
            type="button"
            onClick={onToggleHaptics}
            aria-pressed={hapticsEnabled}
            aria-label={hapticsEnabled ? 'Disable haptic pulse' : 'Enable haptic pulse'}
            className={`min-h-[36px] px-2.5 rounded-lg border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              hapticsEnabled
                ? 'border-[var(--sage-border)] bg-[var(--sage-soft)] text-[var(--sage-strong)]'
                : 'border-[var(--border)] bg-[var(--inset-well)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="text-[11px] font-medium">Haptic</span>
          </button>
        </div>
      </div>

      {/* Concentric breathing ring */}
      <div className="relative mx-auto w-56 h-56 sm:w-64 sm:h-64 flex items-center justify-center">
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-full border will-change-transform transition-transform duration-150 ease-linear"
          style={{
            borderColor: ringColor,
            backgroundColor: ringSoft,
            opacity: 0.48,
            transform: prefersReducedMotion ? 'scale(1)' : `scale(${breath.outerScale.toFixed(3)})`,
          }}
        />
        <div
          aria-hidden="true"
          className="absolute w-40 h-40 sm:w-44 sm:h-44 rounded-full border will-change-transform transition-transform duration-150 ease-linear"
          style={{
            borderColor: ringColor,
            backgroundColor: ringSoft,
            opacity: 0.72,
            transform: prefersReducedMotion ? 'scale(1)' : `scale(${breath.innerScale.toFixed(3)})`,
          }}
        />
        <div className="relative z-10 flex flex-col items-center text-center px-4">
          <span
            data-testid="sigh-phase-label"
            className="text-[15px] sm:text-[16px] font-semibold tracking-[-0.015em] text-[var(--ink)] leading-tight"
          >
            {done ? 'Breath complete' : breath.label}
          </span>
          <span className="num text-[34px] font-semibold tracking-[-0.04em] text-[var(--ink)] leading-none mt-2">
            {done ? '0s' : `${breath.phaseRemainingSec.toFixed(1)}s`}
          </span>
          <span className="text-[11px] text-[var(--ink-secondary)] mt-1.5">
            {done ? 'Nervous system steadier' : breath.hint}
          </span>
        </div>
      </div>

      {/* Optional cycle selector (3-6 cycles) */}
      <div className="flex items-center justify-center gap-2 text-[12px]">
        <span className="text-[var(--ink-muted)]">Cycles:</span>
        {[3, 4, 5, 6].map((c) => {
          const active = selectedCycles === c;
          return (
            <button
              key={c}
              type="button"
              aria-pressed={active}
              onClick={() => setSelectedCycles(c)}
              className={`min-h-[36px] min-w-[36px] px-2.5 rounded-lg border font-medium num transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--sage-border)] bg-[var(--sage-soft)] text-[var(--sage-strong)]'
                  : 'border-[var(--border)] bg-[var(--inset-well)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
              }`}
            >
              {c}
            </button>
          );
        })}
      </div>
    </div>
  );
});
