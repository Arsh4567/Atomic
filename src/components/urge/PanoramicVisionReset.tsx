import { memo, useEffect, useRef, useState } from 'react';
import { ChevronDown, Eye, ShieldAlert } from 'lucide-react';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';

interface PanoramicVisionResetProps {
  totalSeconds?: number;
  onComplete: () => void;
}

const STEPS = [
  'Follow the glowing dot gently left and right, or look 20+ feet away.',
  'Keep your head still and notice both the left and right edges of the room.',
  'Drop your shoulders and pair this wide view with 2 slow double-inhale breaths.',
] as const;

const PHASE_LABELS = ['Phase 1 · 0–10s', 'Phase 2 · 11–20s', 'Phase 3 · 21–30s'] as const;

export const PanoramicVisionReset = memo(function PanoramicVisionReset({
  totalSeconds = 30,
  onComplete,
}: PanoramicVisionResetProps) {
  const duration = Math.max(15, totalSeconds);
  const [secondsLeft, setSecondsLeft] = useState(duration);
  const [dotPct, setDotPct] = useState(50);
  const [safetyOpen, setSafetyOpen] = useState(false);
  const completedRef = useRef(false);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    setSecondsLeft(duration);
    completedRef.current = false;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [duration]);

  // Smooth 1 Hz horizontal lateral eye-tracking sweep (1 full cycle per 1.0s), static when reduced motion is on
  useEffect(() => {
    if (reducedMotion || secondsLeft === 0) {
      setDotPct(50);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const elapsedSec = (now - start) / 1000;
      // 1 Hz sinusoidal glide between 10% and 90%
      const pct = 50 + 40 * Math.sin(elapsedSec * Math.PI * 2);
      setDotPct(pct);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reducedMotion, secondsLeft]);

  useEffect(() => {
    if (secondsLeft === 0 && !completedRef.current) {
      completedRef.current = true;
      onComplete();
    }
  }, [onComplete, secondsLeft]);

  const elapsed = duration - secondsLeft;
  const progress = Math.min(1, Math.max(0, elapsed / duration));
  const activeStep = elapsed < 10 ? 0 : elapsed < 20 ? 1 : 2;

  return (
    <div className="space-y-4 text-center" data-testid="panoramic-vision-reset">
      <div className="relative mx-auto w-full max-w-sm h-48 rounded-2xl border border-[var(--slate-border)] bg-[var(--slate-soft)] flex flex-col items-center justify-center px-5 overflow-hidden">
        {/* Corner wide-view markers */}
        <span aria-hidden="true" className="absolute top-3 left-3 w-3 h-3 border-t-2 border-l-2 border-[var(--slate)] rounded-tl-sm opacity-75" />
        <span aria-hidden="true" className="absolute top-3 right-3 w-3 h-3 border-t-2 border-r-2 border-[var(--slate)] rounded-tr-sm opacity-75" />
        <span aria-hidden="true" className="absolute bottom-3 left-3 w-3 h-3 border-b-2 border-l-2 border-[var(--slate)] rounded-bl-sm opacity-75" />
        <span aria-hidden="true" className="absolute bottom-3 right-3 w-3 h-3 border-b-2 border-r-2 border-[var(--slate)] rounded-br-sm opacity-75" />

        {/* 10s phase pill */}
        <span
          role="status"
          className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--urge)] mb-1"
        >
          {secondsLeft === 0 ? 'Reset complete' : PHASE_LABELS[activeStep]}
        </span>

        {/* 1 Hz Horizontal Eye-Tracking Sweep Track */}
        <div
          className="relative w-full h-7 flex items-center mb-1.5"
          aria-label={
            reducedMotion
              ? 'Static center focus point (reduced motion enabled)'
              : 'Gentle left-to-right eye-tracking dot moving once per second'
          }
        >
          <div className="w-full h-[2px] rounded-full bg-[var(--border-strong)]" />
          <span
            aria-hidden="true"
            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full"
            style={{
              left: `${dotPct.toFixed(1)}%`,
              background: 'radial-gradient(circle, var(--amber) 35%, var(--urge) 100%)',
              boxShadow: '0 0 14px var(--amber-glow), 0 0 6px var(--urge)',
            }}
          />
        </div>

        <div className="flex items-center gap-2">
          <Eye className="w-4 h-4 text-[var(--slate)]" strokeWidth={1.8} aria-hidden="true" />
          <span className="num text-[34px] font-semibold tracking-[-0.04em] text-[var(--ink)] leading-none">
            {secondsLeft}s
          </span>
        </div>

        <span className="text-[12px] text-[var(--ink-secondary)] mt-1">
          {secondsLeft === 0
            ? 'Wide gaze active — take one slow breath out'
            : 'Follow softly · widen your view'}
        </span>

        {/* Thin progress track */}
        <div className="w-full max-w-[200px] h-1 rounded-full bg-[var(--border)] mt-2.5 overflow-hidden">
          <div
            className="h-full bg-[var(--slate)] origin-left transition-transform duration-1000 ease-linear"
            style={{ transform: `scaleX(${progress.toFixed(3)})` }}
          />
        </div>
      </div>

      <p className="text-[14px] text-[var(--ink)] leading-relaxed max-w-[46ch] mx-auto">
        {STEPS[activeStep]}
      </p>
      <p className="text-[12px] text-[var(--ink-muted)] max-w-[48ch] mx-auto">
        Works best when paired with slow double-inhale breathing — wide gaze plus gentle left-to-right eye movement helps dial down tense tunnel focus.
      </p>

      {/* Collapsible Cold-Water Safety Note (DBT TIPP) */}
      <div className="mx-auto max-w-sm text-left rounded-2xl border border-[var(--border)] bg-[var(--inset-well)]">
        <button
          type="button"
          onClick={() => setSafetyOpen((v) => !v)}
          aria-expanded={safetyOpen}
          className="w-full min-h-[44px] px-3.5 py-2 flex items-center justify-between gap-2 text-[12.5px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-[var(--amber)] shrink-0" aria-hidden="true" />
            Cold-water face reset safety note
          </span>
          <ChevronDown
            className={`w-4 h-4 shrink-0 transition-transform ${safetyOpen ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>
        {safetyOpen && (
          <div className="px-3.5 pb-3 text-[12px] leading-relaxed text-[var(--ink-secondary)] border-t border-[var(--border-subtle)] pt-2.5 space-y-1.5">
            <p>
              If you add a cold-water reset (DBT TIPP), use cool water{' '}
              <strong className="text-[var(--ink)]">10°C / 50°F or warmer</strong> on your face or a cool pack for{' '}
              <strong className="text-[var(--ink)]">15–30 seconds only</strong>.
            </p>
            <p className="text-[var(--ink-muted)]">
              Skip cold-water face immersion if you have a heart condition, irregular heartbeat, take beta-blockers, or have an eating disorder. Stick with slow breathing instead.
            </p>
          </div>
        )}
      </div>
    </div>
  );
});
