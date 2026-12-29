import { useEffect, useRef, useState } from 'react';
import { waveLevel } from '../quit/UrgeWave';

const W = 520;
const H = 260;
const y = (t: number) => H - 34 - waveLevel(t) * 180;
const line = Array.from({ length: 81 }, (_, i) => `${((i / 80) * W).toFixed(1)} ${y(i / 80).toFixed(1)}`).join('L');

/** The same curve the wave exercise uses, drawn as it scrolls into view. */
export function WaveCurve() {
  const ref = useRef<HTMLElement | null>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setOn(true), { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <figure ref={ref} className={`wave-curve ${on ? 'is-on' : ''}`}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="A curve that rises quickly, peaks after about one minute and then falls slowly">
        <defs>
          <linearGradient id="curve-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffb98a" stopOpacity="0.5" />
            <stop offset="1" stopColor="#7a6bd0" stopOpacity="0.06" />
          </linearGradient>
        </defs>
        <path className="curve-area" d={`M${line}L${W} ${H - 34}L0 ${H - 34}Z`} fill="url(#curve-fill)" />
        <path className="curve-line" d={`M${line}`} pathLength={1} />
        <g className="curve-text">
          <text x={W * 0.33} y={y(0.33) - 16} textAnchor="middle">
            the top
          </text>
          <text x={4} y={H - 10}>
            it starts
          </text>
          <text x={W - 4} y={H - 10} textAnchor="end">
            3 minutes
          </text>
        </g>
      </svg>
      <figcaption className="text-[13.5px] text-white/85">The shape of the exercise. Real urges differ in length, but they pass too.</figcaption>
    </figure>
  );
}
