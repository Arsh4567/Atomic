import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';
import {
  OUTSTAND_GRUMPY_LINES,
  OUTSTAND_IDLE_NUDGE_LINES,
  OUTSTAND_IDLE_SAD_LINES,
  OUTSTAND_OFF_PAGE_LINES,
  OUTSTAND_POKE_LINES,
  OUTSTAND_TOUR_STEPS,
  pickLine,
  type OutstandPose,
} from '../data/outstandTour';
import { OUTSTAND_SPRITES } from '../data/outstandSprites';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import type { AppTab } from './Navigation';

interface OutstandTourProps {
  active: boolean;
  activeTab: AppTab;
  sidebarOpen: boolean;
  suspended?: boolean;
  onComplete: () => void;
  onSkip: () => void;
}

interface TargetBox {
  left: number;
  top: number;
  width: number;
  height: number;
  el: HTMLElement;
}

interface Spark {
  id: number;
  sx: number;
  sy: number;
}

type Side = 'left' | 'right';
type AnimState = 'idle' | 'idle-sad' | 'flying-left' | 'flying-right' | 'hop' | 'grumpy' | 'celebrate';

const IDLE_NUDGE_MS = 12_000;
const IDLE_SAD_MS = 25_000;
const OFF_PAGE_NUDGE_MS = 1_500;
const FLIGHT_MS = 560;
const POKE_RESET_MS = 2_400;
const TYPING_INTERVAL_MS = 22;
const TYPING_STEP_CHARS = 2;

function isElementVisible(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width < 4 || rect.height < 4) return false;
  const style = window.getComputedStyle(el);
  if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) {
    return false;
  }
  return (
    rect.bottom > 0 &&
    rect.top < window.innerHeight &&
    rect.right > 0 &&
    rect.left < window.innerWidth
  );
}

function findVisibleTarget(selectors: string[]): TargetBox | null {
  for (const sel of selectors) {
    const matches = document.querySelectorAll<HTMLElement>(sel);
    for (const el of matches) {
      if (isElementVisible(el)) {
        const r = el.getBoundingClientRect();
        return { left: r.left, top: r.top, width: r.width, height: r.height, el };
      }
    }
  }
  return null;
}

function buildSparkBurst(seed: number, count = 8): Spark[] {
  const out: Spark[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + ((seed + i) % 3) * 0.14;
    const dist = 34 + ((seed * 7 + i * 19) % 24);
    out.push({
      id: seed * 100 + i,
      sx: Math.round(Math.cos(angle) * dist),
      sy: Math.round(Math.sin(angle) * dist - 14),
    });
  }
  return out;
}

export function OutstandTour({
  active,
  activeTab,
  sidebarOpen,
  suspended = false,
  onComplete,
  onSkip,
}: OutstandTourProps) {
  const reduced = usePrefersReducedMotion();
  const [stepIndex, setStepIndex] = useState(0);
  const [swooping, setSwooping] = useState(true);
  const [side, setSide] = useState<Side>('left');
  const [animState, setAnimState] = useState<AnimState>('idle');
  const [overridePose, setOverridePose] = useState<OutstandPose | null>(null);
  const [overrideText, setOverrideText] = useState<string | null>(null);
  const [flightFlip, setFlightFlip] = useState(false);
  const [sparks, setSparks] = useState<Spark[]>([]);
  const [targetBox, setTargetBox] = useState<TargetBox | null>(null);
  const [typedCount, setTypedCount] = useState(0);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1024,
    h: typeof window !== 'undefined' ? window.innerHeight : 768,
  }));
  const [rigHeight, setRigHeight] = useState(168);

  const rigRef = useRef<HTMLDivElement | null>(null);
  const sparkSeqRef = useRef(1);
  const sideRef = useRef<Side>('left');
  sideRef.current = side;
  const pokeTimesRef = useRef<number[]>([]);
  const reactionSeedRef = useRef(0);
  const lastActivityRef = useRef(Date.now());
  const prevTabRef = useRef<AppTab>(activeTab);
  const flightTimerRef = useRef<number | null>(null);
  const reactionTimerRef = useRef<number | null>(null);
  const sparkTimerRef = useRef<number | null>(null);
  const offPageTimerRef = useRef<number | null>(null);

  const step = OUTSTAND_TOUR_STEPS[stepIndex] ?? OUTSTAND_TOUR_STEPS[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === OUTSTAND_TOUR_STEPS.length - 1;
  const isOffPage = step.targetTab !== null && activeTab !== step.targetTab;

  // Preload all 11 WebP sprites once so flying/poke/celebration swaps never flicker
  useEffect(() => {
    if (!active) return;
    for (const src of Object.values(OUTSTAND_SPRITES)) {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
    }
  }, [active]);

  // Clear timers on unmount
  useEffect(() => {
    return () => {
      if (flightTimerRef.current) window.clearTimeout(flightTimerRef.current);
      if (reactionTimerRef.current) window.clearTimeout(reactionTimerRef.current);
      if (sparkTimerRef.current) window.clearTimeout(sparkTimerRef.current);
      if (offPageTimerRef.current) window.clearTimeout(offPageTimerRef.current);
    };
  }, []);

  const emitSparks = useCallback(
    (count = 8) => {
      if (reduced) return;
      sparkSeqRef.current += 1;
      setSparks(buildSparkBurst(sparkSeqRef.current, count));
      if (sparkTimerRef.current) window.clearTimeout(sparkTimerRef.current);
      sparkTimerRef.current = window.setTimeout(() => setSparks([]), 700);
    },
    [reduced]
  );

  // Trigger dramatic swoop entrance from left side
  useEffect(() => {
    if (!active) return;
    setSwooping(true);
    setOverridePose('side');
    setFlightFlip(true);
    const t1 = window.setTimeout(() => {
      setOverridePose(null);
      setFlightFlip(false);
    }, reduced ? 0 : 420);
    const t2 = window.setTimeout(() => setSwooping(false), reduced ? 0 : 820);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [active, reduced]);

  // Smooth parabolic flight when switching between left and right halves
  const flyToSide = useCallback(
    (nextSide: Side) => {
      if (nextSide === sideRef.current) return;
      const goingRight = nextSide === 'right';
      sideRef.current = nextSide;
      setSide(nextSide);

      if (reduced) return;
      setOverridePose('side');
      // side sprite faces left by default -> flip horizontally when flying right
      setFlightFlip(goingRight);
      setAnimState(goingRight ? 'flying-right' : 'flying-left');
      emitSparks(6);

      if (flightTimerRef.current) window.clearTimeout(flightTimerRef.current);
      flightTimerRef.current = window.setTimeout(() => {
        setOverridePose(null);
        setFlightFlip(false);
        setAnimState('idle');
      }, FLIGHT_MS);
    },
    [emitSparks, reduced]
  );

  // Compute preferred selectors: prefer sidebar item if open and step has a tab
  const activeSelectors = useMemo(() => {
    if (sidebarOpen && step.targetTab) {
      return [`[data-tour="sidebar-${step.targetTab}"]`, ...step.targetSelectors];
    }
    return step.targetSelectors;
  }, [sidebarOpen, step]);

  // Measure target button and viewport continuously (handles mobile dock, resizes, scroll, route swaps)
  const measureTarget = useCallback(() => {
    if (!active || suspended) {
      setTargetBox(null);
      return;
    }
    setViewport({ w: window.innerWidth, h: window.innerHeight });
    if (activeSelectors.length === 0) {
      setTargetBox(null);
      return;
    }
    setTargetBox(findVisibleTarget(activeSelectors));
  }, [active, activeSelectors, suspended]);

  useEffect(() => {
    if (!active || suspended) return;
    let raf = 0;
    const schedule = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        measureTarget();
      });
    };

    measureTarget();
    const t = window.setTimeout(measureTarget, 180);
    const t2 = window.setTimeout(measureTarget, 420);
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, { passive: true, capture: true });
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true, attributes: false });

    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.clearTimeout(t);
      window.clearTimeout(t2);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, { capture: true });
      observer.disconnect();
    };
  }, [active, suspended, activeTab, sidebarOpen, stepIndex, measureTarget]);

  // Track rendered widget height for exact mobile/desktop safe placement
  useEffect(() => {
    if (!rigRef.current) return;
    const ro = new ResizeObserver(() => {
      if (rigRef.current) setRigHeight(Math.round(rigRef.current.getBoundingClientRect().height));
    });
    ro.observe(rigRef.current);
    return () => ro.disconnect();
  }, [active, suspended]);

  // Choose which side Outstand sits on (shifts away from sidebar, target, or when user leaves page)
  useEffect(() => {
    if (!active || suspended) return;
    if (sidebarOpen) {
      flyToSide('right');
      return;
    }
    if (isOffPage && activeTab !== prevTabRef.current) {
      // User opened another page mid-step -> fly to the opposite half!
      flyToSide(sideRef.current === 'left' ? 'right' : 'left');
      return;
    }
    if (step.preferredSide !== sideRef.current && !isOffPage) {
      flyToSide(step.preferredSide);
    }
  }, [active, suspended, sidebarOpen, activeTab, isOffPage, step.preferredSide, flyToSide]);

  const offPageNudgedKeyRef = useRef<string | null>(null);
  const overrideTextRef = useRef<string | null>(null);
  overrideTextRef.current = overrideText;

  // Off-page gentle nudge: user explored another page without finishing this step
  useEffect(() => {
    const tabChanged = activeTab !== prevTabRef.current;
    prevTabRef.current = activeTab;
    if (!active || suspended) return;

    if (offPageTimerRef.current) {
      window.clearTimeout(offPageTimerRef.current);
      offPageTimerRef.current = null;
    }

    if (!isOffPage) {
      offPageNudgedKeyRef.current = null;
      if (overrideTextRef.current && OUTSTAND_OFF_PAGE_LINES.includes(overrideTextRef.current)) {
        setOverrideText(null);
        setOverridePose(null);
        setAnimState('idle');
      }
      return;
    }

    const key = `${step.id}:${activeTab}`;
    if (tabChanged && offPageNudgedKeyRef.current !== key) {
      offPageNudgedKeyRef.current = key;
      offPageTimerRef.current = window.setTimeout(() => {
        reactionSeedRef.current += 1;
        setOverridePose('thinking');
        setOverrideText(pickLine(OUTSTAND_OFF_PAGE_LINES, reactionSeedRef.current));
        setAnimState('hop');
        if (reactionTimerRef.current) window.clearTimeout(reactionTimerRef.current);
        reactionTimerRef.current = window.setTimeout(() => {
          setAnimState('idle');
        }, 480);
      }, OFF_PAGE_NUDGE_MS);
    }
  }, [active, suspended, activeTab, isOffPage, step.id]);

  const activeMessage = overrideText ?? step.text;
  const displayedPose: OutstandPose = overridePose ?? step.pose;

  // Snappy typing animation (instant when prefers-reduced-motion)
  useEffect(() => {
    if (!active || suspended) return;
    if (reduced) {
      setTypedCount(activeMessage.length);
      return;
    }
    setTypedCount(0);
    const id = window.setInterval(() => {
      setTypedCount((prev) => {
        const next = Math.min(activeMessage.length, prev + TYPING_STEP_CHARS);
        if (next >= activeMessage.length) window.clearInterval(id);
        return next;
      });
    }, TYPING_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [active, suspended, activeMessage, reduced]);

  const resetIdle = useCallback(() => {
    lastActivityRef.current = Date.now();
    if (animState === 'idle-sad') setAnimState('idle');
  }, [animState]);

  // Idle / ignored escalation timer (pauses cleanly when tab is hidden)
  useEffect(() => {
    if (!active || suspended) return;
    const interval = window.setInterval(() => {
      if (document.hidden) return;
      const elapsed = Date.now() - lastActivityRef.current;
      if (elapsed >= IDLE_SAD_MS) {
        if (overridePose !== 'sad') {
          reactionSeedRef.current += 1;
          setOverridePose('sad');
          setOverrideText(pickLine(OUTSTAND_IDLE_SAD_LINES, reactionSeedRef.current));
          setAnimState('idle-sad');
        }
      } else if (elapsed >= IDLE_NUDGE_MS) {
        if (overridePose !== 'thinking' && overridePose !== 'sad') {
          reactionSeedRef.current += 1;
          setOverridePose('thinking');
          setOverrideText(pickLine(OUTSTAND_IDLE_NUDGE_LINES, reactionSeedRef.current));
        }
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [active, suspended, overridePose]);

  const handleNext = useCallback(() => {
    resetIdle();
    setOverrideText(null);
    setOverridePose(null);
    if (isLast) {
      emitSparks(12);
      onComplete();
      return;
    }
    const nextIdx = stepIndex + 1;
    const nextStep = OUTSTAND_TOUR_STEPS[nextIdx];
    setStepIndex(nextIdx);
    if (nextStep?.id === 'elo-coach') {
      setAnimState('celebrate');
      emitSparks(10);
      if (reactionTimerRef.current) window.clearTimeout(reactionTimerRef.current);
      reactionTimerRef.current = window.setTimeout(() => setAnimState('idle'), 720);
    } else {
      setAnimState('idle');
    }
  }, [emitSparks, isLast, onComplete, resetIdle, stepIndex]);

  const handleBack = useCallback(() => {
    resetIdle();
    setOverrideText(null);
    setOverridePose(null);
    setAnimState('idle');
    setStepIndex((i) => Math.max(0, i - 1));
  }, [resetIdle]);

  const handleSkip = useCallback(() => {
    if (offPageTimerRef.current) window.clearTimeout(offPageTimerRef.current);
    onSkip();
  }, [onSkip]);

  // Clicking the glowing real target button advances smoothly without blocking app navigation
  useEffect(() => {
    if (!active || suspended || !step.advanceOnTargetClick || !targetBox?.el) return;
    const el = targetBox.el;
    const onTargetClick = () => {
      window.setTimeout(() => handleNext(), 160);
    };
    el.addEventListener('click', onTargetClick);
    return () => el.removeEventListener('click', onTargetClick);
  }, [active, suspended, step.advanceOnTargetClick, targetBox, handleNext]);

  // Escape skips the tour cleanly
  useEffect(() => {
    if (!active || suspended) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleSkip();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, suspended, handleSkip]);

  // Touch / poke interaction: single tap surprised hop, 3+ rapid taps grumpy shake
  const handlePoke = useCallback(() => {
    const now = Date.now();
    resetIdle();
    pokeTimesRef.current = [...pokeTimesRef.current.filter((t) => now - t < POKE_RESET_MS), now];
    reactionSeedRef.current += 1;
    const isGrumpy = pokeTimesRef.current.length >= 3;

    if (flightTimerRef.current) window.clearTimeout(flightTimerRef.current);
    if (reactionTimerRef.current) window.clearTimeout(reactionTimerRef.current);
    setFlightFlip(false);

    if (isGrumpy) {
      setOverridePose('grumpy');
      setOverrideText(pickLine(OUTSTAND_GRUMPY_LINES, reactionSeedRef.current));
      setAnimState('grumpy');
      emitSparks(10);
      pokeTimesRef.current = [];
    } else {
      setOverridePose('surprised');
      setOverrideText(pickLine(OUTSTAND_POKE_LINES, reactionSeedRef.current));
      setAnimState('hop');
      emitSparks(7);
    }

    reactionTimerRef.current = window.setTimeout(() => {
      setAnimState('idle');
    }, 520);
  }, [emitSparks, resetIdle]);

  if (!active || suspended) return null;

  const isTyping = typedCount < activeMessage.length;
  const visibleText = activeMessage.slice(0, typedCount);

  // Compute GPU transform placement for the floating rig
  const isCompact = viewport.w < 640;
  const rigWidth = Math.min(isCompact ? viewport.w - 16 : 420, viewport.w - 16);
  const marginX = isCompact ? 8 : 22;
  const targetIsInBottomHalf = targetBox ? targetBox.top > viewport.h * 0.58 : false;

  const posX = side === 'left' ? marginX : Math.max(marginX, viewport.w - rigWidth - marginX);
  const posY = targetIsInBottomHalf
    ? isCompact
      ? Math.max(250, Math.min(viewport.h - rigHeight - 235, viewport.h * 0.36))
      : Math.max(70, Math.min(viewport.h * 0.24, 150))
    : Math.max(72, viewport.h - rigHeight - (isCompact ? 82 : 24));

  const rigStyle: CSSProperties = {
    left: 0,
    top: 0,
    width: `${rigWidth}px`,
    transform: `translate3d(${Math.round(posX)}px, ${Math.round(posY)}px, 0)`,
  };

  // Spotlight & directional arrow around real target button
  const showSpotlight = Boolean(targetBox);
  const arrowBelow = targetBox ? targetBox.top + targetBox.height < viewport.h * 0.5 : false;
  const arrowX = targetBox ? Math.max(12, Math.min(viewport.w - 42, targetBox.left + targetBox.width / 2 - 15)) : 0;
  const arrowY = targetBox
    ? arrowBelow
      ? targetBox.top + targetBox.height + 6
      : targetBox.top - 36
    : 0;

  return (
    <div
      className="outstand-layer"
      aria-live="polite"
      style={{ zIndex: sidebarOpen ? 55 : 46 }}
    >
      {showSpotlight && targetBox && (
        <>
          <div
            aria-hidden="true"
            className="outstand-spotlight"
            style={{
              left: 0,
              top: 0,
              width: `${Math.round(targetBox.width + 8)}px`,
              height: `${Math.round(targetBox.height + 8)}px`,
              transform: `translate3d(${Math.round(targetBox.left - 4)}px, ${Math.round(targetBox.top - 4)}px, 0)`,
            }}
          />
          <div
            aria-hidden="true"
            className="outstand-pointer-arrow"
            style={{
              left: 0,
              top: 0,
              transform: `translate3d(${Math.round(arrowX)}px, ${Math.round(arrowY)}px, 0)`,
            }}
          >
            <div
              className="outstand-pointer-arrow-inner w-7 h-7 rounded-full bg-gradient-to-b from-amber-400 to-orange-600 flex items-center justify-center border border-orange-100/70"
              data-dir={arrowBelow ? 'up' : 'down'}
            >
              {arrowBelow ? (
                <ChevronUp className="w-4 h-4 text-white" strokeWidth={2.8} />
              ) : (
                <ChevronDown className="w-4 h-4 text-white" strokeWidth={2.8} />
              )}
            </div>
          </div>
        </>
      )}

      <div
        ref={rigRef}
        className="outstand-rig"
        data-side={side}
        data-swoop={swooping ? 'true' : 'false'}
        style={rigStyle}
        role="region"
        aria-label="Outstand guided tutorial"
      >
        <button
          type="button"
          onClick={handlePoke}
          aria-label="Tap Outstand"
          title="Tap me!"
          className="outstand-actor-btn"
        >
          <span className="outstand-aura" aria-hidden="true" />
          <span className="outstand-ground-shadow" aria-hidden="true" />
          <div className="outstand-sprite-shell" data-state={animState}>
            <img
              src={OUTSTAND_SPRITES[displayedPose]}
              alt="Outstand mascot guide"
              draggable={false}
              className="outstand-sprite-img"
              data-flip={flightFlip ? 'true' : 'false'}
            />
          </div>
          {sparks.map((s) => (
            <span
              key={s.id}
              aria-hidden="true"
              className="outstand-spark-dot"
              style={{ '--sx': `${s.sx}px`, '--sy': `${s.sy}px` } as CSSProperties}
            />
          ))}
        </button>

        <div
          className="outstand-widget"
          key={step.id}
          onClick={() => {
            if (isTyping) {
              setTypedCount(activeMessage.length);
            }
          }}
        >
          <div className="flex items-start justify-between gap-2 mb-1.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" aria-hidden="true" />
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-amber-300/90">
                  Outstand · {stepIndex + 1}/{OUTSTAND_TOUR_STEPS.length}
                </span>
              </div>
              <h2 className="text-[14px] font-semibold text-orange-50 leading-snug mt-0.5">
                {step.title}
              </h2>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleSkip();
              }}
              aria-label="Skip tutorial"
              title="Skip tutorial"
              data-testid="outstand-skip-btn"
              className="outstand-skip-btn shrink-0"
            >
              <span aria-hidden="true">⏭</span>
            </button>
          </div>

          <p className="text-[12.5px] leading-relaxed text-orange-100/95 min-h-[54px] select-none">
            {visibleText}
            {isTyping && <span className="outstand-caret" aria-hidden="true" />}
          </p>

          <div className="mt-2.5 pt-2 border-t border-orange-300/15 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1" aria-hidden="true">
              {OUTSTAND_TOUR_STEPS.map((s, idx) => (
                <span
                  key={s.id}
                  className={`h-1.5 rounded-full transition-all duration-200 ${
                    idx === stepIndex
                      ? 'w-4 bg-gradient-to-r from-amber-300 to-orange-500'
                      : idx < stepIndex
                      ? 'w-1.5 bg-orange-400/70'
                      : 'w-1.5 bg-orange-200/25'
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {!isFirst && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleBack();
                  }}
                  aria-label="Previous step"
                  className="outstand-ghost-btn w-7 h-7 rounded-full inline-flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleNext();
                }}
                data-testid="outstand-next-btn"
                className="outstand-next-btn min-h-[30px] px-3 rounded-full text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                {step.ctaLabel ?? 'Next'}
                {!isLast && <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
