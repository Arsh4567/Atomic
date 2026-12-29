import { memo, useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';

interface CountUpProps {
  value: number;
  /** Turns the running number into text, for example hours or money */
  format?: (value: number) => string;
  durationMs?: number;
  className?: string;
}

/** Runs from the last value to the new one. Screen readers only get the final text. */
export const CountUp = memo(function CountUp({ value, format, durationMs = 900, className }: CountUpProps) {
  const reduced = usePrefersReducedMotion();
  const [shown, setShown] = useState(reduced ? value : 0);
  const fromRef = useRef(reduced ? value : 0);

  useEffect(() => {
    const from = fromRef.current;
    if (reduced || from === value) {
      fromRef.current = value;
      setShown(value);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const next = from + (value - from) * (1 - Math.pow(1 - t, 4));
      fromRef.current = t < 1 ? next : value;
      setShown(fromRef.current);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, durationMs, reduced]);

  const print = format ?? ((n: number) => Math.round(n).toLocaleString());
  return (
    <span className={className}>
      <span aria-hidden="true">{print(shown)}</span>
      <span className="sr-only">{print(value)}</span>
    </span>
  );
});
