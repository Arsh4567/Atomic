import { useCallback, useEffect, useRef, useState } from 'react';

export interface UseCountdownOptions {
  initialSeconds: number;
  autoStart?: boolean;
  onComplete?: () => void;
}

/**
 * Drift-free deadline-based countdown hook using Date.now() instead of tick decrementing.
 */
export function useCountdown({
  initialSeconds,
  autoStart = false,
  onComplete,
}: UseCountdownOptions) {
  const [secondsLeft, setSecondsLeft] = useState(Math.max(0, Math.round(initialSeconds)));
  const [running, setRunning] = useState(autoStart);
  const endTimeRef = useRef<number | null>(
    autoStart ? Date.now() + Math.max(0, Math.round(initialSeconds)) * 1000 : null
  );
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (!running) return;
    if (endTimeRef.current === null) {
      endTimeRef.current = Date.now() + Math.max(0, secondsLeft) * 1000;
    }
    const tick = () => {
      if (endTimeRef.current === null) return;
      const left = Math.max(0, Math.ceil((endTimeRef.current - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left <= 0) {
        window.clearInterval(id);
        endTimeRef.current = null;
        setRunning(false);
        if (!completedRef.current) {
          completedRef.current = true;
          onCompleteRef.current?.();
        }
      }
    };
    const id = window.setInterval(tick, 250);
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [running]);

  const start = useCallback(
    (overrideSeconds?: number) => {
      const target = Math.max(0, Math.round(overrideSeconds ?? secondsLeft));
      completedRef.current = false;
      setSecondsLeft(target);
      endTimeRef.current = Date.now() + target * 1000;
      setRunning(target > 0);
    },
    [secondsLeft]
  );

  const pause = useCallback(() => {
    if (endTimeRef.current !== null) {
      setSecondsLeft(Math.max(0, Math.ceil((endTimeRef.current - Date.now()) / 1000)));
      endTimeRef.current = null;
    }
    setRunning(false);
  }, []);

  const reset = useCallback(
    (nextSeconds?: number) => {
      const target = Math.max(0, Math.round(nextSeconds ?? initialSeconds));
      endTimeRef.current = null;
      completedRef.current = false;
      setRunning(false);
      setSecondsLeft(target);
    },
    [initialSeconds]
  );

  return { secondsLeft, running, start, pause, reset };
}
