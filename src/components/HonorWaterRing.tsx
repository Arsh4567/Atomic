import { memo, useEffect, useId, useState } from 'react';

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
      startColor: '#10B981',
      endColor: '#38BDF8',
      backColor: 'rgba(16, 185, 129, 0.42)',
      trackGlow: '#10B981',
      pillClasses: 'border-[#10B981]/30 bg-[#10B981]/12 text-[#34D399]',
    };
  }
  if (s >= 80) {
    return {
      label: 'Normal pace',
      description: 'Your rating is moving at normal speed.',
      startColor: '#38BDF8',
      endColor: '#0EA5E9',
      backColor: 'rgba(56, 189, 248, 0.4)',
      trackGlow: '#38BDF8',
      pillClasses: 'border-[#38BDF8]/30 bg-[#38BDF8]/12 text-[#7DD3FC]',
    };
  }
  if (s >= 60) {
    return {
      label: 'Slowed pace',
      description: 'Your rating is climbing a bit slower until you rebuild.',
      startColor: '#F59E0B',
      endColor: '#D97706',
      backColor: 'rgba(245, 158, 11, 0.38)',
      trackGlow: '#F59E0B',
      pillClasses: 'border-[#F59E0B]/30 bg-[#F59E0B]/12 text-[#FBBF24]',
    };
  }
  return {
    label: 'Rebuilding',
    description: 'Your progress is slowed. Show up daily to recover.',
    startColor: '#F43F5E',
    endColor: '#E11D48',
    backColor: 'rgba(244, 63, 94, 0.38)',
    trackGlow: '#F43F5E',
    pillClasses: 'border-[#F43F5E]/30 bg-[#F43F5E]/12 text-[#FB7185]',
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

  // Inner circle vertical range: y goes from cy-innerR (7.5 = 100%) to cy+innerR (40.5 = 0%)
  const vesselTop = cy - innerR;
  const vesselHeight = innerR * 2;
  const translateY = vesselTop + vesselHeight * (1 - clamped / 100);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <clipPath id={`miniClip_${uid}`}>
          <circle cx={cx} cy={cy} r={innerR} />
        </clipPath>
        <linearGradient id={`miniGrad_${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={band.endColor} stopOpacity="0.95" />
          <stop offset="100%" stopColor={band.startColor} stopOpacity="0.88" />
        </linearGradient>
      </defs>

      {/* Outer precision track */}
      <circle
        cx={cx}
        cy={cy}
        r={outerR}
        stroke="rgba(255,255,255,0.09)"
        strokeWidth="2.4"
      />
      {/* Outer progress arc */}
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

      {/* Inner glass cavity */}
      <circle cx={cx} cy={cy} r={innerR} fill="#09090B" />

      {/* Liquid fill */}
      <g clipPath={`url(#miniClip_${uid})`}>
        <g
          style={{
            transform: `translate3d(0px, ${translateY.toFixed(2)}px, 0px)`,
            transition: 'transform 500ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {clamped > 0 && (
            <path
              d="M -2 0 Q 10 -2.6, 22 0 T 46 0 T 70 0 L 70 46 L -2 46 Z"
              fill={`url(#miniGrad_${uid})`}
            />
          )}
        </g>
      </g>

      {/* Subtle glass rim */}
      <circle
        cx={cx}
        cy={cy}
        r={innerR}
        stroke="rgba(255,255,255,0.14)"
        strokeWidth="1"
      />
    </svg>
  );
});

/**
 * Full centerpiece 60fps SVG animated water ring for the dedicated Honor Score page.
 * Vertical level maps accurately from 0 (empty bottom) to 100 (full top) via GPU translateY.
 * Dual wave layers animate continuously horizontally using pure CSS @keyframes (zero JS rAF).
 */
export const HonorWaterRing = memo(function HonorWaterRing({
  score,
}: {
  score: number;
}) {
  const uid = useId().replace(/:/g, '');
  const target = Math.max(0, Math.min(100, Math.round(score)));
  const band = getHonorBand(target);

  // Gentle rise-in on mount from slightly below target for tactile entry feel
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

  // Exact mapping from 0 (empty bottom of vessel) to 100 (full top of vessel)
  const vesselTop = cy - innerR;
  const vesselHeight = innerR * 2;
  // Slightly overshoot top by 4px at 100 so wave crests cover the entire vessel cleanly
  const effectiveFillPct =
    displayedScore >= 100 ? 104 : displayedScore <= 0 ? -3 : displayedScore;
  const waterY = vesselTop + vesselHeight * (1 - effectiveFillPct / 100);

  // Wide looping wave path (3 full 220px periods = 660px, shifted -220px for seamless infinite loop)
  const waveFrontD =
    'M 0 0 Q 27.5 -6, 55 0 T 110 0 T 165 0 T 220 0 T 275 0 T 330 0 T 385 0 T 440 0 T 495 0 T 550 0 T 605 0 T 660 0 L 660 240 L 0 240 Z';
  const waveBackD =
    'M 0 2 Q 27.5 8, 55 2 T 110 2 T 165 2 T 220 2 T 275 2 T 330 2 T 385 2 T 440 2 T 495 2 T 550 2 T 605 2 T 660 2 L 660 240 L 0 240 Z';

  return (
    <div
      className="relative flex items-center justify-center select-none"
      role="img"
      aria-label={`Honor Score ${target} out of 100, ${band.label}`}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        fill="none"
        className="w-[238px] h-[238px] sm:w-[258px] sm:h-[258px] block"
      >
        <defs>
          <clipPath id={`vesselClip_${uid}`}>
            <circle cx={cx} cy={cy} r={innerR} />
          </clipPath>

          <linearGradient id={`ringGrad_${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={band.startColor} />
            <stop offset="100%" stopColor={band.endColor} />
          </linearGradient>

          <linearGradient id={`liquidFront_${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={band.endColor} stopOpacity="0.92" />
            <stop offset="55%" stopColor={band.startColor} stopOpacity="0.88" />
            <stop offset="100%" stopColor={band.startColor} stopOpacity="0.96" />
          </linearGradient>

          <radialGradient id={`glassDepth_${uid}`} cx="50%" cy="22%" r="72%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.09)" />
            <stop offset="55%" stopColor="rgba(255,255,255,0.01)" />
            <stop offset="100%" stopColor="rgba(0,0,0,0.45)" />
          </radialGradient>

          <radialGradient id={`subtleBgGlow_${uid}`} cx="50%" cy="55%" r="52%">
            <stop offset="0%" stopColor={band.trackGlow} stopOpacity="0.16" />
            <stop offset="100%" stopColor={band.trackGlow} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Subtle ambient backing glow (pure SVG radial gradient, zero filter blur) */}
        <circle cx={cx} cy={cy} r={124} fill={`url(#subtleBgGlow_${uid})`} />

        {/* Outer precision track ring */}
        <circle
          cx={cx}
          cy={cy}
          r={outerR}
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="5"
        />

        {/* Outer Honor percentage arc */}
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

        {/* Inner dark glass vessel base */}
        <circle cx={cx} cy={cy} r={innerR} fill="#0B0B0E" />

        {/* Clipped animated liquid wave layers */}
        <g clipPath={`url(#vesselClip_${uid})`}>
          <g
            style={{
              transform: `translate3d(0px, ${waterY.toFixed(2)}px, 0px)`,
              transition: 'transform 650ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            {/* Back wave drifting left-to-right */}
            <g className="honor-wave-back">
              <path d={waveBackD} fill={band.backColor} transform="translate(0, -1)" />
            </g>

            {/* Front wave drifting right-to-left */}
            <g className="honor-wave-front">
              <path d={waveFrontD} fill={`url(#liquidFront_${uid})`} />
            </g>
          </g>

          {/* Glass curvature depth overlay */}
          <circle cx={cx} cy={cy} r={innerR} fill={`url(#glassDepth_${uid})`} />
        </g>

        {/* Precision inner glass edge sheen ring */}
        <circle
          cx={cx}
          cy={cy}
          r={innerR}
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="1.25"
        />
        {/* Crisp subtle top specular arc */}
        <path
          d={`M ${cx - 64} ${cy - 68} A ${innerR - 4} ${innerR - 4} 0 0 1 ${cx + 52} ${cy - 76}`}
          stroke="rgba(255,255,255,0.2)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>

      {/* Centered high-contrast Honor numeric readout */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span
          data-testid="honor-page-score"
          className="num text-[58px] sm:text-[64px] font-semibold tracking-[-0.04em] text-[#FAFAFA] leading-none"
          style={{ textShadow: '0 2px 14px rgba(0, 0, 0, 0.55)' }}
        >
          {target}
        </span>
        <span
          className="num text-[13px] font-medium text-white/75 mt-1.5"
          style={{ textShadow: '0 1px 8px rgba(0, 0, 0, 0.6)' }}
        >
          / 100
        </span>
      </div>
    </div>
  );
});
