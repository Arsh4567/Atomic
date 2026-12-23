import { memo, useEffect, useRef, useState } from 'react';

interface SlotState {
  place: number; // 0 = ones, 1 = tens, 2 = hundreds, ...
  char: string;
  outgoing: string | null;
  dir: 'up' | 'down' | null;
  key: number;
}

function buildPlaceSlots(value: number): { place: number; char: string }[] {
  const str = String(Math.max(0, Math.round(value)));
  const len = str.length;
  const list: { place: number; char: string }[] = [];
  for (let i = 0; i < len; i++) {
    list.push({
      place: len - 1 - i,
      char: str[i],
    });
  }
  return list;
}

interface RollingScoreProps {
  rating: number;
  /** True only when the user directly triggered the latest change (suppresses roll on initial load/import). */
  allowRoll?: boolean;
  className?: string;
}

/**
 * 3D mechanical digit roller keyed right-to-left by place value.
 * Only changed digits animate; rapid taps replace outgoing nodes cleanly.
 */
export const RollingScore = memo(function RollingScore({
  rating,
  allowRoll = true,
  className = '',
}: RollingScoreProps) {
  const rounded = Math.max(0, Math.round(rating));
  const [slots, setSlots] = useState<SlotState[]>(() =>
    buildPlaceSlots(rounded).map((s) => ({
      place: s.place,
      char: s.char,
      outgoing: null,
      dir: null,
      key: 0,
    }))
  );

  const prevValueRef = useRef<number>(rounded);
  const cleanupTimerRef = useRef<number | null>(null);
  const animSeqRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (cleanupTimerRef.current !== null) {
        window.clearTimeout(cleanupTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const prevValue = prevValueRef.current;
    if (prevValue === rounded) return;
    prevValueRef.current = rounded;

    if (cleanupTimerRef.current !== null) {
      window.clearTimeout(cleanupTimerRef.current);
      cleanupTimerRef.current = null;
    }

    const nextList = buildPlaceSlots(rounded);
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!allowRoll || reducedMotion) {
      setSlots(
        nextList.map((s) => ({
          place: s.place,
          char: s.char,
          outgoing: null,
          dir: null,
          key: 0,
        }))
      );
      return;
    }

    const dir: 'up' | 'down' = rounded > prevValue ? 'up' : 'down';
    const seq = ++animSeqRef.current;

    setSlots((currentSlots) => {
      const prevByPlace = new Map(currentSlots.map((s) => [s.place, s.char]));
      return nextList.map((s) => {
        const oldChar = prevByPlace.get(s.place);
        if (oldChar === s.char) {
          return {
            place: s.place,
            char: s.char,
            outgoing: null,
            dir: null,
            key: 0,
          };
        }
        return {
          place: s.place,
          char: s.char,
          outgoing: oldChar ?? '',
          dir,
          key: seq,
        };
      });
    });

    cleanupTimerRef.current = window.setTimeout(() => {
      setSlots((cur) =>
        cur.map((s) =>
          s.outgoing !== null ? { ...s, outgoing: null, dir: null } : s
        )
      );
      cleanupTimerRef.current = null;
    }, 380);
  }, [rounded, allowRoll]);

  return (
    <span
      className={`num inline-flex items-baseline ${className}`}
      aria-label={String(rounded)}
      data-testid="rolling-score"
    >
      {slots.map((slot) => (
        <span
          key={slot.place}
          aria-hidden="true"
          className="digit-stage"
        >
          {slot.outgoing !== null && slot.dir && (
            <span
              key={`out-${slot.key}`}
              className={`digit-slot ${
                slot.dir === 'up' ? 'digit-out-up' : 'digit-out-down'
              }`}
            >
              {slot.outgoing}
            </span>
          )}
          <span
            key={slot.outgoing !== null ? `in-${slot.key}` : `stay-${slot.char}`}
            className={`digit-slot ${
              slot.outgoing !== null && slot.dir
                ? slot.dir === 'up'
                  ? 'digit-in-up'
                  : 'digit-in-down'
                : ''
            }`}
          >
            {slot.char}
          </span>
        </span>
      ))}
    </span>
  );
});
