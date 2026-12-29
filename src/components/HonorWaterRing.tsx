import { memo, useEffect, useId, useState } from 'react';
import { useTiltPress } from '../hooks/useTiltPress';

export interface HonorBandMeta {
  label: string;
  description: string;
  startColor: string;
  endColor: string;
  backColor: string;
  trackGlow: string;
  pillClasses: string;
}

export function getHonorBand(score: number): HonorBandMeta {
  const s = Math.max(0, Math.min(100, Math.round(score)));
  if (s >= 90) {
    return {
      label: 'Boost active',
      description: 'Your rating gains are getting a small boost.',
      startColor: 'var(--sage)',
      endColor: 'var(--slate)',
      backColor: 'var(--sage-border)',
      trackGlow: 'var(--sage)',
      pillClasses: 'border-[var(--sage-border)] bg-[var(--sage-soft)] text-[var(--sage-strong)]',
    };
  }
  if (s >= 80) {
    return {
      label: 'Normal pace',
      description: 'Your rating is moving at normal speed.',
      startColor: 'var(--slate)',
      endColor: 'var(--sage)',
      backColor: 'var(--slate-border)',
      trackGlow: 'var(--slate)',
      pillClasses: 'border-[var(--slate-border)] bg-[var(--slate-soft)] text-[var(--slate)]',
    };
  }
  if (s >= 60) {
    return {
      label: 'Slowed pace',
      description: 'Your rating is climbing a bit slower until you rebuild.',
      startColor: 'var(--amber)',
      endColor: 'var(--terracotta)',
      backColor: 'var(--amber-border)',
      trackGlow: 'var(--amber)',
      pillClasses: 'border-[var(--amber-border)] bg-[var(--amber-soft)] text-[var(--amber)]',
    };
  }
  return {
    label: 'Rebuilding',
    description: 'Your progress is slowed. Show up daily to recover.',
    startColor: 'var(--terracotta)',
    endColor: 'var(--terracotta-strong)',
    backColor: 'var(--terracotta-border)',
    trackGlow: 'var(--terracotta)',
    pillClasses: 'border-[var(--terracotta-border)] bg-[var(--terracotta-soft)] text-[var(--terracotta)]',
  };
}

/**
 * Compact 48x48 water-ring icon for the Profile Honor preview card and Settings slider.
 */
export const MiniHonorRing = memo(function MiniHonorRing({
  score,
  size = 48,
}: {
  score: number;
  size?: number;
}) {
  const uid = useId().replace(/:/g, '');
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const band = getHonorBand(clamped);

  const cx = 24;
  const cy = 24;
  const outerR = 21;
  const innerR = 16.5;
  const circumference = 2 * Math.PI * outerR;
  const dashOffset = circumference * (1 - clamped / 100);

  const vesselTop = cy - innerR;
  const vesselHeight = innerR * 2;
  const effectiveFillPct = clamped >= 100 ? 78 : clamped <= 0 ? -6 : clamped * 0.88;
  const translateY = vesselTop + vesselHeight * (1 - effectiveFillPct / 100);

  const waveFrontD =
    'M 0 0 Q 27.5 -18, 55 0 T 110 0 T 165 0 T 220 0 T 275 0 T 330 0 T 385 0 T 440 0 T 495 0 T 550 0 T 605 0 T 660 0 L 660 320 L 0 320 Z';
  const waveBackD =
    'M 0 4 Q 27.5 22, 55 4 T 110 4 T 165 4 T 220 4 T 275 4 T 330 4 T 385 4 T 440 4 T 495 4 T 550 4 T 605 4 T 660 4 L 660 320 L 0 320 Z';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
      data-testid="mini-honor-wave-ring"
    >
      <defs>
        <clipPath id={`miniClip_${uid}`}>
          <circle cx={cx} cy={cy} r={innerR} />
        </clipPath>
        <linearGradient id={`miniGrad_${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={band.endColor} stopOpacity="0.92" />
          <stop offset="100%" stopColor={band.startColor} stopOpacity="0.88" />
        </linearGradient>
      </defs>

      <circle
        cx={cx}
        cy={cy}
        r={outerR}
        stroke="var(--ring-track)"
        strokeWidth="2.4"
      />
      <circle
        cx={cx}
        cy={cy}
        r={outerR}
        stroke={`url(#miniGrad_${uid})`}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={dashOffset}
        transform={`rotate(-90 ${cx} ${cy})`}
        style={{
          transition: 'stroke-dashoffset 500ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />

      <circle cx={cx} cy={cy} r={innerR} fill="var(--elevated)" />

      <g clipPath={`url(#miniClip_${uid})`}>
        <g
          style={{
            transform: `translate3d(0px, ${translateY.toFixed(2)}px, 0px)`,
            transition: 'transform 500ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <g transform="scale(0.18)">
            <g className="honor-wave-back">
              <path d={waveBackD} fill={band.backColor} />
            </g>
            <g className="honor-wave-front">
              <path d={waveFrontD} fill={`url(#miniGrad_${uid})`} />
            </g>
          </g>
        </g>
      </g>

      <circle
        cx={cx}
        cy={cy}
        r={innerR}
        stroke="var(--border-strong)"
        strokeWidth="1"
      />
    </svg>
  );
});

/**
 * Full centerpiece SVG animated water ring for the dedicated Honor Score page.
 * Theme-aware across Daylight Calm, Phase-3 Dusk, and Monk Mode Grayscale.
 */
export const HonorWaterRing = memo(function HonorWaterRing({
  score,
}: {
  score: number;
}) {
  const uid = useId().replace(/:/g, '');
  const target = Math.max(0, Math.min(100, Math.round(score)));
  const band = getHonorBand(target);

  const [displayedScore, setDisplayedScore] = useState<number>(() =>
    target > 16 ? target - 16 : 0
  );

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      setDisplayedScore(target);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [target]);

  const size = 252;
  const cx = size / 2;
  const cy = size / 2;
  const outerR = 116;
  const innerR = 98;
  const circumference = 2 * Math.PI * outerR;
  const dashOffset = circumference * (1 - displayedScore / 100);

  const vesselTop = cy - innerR;
  const vesselHeight = innerR * 2;
  const effectiveFillPct =
    displayedScore >= 100 ? 104 : displayedScore <= 0 ? -3 : displayedScore;
  const waterY = vesselTop + vesselHeight * (1 - effectiveFillPct / 100);

  const waveFrontD =
    'M 0 0 Q 27.5 -6, 55 0 T 110 0 T 165 0 T 220 0 T 275 0 T 330 0 T 385 0 T 440 0 T 495 0 T 550 0 T 605 0 T 660 0 L 660 240 L 0 240 Z';
  const waveBackD =
    'M 0 2 Q 27.5 8, 55 2 T 110 2 T 165 2 T 220 2 T 275 2 T 330 2 T 385 2 T 440 2 T 495 2 T 550 2 T 605 2 T 660 2 L 660 240 L 0 240 Z';

  const tilt = useTiltPress<HTMLDivElement>(4, 4);
  const vesselPx = (innerR * 2) / size;

  // Keep numeral crisp across every score (especially 40-75 where digits cross the waterline)
  const clipTopPct = Math.max(0, Math.min(100, (waterY / size) * 100));

  return (
    <div
      {...tilt.tiltProps}
      data-testid="honor-ring-3d"
      className="honor-ring-3d w-[238px] h-[238px] sm:w-[258px] sm:h-[258px] select-none"
      role="img"
      aria-label={`Honor Score ${target} out of 100, ${band.label}`}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full block"
        style={{ transform: 'translateZ(0px)' }}
      >
        <defs>
          <linearGradient id={`ringGrad_${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={band.startColor} />
            <stop offset="100%" stopColor={band.endColor} />
          </linearGradient>

          <radialGradient id={`subtleBgGlow_${uid}`} cx="50%" cy="55%" r="52%">
            <stop offset="0%" stopColor={band.trackGlow} stopOpacity="0.16" />
            <stop offset="100%" stopColor={band.trackGlow} stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx={cx} cy={cy} r={124} fill={`url(#subtleBgGlow_${uid})`} />

        <circle
          cx={cx}
          cy={cy}
          r={outerR}
          stroke="var(--ring-track)"
          strokeWidth="5"
        />

        <circle
          cx={cx}
          cy={cy}
          r={outerR}
          stroke={`url(#ringGrad_${uid})`}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${cx} ${cy})`}
          style={{
            transition: 'stroke-dashoffset 650ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        />
      </svg>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 rounded-full overflow-hidden bg-[var(--elevated)]"
        style={{
          width: `${(vesselPx * 100).toFixed(2)}%`,
          height: `${(vesselPx * 100).toFixed(2)}%`,
          transform: 'translate(-50%, -50%) translateZ(10px)',
        }}
      >
        <svg
          viewBox={`${cx - innerR} ${cy - innerR} ${innerR * 2} ${innerR * 2}`}
          fill="none"
          className="w-full h-full block"
        >
          <defs>
            <linearGradient id={`liquidFront_${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={band.endColor} stopOpacity="0.92" />
              <stop offset="55%" stopColor={band.startColor} stopOpacity="0.88" />
              <stop offset="100%" stopColor={band.startColor} stopOpacity="0.96" />
            </linearGradient>
          </defs>

          <g
            style={{
              transform: `translate3d(0px, ${waterY.toFixed(2)}px, 0px)`,
              transition: 'transform 650ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <g className="honor-wave-back">
              <path d={waveBackD} fill={band.backColor} transform="translate(0, -1)" />
            </g>
            <g className="honor-wave-front">
              <path d={waveFrontD} fill={`url(#liquidFront_${uid})`} />
            </g>
          </g>

          <circle
            cx={cx}
            cy={cy}
            r={innerR - 0.8}
            stroke="var(--border-strong)"
            strokeWidth="1.25"
          />
        </svg>
      </div>

      {/* Above-water numeral layer */}
      <div
        className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"
        style={{
          transform: 'translateZ(20px)',
          clipPath: `inset(0 0 ${(100 - clipTopPct).toFixed(2)}% 0)`,
          transition: 'clip-path 650ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <span
          data-testid="honor-page-score"
          className="num text-[58px] sm:text-[64px] font-semibold tracking-[-0.04em] leading-none text-[var(--ink)]"
        >
          {target}
        </span>
        <span className="num text-[13px] font-medium mt-1.5 text-[var(--ink-secondary)]">
          / 100
        </span>
      </div>

      {/* Submerged numeral layer */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"
        style={{
          transform: 'translateZ(20px)',
          clipPath: `inset(${clipTopPct.toFixed(2)}% 0 0 0)`,
          transition: 'clip-path 650ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <span className="num text-[58px] sm:text-[64px] font-semibold tracking-[-0.04em] leading-none text-[var(--ink-on-accent)]">
          {target}
        </span>
        <span className="num text-[13px] font-medium mt-1.5 text-[var(--ink-on-accent)] opacity-85">
          / 100
        </span>
      </div>
    </div>
  );
});
