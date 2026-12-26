import { useEffect, useState } from 'react';
import {
  Compass,
  Flame,
  Repeat2,
  ShieldCheck,
  Sparkles,
  Target,
  X,
} from 'lucide-react';

interface BurstCardSpec {
  id: string;
  side: 'left' | 'right';
  slot: 0 | 1 | 2;
  tag: string;
  title: string;
  sub: string;
  accent: string;
  glow: string;
  soft: string;
  rot: number;
  icon: typeof Flame;
}

const BURST_CARDS: BurstCardSpec[] = [
  {
    id: 'comeback',
    side: 'left',
    slot: 0,
    tag: '2027 Comeback',
    title: 'Biggest comeback in 2027.',
    sub: 'One year of daily proof.',
    accent: '#22D3EE',
    glow: 'rgba(34, 211, 238, 0.42)',
    soft: 'rgba(34, 211, 238, 0.14)',
    rot: -6,
    icon: Flame,
  },
  {
    id: 'roadmap',
    side: 'left',
    slot: 1,
    tag: 'Roadmap',
    title: 'Roadmap to success.',
    sub: 'Systems beat willpower.',
    accent: '#F59E0B',
    glow: 'rgba(245, 158, 11, 0.42)',
    soft: 'rgba(245, 158, 11, 0.14)',
    rot: -2.5,
    icon: Compass,
  },
  {
    id: 'consistency',
    side: 'left',
    slot: 2,
    tag: 'Consistency',
    title: 'Never miss twice.',
    sub: 'Show up even at 10%.',
    accent: '#10B981',
    glow: 'rgba(16, 185, 129, 0.44)',
    soft: 'rgba(16, 185, 129, 0.14)',
    rot: 4.5,
    icon: Repeat2,
  },
  {
    id: 'trap',
    side: 'right',
    slot: 0,
    tag: 'The 10-Day Trap',
    title: 'Why people quit at Day 10.',
    sub: 'Motivation fades. Friction stays.',
    accent: '#A855F7',
    glow: 'rgba(168, 85, 247, 0.44)',
    soft: 'rgba(168, 85, 247, 0.14)',
    rot: 6,
    icon: ShieldCheck,
  },
  {
    id: 'discipline',
    side: 'right',
    slot: 1,
    tag: 'Discipline',
    title: 'Art of discipline.',
    sub: 'Future you over impulse now.',
    accent: '#F43F5E',
    glow: 'rgba(244, 63, 94, 0.44)',
    soft: 'rgba(244, 63, 94, 0.14)',
    rot: 2.5,
    icon: Target,
  },
  {
    id: 'identity',
    side: 'right',
    slot: 2,
    tag: 'Identity',
    title: 'You get what you repeat.',
    sub: 'Every rep is a vote.',
    accent: '#6366F1',
    glow: 'rgba(99, 102, 241, 0.46)',
    soft: 'rgba(99, 102, 241, 0.15)',
    rot: -4.5,
    icon: Sparkles,
  },
];

export interface BurstEvent {
  seq: number;
  x: number;
  y: number;
}

interface ClickCardBurstProps {
  burst: BurstEvent | null;
  onDismiss: () => void;
}

/**
 * Colorful glowing neon glass cards that erupt from the exact click position (x, y)
 * and spring outward separately to the left & right flanks against the stark Black & White screen.
 */
export function ClickCardBurst({ burst, onDismiss }: ClickCardBurstProps) {
  const [spread, setSpread] = useState(false);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!burst) {
      setSpread(false);
      return;
    }
    setSpread(false);
    const id1 = window.requestAnimationFrame(() => {
      const id2 = window.requestAnimationFrame(() => setSpread(true));
      return () => window.cancelAnimationFrame(id2);
    });
    return () => window.cancelAnimationFrame(id1);
  }, [burst?.seq]);

  useEffect(() => {
    if (!burst) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [burst, onDismiss]);

  if (!burst) return null;

  const isDesktop = viewport.w >= 960;
  const cardW = isDesktop ? Math.min(226, Math.max(196, viewport.w * 0.172)) : Math.min(168, Math.max(138, viewport.w * 0.42));
  const cardH = isDesktop ? 98 : 82;
  const edgeX = isDesktop ? Math.max(24, Math.min(48, viewport.w * 0.028)) : 12;

  // Frame the stark B&W headline + 3D Chrome Core cleanly with zero text/orb overlap
  const getTarget = (card: BurstCardSpec) => {
    if (!isDesktop) {
      const yStart = 84;
      const ySpan = Math.min(500, Math.max(320, viewport.h - 220));
      const y = yStart + (card.slot * ySpan) / 2;
      const x = card.side === 'left' ? edgeX : viewport.w - cardW - edgeX;
      return { x, y: Math.max(74, Math.min(viewport.h - cardH - 56, y)) };
    }

    const topRowY = Math.max(82, Math.min(104, viewport.h * 0.105));
    const botRowY = Math.min(viewport.h - cardH - 68, Math.max(540, viewport.h * 0.72));
    const innerOffset = cardW + 22;

    if (card.side === 'left') {
      if (card.slot === 0) return { x: edgeX, y: topRowY };
      if (card.slot === 1) return { x: edgeX + innerOffset, y: topRowY - 6 };
      return { x: edgeX, y: botRowY };
    } else {
      if (card.slot === 0) return { x: viewport.w - cardW - edgeX, y: topRowY };
      if (card.slot === 1) return { x: viewport.w - cardW - edgeX - innerOffset, y: botRowY + 6 };
      return { x: viewport.w - cardW - edgeX, y: botRowY };
    }
  };

  return (
    <div
      key={burst.seq}
      data-testid="click-card-burst"
      className="fixed inset-0 z-20 pointer-events-none overflow-hidden"
      aria-live="polite"
    >
      {/* Subtle colored radial origin flash */}
      <span
        aria-hidden="true"
        className="fixed rounded-full pointer-events-none burst-origin-ring"
        style={{
          left: burst.x,
          top: burst.y,
          width: 24,
          height: 24,
          transform: 'translate(-50%, -50%)',
        }}
      />

      {BURST_CARDS.map((card, idx) => {
        const Icon = card.icon;
        const target = getTarget(card);
        const startX = burst.x - cardW * 0.5;
        const startY = burst.y - cardH * 0.5;
        const delayMs = card.slot * 55 + (card.side === 'right' ? 28 : 0);
        const rot = spread ? card.rot : (card.side === 'left' ? -18 : 18) + (idx % 2 === 0 ? -8 : 8);

        return (
          <div
            key={card.id}
            data-testid={`burst-card-${card.id}`}
            style={{
              width: `${cardW}px`,
              minHeight: `${cardH}px`,
              transform: spread
                ? `translate3d(${target.x}px, ${target.y}px, 0) rotate(${rot}deg) scale(1)`
                : `translate3d(${startX}px, ${startY}px, 0) rotate(${rot}deg) scale(0.18)`,
              opacity: spread ? 1 : 0,
              transition: `transform 680ms cubic-bezier(0.16, 1, 0.3, 1) ${delayMs}ms, opacity 280ms ease ${delayMs}ms`,
            }}
            className="fixed top-0 left-0 pointer-events-auto select-none"
          >
            <div
              style={{
                borderColor: card.accent,
                backgroundImage: `radial-gradient(ellipse 95% 85% at 15% -15%, ${card.soft}, rgba(10, 10, 12, 0.92) 72%)`,
                boxShadow: `0 0 0 1px ${card.soft}, 0 0 26px ${card.glow}, 0 18px 42px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255, 255, 255, 0.16)`,
              }}
              className={`rounded-2xl border p-3 sm:p-4 backdrop-blur-md transition-transform duration-200 hover:scale-[1.04] ${
                spread ? `burst-float-${card.slot}` : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1.5 sm:mb-2">
                <span
                  className="inline-flex items-center gap-1.5 text-[9.5px] sm:text-[10.5px] font-semibold uppercase tracking-[0.07em] leading-none"
                  style={{ color: card.accent }}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{
                      backgroundColor: card.accent,
                      boxShadow: `0 0 8px ${card.accent}`,
                    }}
                  />
                  {card.tag}
                </span>
                <Icon
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: card.accent }}
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </div>

              <p className="text-[12px] sm:text-[14px] font-semibold text-white leading-snug tracking-[-0.02em]">
                {card.title}
              </p>
              <p className="text-[10px] sm:text-[11.5px] text-white/65 leading-tight mt-1">
                {card.sub}
              </p>
            </div>
          </div>
        );
      })}

      {/* Tiny monochrome dismiss pill at bottom center */}
      <div
        className="fixed left-1/2 bottom-6 -translate-x-1/2 pointer-events-auto transition-opacity duration-300"
        style={{ opacity: spread ? 1 : 0 }}
      >
        <button
          type="button"
          onClick={onDismiss}
          data-testid="burst-dismiss-btn"
          className="min-h-[34px] px-3.5 rounded-full border border-white/20 bg-black/85 hover:bg-white/15 text-[11.5px] font-medium text-white/85 hover:text-white inline-flex items-center gap-1.5 cursor-pointer backdrop-blur-md shadow-lg transition-colors"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
          Clear cards
        </button>
      </div>
    </div>
  );
}
