import { memo, useEffect, useRef, useState } from 'react';
import { Eye } from 'lucide-react';

interface PanoramicVisionResetProps {
  totalSeconds?: number;
  onComplete: () => void;
}

const STEPS = [
  'Uncross your gaze from the screen. Look 20+ feet away or out a window.',
  'Keep your head still and gently notice both left and right edges of the room.',
  'Soften your jaw and eyelids — let the whole visual field widen for 30 seconds.',
] as const;

export const PanoramicVisionReset = memo(function PanoramicVisionReset({
  totalSeconds = 30,
  onComplete,
}: PanoramicVisionResetProps) {
  const duration = Math.max(15, totalSeconds);
  const [secondsLeft, setSecondsLeft] = useState(duration);
  const completedRef = useRef(false);

  useEffect(() => {
    setSecondsLeft(duration);
    completedRef.current = false;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [duration]);

  useEffect(() => {
    if (secondsLeft === 0 && !completedRef.current) {
      completedRef.current = true;
      onComplete();
    }
  }, [onComplete, secondsLeft]);

  const progress = Math.min(1, Math.max(0, (duration - secondsLeft) / duration));
  const activeStep = progress < 0.33 ? 0 : progress < 0.66 ? 1 : 2;

  return (
    <div className="space-y-5 text-center" data-testid="panoramic-vision-reset">
      <div className="relative mx-auto w-full max-w-sm h-40 rounded-2xl border border-[var(--slate-border)] bg-[var(--slate-soft)] flex flex-col items-center justify-center px-5 overflow-hidden">
        {/* Corner peripheral cues */}
        <span aria-hidden="true" className="absolute top-3 left-3 w-3 h-3 border-t-2 border-l-2 border-[var(--slate)] rounded-tl-sm opacity-75" />
        <span aria-hidden="true" className="absolute top-3 right-3 w-3 h-3 border-t-2 border-r-2 border-[var(--slate)] rounded-tr-sm opacity-75" />
        <span aria-hidden="true" className="absolute bottom-3 left-3 w-3 h-3 border-b-2 border-l-2 border-[var(--slate)] rounded-bl-sm opacity-75" />
        <span aria-hidden="true" className="absolute bottom-3 right-3 w-3 h-3 border-b-2 border-r-2 border-[var(--slate)] rounded-br-sm opacity-75" />

        <Eye className="w-5 h-5 text-[var(--slate)] mb-1.5" strokeWidth={1.8} aria-hidden="true" />
        <span className="num text-[38px] font-semibold tracking-[-0.04em] text-[var(--ink)] leading-none">
          {secondsLeft}s
        </span>
        <span className="text-[12px] text-[var(--ink-secondary)] mt-1.5">
          {secondsLeft === 0 ? 'Vision widened — calm signal active' : 'Look far · widen your field'}
        </span>

        {/* Thin progress track */}
        <div className="w-full max-w-[200px] h-1 rounded-full bg-[var(--border)] mt-3 overflow-hidden">
          <div
            className="h-full bg-[var(--slate)] origin-left transition-transform duration-1000 ease-linear"
            style={{ transform: `scaleX(${progress.toFixed(3)})` }}
          />
        </div>
      </div>

      <p className="text-[14px] text-[var(--ink)] leading-relaxed max-w-[46ch] mx-auto">
        {STEPS[activeStep]}
      </p>
      <p className="text-[12px] text-[var(--ink-muted)]">
        Wider peripheral vision dials down narrow tunnel-vision stress.
      </p>
    </div>
  );
});
