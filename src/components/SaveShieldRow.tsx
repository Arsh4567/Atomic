import { memo, useEffect, useRef, useState } from 'react';
import { MAX_FREEZES } from '../engine/eloEngine';
import { hapticSaveWave } from '../utils/haptics';

interface SaveShieldRowProps {
  saves: number;
  max?: number;
  /** When true, wraps the 5 shields in an interactive button with tap wave / empty nudge. */
  interactive?: boolean;
  /** Compact spacing for narrow cards vs preview controls. */
  className?: string;
}

const ShieldActiveSvg = memo(function ShieldActiveSvg() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="w-5 h-5 block shrink-0"
    >
      <path
        d="M12 2.5L4.5 5.8V11.4C4.5 16.3 7.7 20.6 12 21.8C16.3 20.6 19.5 16.3 19.5 11.4V5.8L12 2.5Z"
        fill="var(--slate)"
        fillOpacity="0.92"
        stroke="var(--slate-border)"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
});

const ShieldSpentSvg = memo(function ShieldSpentSvg() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="w-5 h-5 block shrink-0"
    >
      <path
        d="M12 2.5L4.5 5.8V11.4C4.5 16.3 7.7 20.6 12 21.8C16.3 20.6 19.5 16.3 19.5 11.4V5.8L12 2.5Z"
        fill="transparent"
        stroke="var(--border-strong)"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
});

/**
 * Shared two-sided 3D Save Shield row used on Today and Settings preview.
 * React keys on .shield-wave-wrap stay strictly constant across earn/spend
 * so child 3D flips never remount or cancel mid-transition.
 */
export const SaveShieldRow = memo(function SaveShieldRow({
  saves,
  max = MAX_FREEZES,
  interactive = true,
  className = '',
}: SaveShieldRowProps) {
  const clamped = Math.max(0, Math.min(max, Math.round(saves)));
  const prevSavesRef = useRef<number>(clamped);

  const [delays, setDelays] = useState<number[]>(() => Array(max).fill(0));
  const [earningMap, setEarningMap] = useState<Record<number, boolean>>({});
  const [waving, setWaving] = useState(false);
  const [nudging, setNudging] = useState(false);

  const waveBusyRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  useEffect(() => {
    const prev = prevSavesRef.current;
    if (prev === clamped) return;
    prevSavesRef.current = clamped;

    const nextDelays = Array(max).fill(0);
    if (clamped < prev) {
      // Multi-day drop stagger (e.g. 5 -> 3)
      let step = 0;
      for (let idx = prev - 1; idx >= clamped; idx--) {
        nextDelays[idx] = step * 60;
        step++;
      }
      setDelays(nextDelays);
    } else {
      // Earning pop on newly activated shield(s)
      const newlyEarned: Record<number, boolean> = {};
      let step = 0;
      for (let idx = prev; idx < clamped; idx++) {
        nextDelays[idx] = step * 60;
        newlyEarned[idx] = true;
        step++;
      }
      setDelays(nextDelays);
      setEarningMap(newlyEarned);
      const t = window.setTimeout(() => {
        setEarningMap({});
      }, 450 + step * 60);
      timersRef.current.push(t);
    }
  }, [clamped, max]);

  const handleTap = () => {
    if (!interactive) return;
    if (clamped === 0) {
      if (nudging) return;
      hapticSaveWave();
      setNudging(true);
      const t = window.setTimeout(() => setNudging(false), 200);
      timersRef.current.push(t);
      return;
    }

    if (waveBusyRef.current) return;
    waveBusyRef.current = true;
    hapticSaveWave();
    setWaving(true);

    const totalMs = clamped * 55 + 520;
    const t = window.setTimeout(() => {
      setWaving(false);
      waveBusyRef.current = false;
    }, totalMs);
    timersRef.current.push(t);
  };

  const shields = (
    <span
      className={`inline-flex items-center gap-1.5 shield-row-nudge ${className}`}
      data-nudging={nudging ? 'true' : undefined}
    >
      {Array.from({ length: max }).map((_, idx) => {
        const isActive = idx < clamped;
        const isWaveTarget = waving && isActive;
        const isEarning = Boolean(earningMap[idx]);

        return (
          <span
            key={idx}
            className="shield-wave-wrap"
            data-wave={isWaveTarget ? 'true' : undefined}
            data-earning={isEarning ? 'true' : undefined}
            style={
              isWaveTarget
                ? { animationDelay: `${idx * 55}ms` }
                : undefined
            }
          >
            <span className="shield-stage">
              <span
                className={`shield-inner ${isActive ? '' : 'is-spent'}`}
                style={{ transitionDelay: `${delays[idx] ?? 0}ms` }}
              >
                <span className="shield-face shield-face-active" aria-hidden="true">
                  <ShieldActiveSvg />
                </span>
                <span className="shield-face shield-face-spent" aria-hidden="true">
                  <ShieldSpentSvg />
                </span>
              </span>
            </span>
          </span>
        );
      })}
    </span>
  );

  if (!interactive) return shields;

  return (
    <button
      type="button"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={handleTap}
      aria-label={`Saves left: ${clamped} of ${max}`}
      data-testid="save-shield-btn"
      className="min-h-[44px] px-2 -mx-2 inline-flex items-center cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--slate)]"
    >
      {shields}
    </button>
  );
});
