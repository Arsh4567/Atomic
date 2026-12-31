import { memo, useMemo, useRef, type CSSProperties } from 'react';
import type { QuitStageId } from '../../data/quitRoadmap';
import { useElementSize } from '../../hooks/useElementSize';

export interface LampCheckpoint {
  id: string;
  day: number;
  title: string;
  stage: QuitStageId;
  status: 'done' | 'open' | 'locked';
  minutes: number;
  hasNote?: boolean;
  isCurrent?: boolean;
}

export interface LampRoadProps {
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
  /** Ambient (non-interactive backdrop) vs interactive living roadmap */
  mode?: 'ambient' | 'interactive';
  /** The 24 roadmap milestone checkpoints plotted along the perspective road */
  checkpoints?: LampCheckpoint[];
  /** Active clean day (0..90) */
  activeDay?: number;
  /** Scrubbed or hovered preview day (0..90); pulls lamp illumination live */
  previewDay?: number | null;
  /** Currently selected/focused checkpoint id */
  selectedCheckpointId?: string | null;
  /** Clean-count road positions where a slip occurred (rendered as subtle side-cairns off the road edge) */
  slipDays?: number[];
  /** Recently ignited clean day (1..90) to trigger a golden ignition burst */
  justLitDay?: number | null;
  /** Called when mouse-hovering or keyboard-focusing a milestone lantern */
  onHoverCheckpoint?: (checkpoint: LampCheckpoint | null) => void;
  /** Called when tapping or clicking a milestone lantern */
  onSelectCheckpoint?: (checkpoint: LampCheckpoint) => void;
}

const NEAR = 1;
const FAR = 5.2;

function statusWord(status: LampCheckpoint['status'], isCurrent?: boolean): string {
  if (status === 'done') return 'completed';
  if (isCurrent) return 'current step';
  if (status === 'open') return 'ready';
  return 'locked';
}

/** The road from your feet to the horizon, with 90 day lamps and optional interactive milestone lanterns. */
export const LampRoad = memo(function LampRoad({
  lit,
  total = 90,
  horizon = 0.36,
  showNext = false,
  staged = true,
  className = '',
  mode = 'ambient',
  checkpoints,
  activeDay,
  previewDay = null,
  selectedCheckpointId = null,
  slipDays,
  justLitDay = null,
  onHoverCheckpoint,
  onSelectCheckpoint,
}: LampRoadProps) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const { width: w, height: h } = useElementSize(boxRef);

  const isInteractive = mode === 'interactive';
  const realCleanCount = activeDay ?? lit;
  const effectiveLit = previewDay !== null ? previewDay : lit;
  const isScrubbingOrIgniting = previewDay !== null || justLitDay !== null;

  const road = useMemo(() => {
    if (w === 0 || h === 0) return null;
    const top = h * (1 - horizon + 0.045);
    const bottom = h * 1.02;
    const reach = Math.min(w, 900);
    const sFar = NEAR / FAR;
    const denom = Math.max(1, total - 1);

    const point = (t: number) => {
      const clampedT = Math.min(1, Math.max(0, t));
      const s = NEAR / (NEAR + (FAR - NEAR) * Math.pow(clampedT, 0.86));
      const drop = (s - sFar) / (1 - sFar);
      return {
        s,
        drop,
        x: w * 0.5 + Math.sin(clampedT * 5.1 + 2.7) * reach * 0.3 * Math.pow(s, 0.9) + reach * 0.1 * clampedT,
        y: top + (bottom - top) * drop,
        half: Math.max(1.2, reach * 0.052 * s),
      };
    };

    /** Exact day -> perspective t mapping shared by the 90 edge lamps, centerline spline, and 24 lanterns */
    const dayToT = (day: number): number => {
      if (day <= 0) return 0.012;
      const clamped = Math.min(total, Math.max(1, day));
      return 0.035 + ((clamped - 1) / denom) * 0.955;
    };

    const lamps = Array.from({ length: total }, (_, i) => {
      const c = point(0.035 + (i / denom) * 0.955);
      return {
        x: c.x + (i % 2 === 0 ? -1 : 1) * c.half * 1.25,
        y: c.y,
        r: Math.max(0.9, 4.4 * c.s),
        cx: c.x,
        s: c.s,
      };
    });

    // Subtle weathered stepping-stone cairns tucked off the road edge (NEVER replacing clean lamps)
    const cairns = (slipDays ?? []).map((slipIdx, idx) => {
      const clampedIdx = Math.min(total - 1, Math.max(0, slipIdx));
      const t = Math.min(0.992, 0.035 + ((clampedIdx + 0.5) / denom) * 0.955);
      const c = point(t);
      const sideSign = clampedIdx % 2 === 0 ? 1 : -1;
      const offset = c.half * 1.85 + Math.max(6, 10 * c.s);
      return {
        key: `${slipIdx}-${idx}`,
        x: Math.min(w - 14, Math.max(14, c.x + sideSign * offset)),
        y: c.y,
        s: c.s,
      };
    });

    const edge = Array.from({ length: 61 }, (_, i) => point(i / 60));
    const side = (sign: number) => edge.map((c) => `${(c.x + sign * c.half).toFixed(1)} ${c.y.toFixed(1)}`);

    // True perspective placement for the 24 milestone lanterns using the exact dayToT curve,
    // nudging only when checkpoints share the same day (Prep Day 0) or crowd within < 30px near the horizon.
    const cpList = checkpoints ?? [];
    const prepCount = cpList.filter((cp) => cp.day === 0).length;
    let prepSeen = 0;
    const lastYBySide: Record<'-1' | '1', number> = { '-1': Infinity, '1': Infinity };

    const positionedCheckpoints = cpList.map((cp, i) => {
      let t = dayToT(cp.day);
      if (cp.day === 0 && prepCount > 1) {
        // Fan Prep Day 0 steps neatly across the foreground entry (0.004 -> 0.026)
        t = 0.004 + (prepSeen / (prepCount - 1)) * 0.022;
        prepSeen += 1;
      }
      const c = point(t);
      const sideSign: -1 | 1 = i % 2 === 0 ? -1 : 1;
      const sideKey = sideSign === -1 ? '-1' : '1';
      const lateral = sideSign * (c.half * 1.55 + (w < 640 ? 13 : 18) * (0.45 + 0.55 * c.s));
      const x = Math.min(w - 26, Math.max(26, c.x + lateral));

      // Keep vertical separation >= 28px per side near the horizon without pulling far from roadY
      let y = Math.min(h - 28, Math.max(top - 8, c.y));
      const prevSideY = lastYBySide[sideKey];
      if (prevSideY - y < 30 && prevSideY !== Infinity) {
        y = Math.max(top - 10, prevSideY - 30);
      }
      lastYBySide[sideKey] = y;

      return {
        checkpoint: cp,
        index: i,
        x,
        y,
        roadX: c.x,
        roadY: c.y,
        s: c.s,
        r: Math.max(3.2, 6.2 * (0.55 + 0.45 * c.s)),
      };
    });

    return {
      point,
      dayToT,
      lamps,
      cairns,
      d: `M${side(-1).join('L')}L${side(1).reverse().join('L')}Z`,
      positionedCheckpoints,
      top,
    };
  }, [w, h, total, horizon, checkpoints, slipDays]);

  // Build exact perspective centerline spline up to effectiveLit so Day 30 lands right at D30
  const litSplinePath = useMemo(() => {
    if (!road || !isInteractive || effectiveLit <= 0) return '';
    const endT = road.dayToT(effectiveLit);
    const steps = Math.max(12, Math.round(endT * 64));
    const pts: string[] = [];
    for (let i = 0; i <= steps; i += 1) {
      const c = road.point((i / steps) * endT);
      pts.push(`${c.x.toFixed(1)} ${c.y.toFixed(1)}`);
    }
    return `M${pts.join('L')}`;
  }, [road, isInteractive, effectiveLit]);

  const beaconIndex = Math.min(total - 1, Math.max(0, realCleanCount));
  const isSplineIgniting = justLitDay !== null;

  return (
    <div
      ref={boxRef}
      aria-hidden={!isInteractive}
      data-testid={isInteractive ? 'lamp-road' : undefined}
      data-tour-page={isInteractive ? 'roadmap-lamps' : undefined}
      className={`absolute inset-0 pointer-events-none ${className}`}
    >
      {road && (
        <>
          <svg
            width={w}
            height={h}
            viewBox={`0 0 ${w} ${h}`}
            className="block"
            data-staged={staged && !isScrubbingOrIgniting}
          >
            <defs>
              <radialGradient id="lamp-glow">
                <stop offset="0" stopColor="#ffdf9e" stopOpacity="0.85" />
                <stop offset="0.35" stopColor="#ffb65c" stopOpacity="0.28" />
                <stop offset="1" stopColor="#ff9a3c" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="lamp-glow-preview">
                <stop offset="0" stopColor="#ffe7b5" stopOpacity="0.52" />
                <stop offset="0.45" stopColor="#ffc570" stopOpacity="0.18" />
                <stop offset="1" stopColor="#ff9a3c" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="lantern-glow-done">
                <stop offset="0" stopColor="#fff0c2" stopOpacity="0.95" />
                <stop offset="0.4" stopColor="#ffbe63" stopOpacity="0.42" />
                <stop offset="1" stopColor="#ff9a3c" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="lantern-glow-preview">
                <stop offset="0" stopColor="#ffe8b8" stopOpacity="0.55" />
                <stop offset="0.45" stopColor="#ffca7a" stopOpacity="0.2" />
                <stop offset="1" stopColor="#ff9a3c" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="lantern-glow-cool">
                <stop offset="0" stopColor="#d8e6ff" stopOpacity="0.55" />
                <stop offset="0.5" stopColor="#7ba4ff" stopOpacity="0.18" />
                <stop offset="1" stopColor="#7ba4ff" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="lamp-road" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0" stopColor="#fff" stopOpacity="0.1" />
                <stop offset="0.4" stopColor="#fff" stopOpacity="0.16" />
                <stop offset="1" stopColor="#ffd9a8" stopOpacity="0.36" />
              </linearGradient>
              <linearGradient id="beacon-beam" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0" stopColor="#ffe4a6" stopOpacity="0.58" />
                <stop offset="0.45" stopColor="#ffbf66" stopOpacity="0.2" />
                <stop offset="1" stopColor="#ffbf66" stopOpacity="0" />
              </linearGradient>
            </defs>

            <path d={road.d} fill="url(#lamp-road)" />

            {/* Illuminated golden centerline spline matched 1:1 to effectiveLit day */}
            {isInteractive && litSplinePath && (
              <path
                d={litSplinePath}
                fill="none"
                stroke="#ffe3a8"
                strokeOpacity={previewDay !== null && previewDay > realCleanCount ? 0.36 : 0.62}
                strokeWidth={isSplineIgniting ? 3.2 : 2.2}
                strokeLinecap="round"
                strokeDasharray={previewDay !== null && previewDay > realCleanCount ? '5 5' : undefined}
                className={`lamp-road-spline ${isSplineIgniting ? 'is-igniting' : ''}`}
              />
            )}

            {/* Subtle weathered side-cairns off the road edge for slip days (clean lamps remain 100% intact) */}
            {isInteractive &&
              road.cairns.map((cairn) => {
                const rx = Math.max(2.2, 5.2 * cairn.s);
                const ry = Math.max(1.2, 2.5 * cairn.s);
                return (
                  <g key={cairn.key} className="road-cairn" aria-hidden="true">
                    <ellipse cx={cairn.x} cy={cairn.y + ry * 0.45} rx={rx} ry={ry} className="cairn-stone-base" />
                    <ellipse cx={cairn.x - rx * 0.12} cy={cairn.y - ry * 0.45} rx={rx * 0.66} ry={ry * 0.72} className="cairn-stone-top" />
                  </g>
                );
              })}

            {/* 90 day lamps along the road edges (EVERY clean day lamp stays lit forever) */}
            {road.lamps.map((lamp, i) => {
              const isRealLit = i < realCleanCount;
              const isPreviewOnly = previewDay !== null && i >= realCleanCount && i < effectiveLit;
              const isLit = isRealLit || isPreviewOnly;
              const isNext = showNext && previewDay === null && i === realCleanCount;
              const isIgniting = justLitDay !== null && i === justLitDay - 1;
              return (
                <g
                  key={i}
                  className={`lamp ${isRealLit ? 'is-lit' : ''} ${isPreviewOnly ? 'is-preview-lamp' : ''} ${isNext ? 'is-next' : ''} ${isIgniting ? 'is-igniting' : ''}`}
                  style={{ '--i': i, transformOrigin: `${lamp.x}px ${lamp.y}px` } as CSSProperties}
                >
                  <circle
                    className="lamp-halo"
                    cx={lamp.x}
                    cy={lamp.y}
                    r={lamp.r * (isPreviewOnly ? 5.2 : 6.5)}
                    fill={isPreviewOnly ? 'url(#lamp-glow-preview)' : 'url(#lamp-glow)'}
                  />
                  {isIgniting && (
                    <circle className="lamp-ignite-ring" cx={lamp.x} cy={lamp.y} r={lamp.r * 8.5} />
                  )}
                  <circle className="lamp-core" cx={lamp.x} cy={lamp.y} r={lamp.r} />
                  {!isLit && isNext && (
                    <circle className="lamp-next-dot" cx={lamp.x} cy={lamp.y} r={Math.max(1.2, lamp.r * 0.5)} />
                  )}
                </g>
              );
            })}

            {/* Subtle vertical beacon beam at today's active lamp */}
            {isInteractive && showNext && previewDay === null && road.lamps[beaconIndex] && (
              <g className="lamp-beacon" aria-hidden="true">
                <rect
                  x={road.lamps[beaconIndex].x - 2}
                  y={Math.max(0, road.lamps[beaconIndex].y - 110)}
                  width={4}
                  height={Math.min(110, road.lamps[beaconIndex].y)}
                  rx={2}
                  fill="url(#beacon-beam)"
                />
              </g>
            )}

            {/* Connecting tethers & ambient halos for the 24 milestone lanterns */}
            {isInteractive &&
              road.positionedCheckpoints.map(({ checkpoint: cp, x, y, roadX, roadY, r }) => {
                const isDone = cp.status === 'done';
                const isPreviewOnly = previewDay !== null && cp.day <= previewDay && !isDone;
                const isCurrent = Boolean(cp.isCurrent) && previewDay === null;
                const isSelected = selectedCheckpointId === cp.id;
                const isOpen = cp.status === 'open';
                const warm = isDone || isCurrent || isSelected;
                return (
                  <g key={`halo-${cp.id}`} className="pointer-events-none">
                    <line
                      x1={roadX}
                      y1={roadY}
                      x2={x}
                      y2={y}
                      stroke={
                        warm
                          ? 'rgba(255, 224, 160, 0.42)'
                          : isPreviewOnly
                            ? 'rgba(255, 214, 138, 0.28)'
                            : 'rgba(255, 255, 255, 0.14)'
                      }
                      strokeWidth={1}
                      strokeDasharray={isDone || isCurrent ? undefined : '2 3'}
                    />
                    <circle
                      cx={x}
                      cy={y}
                      r={r * (isSelected || isCurrent ? 5.2 : isDone ? 4.2 : isPreviewOnly ? 3.5 : 2.5)}
                      fill={
                        isDone || isCurrent || isOpen
                          ? 'url(#lantern-glow-done)'
                          : isPreviewOnly
                            ? 'url(#lantern-glow-preview)'
                            : 'url(#lantern-glow-cool)'
                      }
                      opacity={isSelected ? 0.98 : isCurrent ? 0.92 : isDone ? 0.76 : isPreviewOnly ? 0.56 : 0.3}
                    />
                    {isCurrent && (
                      <rect
                        x={x - 1.5}
                        y={Math.max(0, y - 82)}
                        width={3}
                        height={Math.min(82, y)}
                        rx={1.5}
                        fill="url(#beacon-beam)"
                        className="lantern-beam"
                      />
                    )}
                  </g>
                );
              })}
          </svg>

          {/* Accessible 44x44+ interactive milestone lantern buttons */}
          {isInteractive && road.positionedCheckpoints.length > 0 && (
            <div className="absolute inset-0 pointer-events-none" role="group" aria-label="Roadmap milestone lanterns">
              {road.positionedCheckpoints.map(({ checkpoint: cp, x, y, s }) => {
                const isDone = cp.status === 'done';
                const isPreviewOnly = previewDay !== null && cp.day <= previewDay && !isDone;
                const isCurrent = Boolean(cp.isCurrent) && previewDay === null;
                const isSelected = selectedCheckpointId === cp.id;
                const stateClass = isCurrent
                  ? 'is-current'
                  : isDone
                    ? 'is-done'
                    : isPreviewOnly
                      ? 'is-preview'
                      : cp.status === 'open'
                        ? 'is-open'
                        : 'is-locked';
                const visualSize = Math.round(11 + 8 * s);
                return (
                  <button
                    key={cp.id}
                    type="button"
                    data-testid={`lantern-${cp.id}`}
                    aria-label={`Day ${cp.day}: ${cp.title} - ${statusWord(cp.status, cp.isCurrent)}`}
                    aria-pressed={isSelected}
                    onPointerEnter={(e) => {
                      if (e.pointerType === 'mouse') onHoverCheckpoint?.(cp);
                    }}
                    onPointerLeave={(e) => {
                      if (e.pointerType === 'mouse') onHoverCheckpoint?.(null);
                    }}
                    onFocus={() => {
                      onHoverCheckpoint?.(cp);
                    }}
                    onBlur={() => {
                      onHoverCheckpoint?.(null);
                    }}
                    onClick={() => {
                      onSelectCheckpoint?.(cp);
                    }}
                    style={{
                      transform: `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`,
                      '--lantern-size': `${visualSize}px`,
                    } as CSSProperties}
                    className={`lantern-btn pointer-events-auto ${stateClass} ${isSelected ? 'is-selected' : ''}`}
                  >
                    <span className="lantern-body" aria-hidden="true">
                      <span className="lantern-cap" />
                      <span className="lantern-orb">
                        <span className="lantern-flame" />
                      </span>
                      <span className="lantern-reflect" />
                    </span>
                    <span className="lantern-tag" aria-hidden="true">
                      {cp.day === 0 ? 'Prep' : `D${cp.day}`}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
});
