import { memo, useMemo, useRef, type CSSProperties } from 'react';
import { useElementSize } from '../../hooks/useElementSize';

interface LampRoadProps {
  /** How many lamps are lit: one for every clean day */
  lit: number;
  total?: number;
  /** Must match the horizon of the sky behind it */
  horizon?: number;
  /** Pulse on the lamp that can be lit today */
  showNext?: boolean;
  /** Light the lamps one after another when the road first appears */
  staged?: boolean;
  className?: string;
}

const NEAR = 1;
const FAR = 5.2;

/** The road from your feet to the horizon, with one lamp for every day. */
export const LampRoad = memo(function LampRoad({
  lit,
  total = 90,
  horizon = 0.36,
  showNext = false,
  staged = true,
  className = '',
}: LampRoadProps) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const { width: w, height: h } = useElementSize(boxRef);

  const road = useMemo(() => {
    if (w === 0 || h === 0) return null;
    const top = h * (1 - horizon + 0.045);
    const bottom = h * 1.02;
    const reach = Math.min(w, 900);
    const sFar = NEAR / FAR;
    const point = (t: number) => {
      const s = NEAR / (NEAR + (FAR - NEAR) * Math.pow(t, 0.86));
      const drop = (s - sFar) / (1 - sFar);
      return {
        s,
        x: w * 0.5 + Math.sin(t * 5.1 + 2.7) * reach * 0.3 * Math.pow(s, 0.9) + reach * 0.1 * t,
        y: top + (bottom - top) * drop,
        half: Math.max(1.2, reach * 0.052 * s),
      };
    };
    const lamps = Array.from({ length: total }, (_, i) => {
      const c = point(0.035 + (i / (total - 1)) * 0.955);
      return { x: c.x + (i % 2 === 0 ? -1 : 1) * c.half * 1.25, y: c.y, r: Math.max(0.9, 4.4 * c.s) };
    });
    const edge = Array.from({ length: 61 }, (_, i) => point(i / 60));
    const side = (sign: number) => edge.map((c) => `${(c.x + sign * c.half).toFixed(1)} ${c.y.toFixed(1)}`);
    return { lamps, d: `M${side(-1).join('L')}L${side(1).reverse().join('L')}Z` };
  }, [w, h, total, horizon]);

  return (
    <div ref={boxRef} aria-hidden="true" className={`absolute inset-0 pointer-events-none ${className}`}>
      {road && (
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="block" data-staged={staged}>
          <defs>
            <radialGradient id="lamp-glow">
              <stop offset="0" stopColor="#ffdf9e" stopOpacity="0.85" />
              <stop offset="0.35" stopColor="#ffb65c" stopOpacity="0.28" />
              <stop offset="1" stopColor="#ff9a3c" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="lamp-road" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0" stopColor="#fff" stopOpacity="0.1" />
              <stop offset="0.4" stopColor="#fff" stopOpacity="0.16" />
              <stop offset="1" stopColor="#ffd9a8" stopOpacity="0.36" />
            </linearGradient>
          </defs>
          <path d={road.d} fill="url(#lamp-road)" />
          {road.lamps.map((lamp, i) => (
            <g
              key={i}
              className={`lamp ${i < lit ? 'is-lit' : ''} ${showNext && i === lit ? 'is-next' : ''}`}
              style={{ '--i': i, transformOrigin: `${lamp.x}px ${lamp.y}px` } as CSSProperties}
            >
              <circle className="lamp-halo" cx={lamp.x} cy={lamp.y} r={lamp.r * 6.5} fill="url(#lamp-glow)" />
              <circle className="lamp-core" cx={lamp.x} cy={lamp.y} r={lamp.r} />
            </g>
          ))}
        </svg>
      )}
    </div>
  );
});
