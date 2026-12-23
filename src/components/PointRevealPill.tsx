import { memo, useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';

interface PointRevealPillProps {
  completed: boolean;
  earnedDelta: number | null;
  /** Increment strictly on a direct user tap for this item (0 on reload/import/rollover). */
  tapSeq: number;
}

/**
 * Grid-overlap 3D flip point reveal pill with strict DOM spoiler guard.
 * Uncompleted settled cards render ZERO point text anywhere in the DOM.
 */
export const PointRevealPill = memo(function PointRevealPill({
  completed,
  earnedDelta,
  tapSeq,
}: PointRevealPillProps) {
  const [displayDelta, setDisplayDelta] = useState<number | null>(
    completed ? earnedDelta : null
  );
  const [justCompleted, setJustCompleted] = useState(false);

  const prevCompletedRef = useRef(completed);
  const prevTapSeqRef = useRef(tapSeq);
  const clearTimerRef = useRef<number | null>(null);
  const sheenTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (clearTimerRef.current !== null) window.clearTimeout(clearTimerRef.current);
      if (sheenTimerRef.current !== null) window.clearTimeout(sheenTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const wasCompleted = prevCompletedRef.current;
    const isDirectTap = tapSeq !== prevTapSeqRef.current && tapSeq > 0;
    prevCompletedRef.current = completed;
    prevTapSeqRef.current = tapSeq;

    if (clearTimerRef.current !== null) {
      window.clearTimeout(clearTimerRef.current);
      clearTimerRef.current = null;
    }
    if (sheenTimerRef.current !== null) {
      window.clearTimeout(sheenTimerRef.current);
      sheenTimerRef.current = null;
    }

    if (completed) {
      setDisplayDelta(earnedDelta);
      if (!wasCompleted && isDirectTap) {
        setJustCompleted(true);
        sheenTimerRef.current = window.setTimeout(() => {
          setJustCompleted(false);
          sheenTimerRef.current = null;
        }, 650);
      } else if (!isDirectTap) {
        // Reload, rollover, or JSON import: show immediately with zero replay flash
        setJustCompleted(false);
      }
      return;
    }

    // Pending state
    setJustCompleted(false);
    if (wasCompleted && isDirectTap) {
      // Keep displayDelta visible for 420ms while rotating back past 90deg, then clear DOM
      clearTimerRef.current = window.setTimeout(() => {
        setDisplayDelta(null);
        clearTimerRef.current = null;
      }, 420);
    } else {
      setDisplayDelta(null);
    }
  }, [completed, earnedDelta, tapSeq]);

  const showBackText = completed || displayDelta !== null;
  const shownDelta = completed ? earnedDelta ?? displayDelta : displayDelta;
  const isZero = shownDelta === 0;

  return (
    <span className="flip-stage" data-testid="point-flip-stage">
      <span
        className={`flip-inner ${completed ? 'is-flipped' : ''} ${
          completed && justCompleted ? 'just-completed' : ''
        }`}
      >
        <span className="flip-face flip-front" aria-hidden="true">
          <Sparkles className="w-3 h-3 text-[var(--ink-secondary)]" strokeWidth={2} />
          <span className="num text-[11px] font-semibold leading-none text-[var(--ink-secondary)]">?</span>
        </span>

        <span
          className={`flip-face flip-back num ${isZero ? 'is-zero' : ''}`}
          aria-hidden={!completed}
          data-testid="point-flip-back"
        >
          {showBackText && shownDelta !== null ? `+${shownDelta}` : ''}
        </span>
      </span>
    </span>
  );
});
