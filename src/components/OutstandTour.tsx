import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Volume2, VolumeX } from 'lucide-react';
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
import { outstandAudio } from '../services/outstandAudio';
import type { AppTab } from './Navigation';
import { OutstandCloudReveal } from './outstand/OutstandCloudReveal';
import { OutstandParticleCanvas, type ParticleBurstHandle } from './outstand/OutstandParticleCanvas';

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

type Side = 'left' | 'right';
type AnimState =
  | 'idle'
  | 'speaking'
  | 'idle-sad'
  | 'flying-left'
  | 'flying-right'
  | 'hop'
  | 'grumpy'
  | 'celebrate';

const IDLE_NUDGE_MS = 12_500;
const IDLE_SAD_MS = 26_000;
const OFF_PAGE_NUDGE_MS = 1_450;
const FLIGHT_MS = 560;
const POKE_RESET_MS = 2_400;
const TYPING_INTERVAL_MS = 24;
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

export function OutstandTour({
  active,
  activeTab,
  sidebarOpen,
  suspended = false,
  onComplete,
  onSkip,
}: OutstandTourProps) {
  const reduced = usePrefersReducedMotion();
  const [cloudDone, setCloudDone] = useState(false);
  const [tourVisible, setTourVisible] = useState(false);
  const [muted, setMuted] = useState(() => outstandAudio.isMuted());

  const [stepIndex, setStepIndex] = useState(0);
  const [side, setSide] = useState<Side>('left');
  const [animState, setAnimState] = useState<AnimState>('idle');
  const [gustActive, setGustActive] = useState(false);
  const [overridePose, setOverridePose] = useState<OutstandPose | null>(null);
  const [overrideText, setOverrideText] = useState<string | null>(null);
  const [prevPose, setPrevPose] = useState<OutstandPose | null>(null);
  const [flightFlip, setFlightFlip] = useState(false);
  const [targetBox, setTargetBox] = useState<TargetBox | null>(null);
  const [typedCount, setTypedCount] = useState(0);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1024,
    h: typeof window !== 'undefined' ? window.innerHeight : 768,
  }));
  const [rigHeight, setRigHeight] = useState(160);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  const rigRef = useRef<HTMLDivElement | null>(null);
  const fxRef = useRef<ParticleBurstHandle | null>(null);
  const sideRef = useRef<Side>('left');
  sideRef.current = side;
  const currentPoseRef = useRef<OutstandPose>('welcome');
  const pokeTimesRef = useRef<number[]>([]);
  const reactionSeedRef = useRef(0);
  const lastActivityRef = useRef(Date.now());
  const prevTabRef = useRef<AppTab>(activeTab);
  const wasOffPageRef = useRef<boolean>(false);
  const offPageNudgedKeyRef = useRef<string | null>(null);
  const overrideTextRef = useRef<string | null>(null);
  overrideTextRef.current = overrideText;

  const flightTimerRef = useRef<number | null>(null);
  const reactionTimerRef = useRef<number | null>(null);
  const offPageTimerRef = useRef<number | null>(null);
  const trailIntervalRef = useRef<number | null>(null);
  const poseFadeTimerRef = useRef<number | null>(null);

  const step = OUTSTAND_TOUR_STEPS[stepIndex] ?? OUTSTAND_TOUR_STEPS[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === OUTSTAND_TOUR_STEPS.length - 1;
  const isOffPage = step.targetTab !== null && activeTab !== step.targetTab;

  // Unlock audio on first gesture anywhere
  useEffect(() => {
    if (!active) return;
    const unlock = () => outstandAudio.unlock();
    window.addEventListener('pointerdown', unlock, { passive: true, once: true });
    window.addEventListener('keydown', unlock, { passive: true, once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [active]);

  // Preload all 11 WebP sprites once so cross-fades never stall
  useEffect(() => {
    if (!active) return;
    for (const src of Object.values(OUTSTAND_SPRITES)) {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
    }
  }, [active]);

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (flightTimerRef.current) window.clearTimeout(flightTimerRef.current);
      if (reactionTimerRef.current) window.clearTimeout(reactionTimerRef.current);
      if (offPageTimerRef.current) window.clearTimeout(offPageTimerRef.current);
      if (trailIntervalRef.current) window.clearInterval(trailIntervalRef.current);
      if (poseFadeTimerRef.current) window.clearTimeout(poseFadeTimerRef.current);
    };
  }, []);

  const getActorCenter = useCallback(() => {
    const btn = rigRef.current?.querySelector<HTMLElement>('.outstand-actor-btn');
    if (btn) {
      const r = btn.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    return { x: sideRef.current === 'left' ? 90 : window.innerWidth - 90, y: window.innerHeight - 100 };
  }, []);

  const burstAtActor = useCallback(
    (kind: 'spark' | 'cloud' | 'celebrate' = 'spark') => {
      const { x, y } = getActorCenter();
      fxRef.current?.burst(x, y, kind);
      if (kind === 'celebrate') {
        fxRef.current?.shockwave(x, y, 'rgba(254, 243, 199, 0.92)');
      } else if (kind === 'spark') {
        fxRef.current?.shockwave(x, y, 'rgba(251, 146, 60, 0.72)');
      }
    },
    [getActorCenter]
  );

  // Subtle 3D cursor/target look-at parallax on Outstand
  useEffect(() => {
    if (!active || suspended || reduced || !tourVisible) return;
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const { x, y } = getActorCenter();
        const dx = Math.max(-1, Math.min(1, (e.clientX - x) / 360));
        const dy = Math.max(-1, Math.min(1, (e.clientY - y) / 320));
        setTilt({ rx: -dy * 10, ry: dx * 14 });
      });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
    };
  }, [active, suspended, reduced, tourVisible, getActorCenter]);

  // Smooth flight with particle ember trail, wind-gust arc, and directional swooshing SFX
  const flyToSide = useCallback(
    (nextSide: Side) => {
      if (nextSide === sideRef.current) return;
      const goingRight = nextSide === 'right';
      sideRef.current = nextSide;
      setSide(nextSide);

      if (reduced) return;
      outstandAudio.playFlightSwoosh();
      setOverridePose('side');
      setFlightFlip(goingRight);
      setAnimState(goingRight ? 'flying-right' : 'flying-left');
      setGustActive(true);
      burstAtActor('cloud');

      // Emit golden flight trail along the moving actor position
      if (trailIntervalRef.current) window.clearInterval(trailIntervalRef.current);
      trailIntervalRef.current = window.setInterval(() => {
        const { x, y } = getActorCenter();
        fxRef.current?.trail(x, y + 10, goingRight ? 8 : -8);
      }, 55);

      if (flightTimerRef.current) window.clearTimeout(flightTimerRef.current);
      flightTimerRef.current = window.setTimeout(() => {
        if (trailIntervalRef.current) {
          window.clearInterval(trailIntervalRef.current);
          trailIntervalRef.current = null;
        }
        setGustActive(false);
        setOverridePose(null);
        setFlightFlip(false);
        setAnimState('idle');
        burstAtActor('spark');
      }, FLIGHT_MS);
    },
    [burstAtActor, getActorCenter, reduced]
  );

  // Target selection priority:
  // - If sidebar open and step has a tab -> highlight sidebar item
  // - If ON the step's page and step defines pageSelectors -> highlight real in-page hero control!
  // - Otherwise -> highlight navbar button (with fallback)
  const activeSelectors = useMemo(() => {
    if (sidebarOpen && step.targetTab) {
      return [`[data-tour="sidebar-${step.targetTab}"]`, ...step.targetSelectors];
    }
    if (!isOffPage && step.pageSelectors && step.pageSelectors.length > 0) {
      return [...step.pageSelectors, ...step.targetSelectors];
    }
    return step.targetSelectors;
  }, [sidebarOpen, isOffPage, step]);

  const measureTarget = useCallback(() => {
    if (!active || suspended || !tourVisible) {
      setTargetBox(null);
      return;
    }
    setViewport({ w: window.innerWidth, h: window.innerHeight });
    if (activeSelectors.length === 0) {
      setTargetBox(null);
      return;
    }
    setTargetBox(findVisibleTarget(activeSelectors));
  }, [active, activeSelectors, suspended, tourVisible]);

  useEffect(() => {
    if (!active || suspended || !tourVisible) return;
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
    const t2 = window.setTimeout(measureTarget, 480);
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
  }, [active, suspended, tourVisible, activeTab, sidebarOpen, stepIndex, isOffPage, measureTarget]);

  useEffect(() => {
    if (!rigRef.current) return;
    const ro = new ResizeObserver(() => {
      if (rigRef.current) setRigHeight(Math.round(rigRef.current.getBoundingClientRect().height));
    });
    ro.observe(rigRef.current);
    return () => ro.disconnect();
  }, [active, suspended, tourVisible]);

  // Smart side switching: away from open sidebar, fly across when user wanders off page
  useEffect(() => {
    if (!active || suspended || !tourVisible) return;
    if (sidebarOpen) {
      flyToSide('right');
      return;
    }
    if (isOffPage && activeTab !== prevTabRef.current) {
      flyToSide(sideRef.current === 'left' ? 'right' : 'left');
      return;
    }
    if (step.preferredSide !== sideRef.current && !isOffPage) {
      flyToSide(step.preferredSide);
    }
  }, [active, suspended, tourVisible, sidebarOpen, activeTab, isOffPage, step.preferredSide, flyToSide]);

  // Bugfix: Returning to step.targetTab shows arrivalText & highlights the in-page control — NEVER skips the step!
  // Leaving step.targetTab schedules a single gentle off-page nudge!
  useEffect(() => {
    const tabChanged = activeTab !== prevTabRef.current;
    const wasOffPage = wasOffPageRef.current;
    prevTabRef.current = activeTab;
    wasOffPageRef.current = isOffPage;

    if (!active || suspended || !tourVisible) return;

    if (offPageTimerRef.current) {
      window.clearTimeout(offPageTimerRef.current);
      offPageTimerRef.current = null;
    }

    if (!isOffPage) {
      offPageNudgedKeyRef.current = null;
      if (wasOffPage && tabChanged) {
        // User clicked the glowing navbar button and ARRIVED on the step's page!
        outstandAudio.playArrival();
        burstAtActor('spark');
        setOverridePose('explaining');
        setOverrideText(step.arrivalText ?? null);
        setAnimState('hop');
        if (reactionTimerRef.current) window.clearTimeout(reactionTimerRef.current);
        reactionTimerRef.current = window.setTimeout(() => {
          setOverridePose(null);
          setAnimState('idle');
        }, 620);
      } else if (overrideTextRef.current && OUTSTAND_OFF_PAGE_LINES.includes(overrideTextRef.current)) {
        setOverrideText(null);
        setOverridePose(null);
        setAnimState('idle');
      }
      return;
    }

    // User left step.targetTab to explore another page -> gentle nudge after brief pause
    const key = `${step.id}:${activeTab}`;
    if (tabChanged && offPageNudgedKeyRef.current !== key) {
      offPageNudgedKeyRef.current = key;
      offPageTimerRef.current = window.setTimeout(() => {
        reactionSeedRef.current += 1;
        outstandAudio.playNudge();
        setOverridePose('thinking');
        setOverrideText(pickLine(OUTSTAND_OFF_PAGE_LINES, reactionSeedRef.current));
        setAnimState('hop');
        if (reactionTimerRef.current) window.clearTimeout(reactionTimerRef.current);
        reactionTimerRef.current = window.setTimeout(() => setAnimState('idle'), 480);
      }, OFF_PAGE_NUDGE_MS);
    }
  }, [active, suspended, tourVisible, activeTab, isOffPage, step.id, step.arrivalText, burstAtActor]);

  const baseMessage = isOffPage ? (step.offPagePrompt ?? step.text) : step.text;
  const activeMessage = overrideText ?? baseMessage;
  const displayedPose: OutstandPose = overridePose ?? (isOffPage ? 'thinking' : step.pose);

  // Dual-layer pose cross-dissolve whenever displayedPose changes
  useEffect(() => {
    if (displayedPose === currentPoseRef.current) return;
    setPrevPose(currentPoseRef.current);
    currentPoseRef.current = displayedPose;
    if (poseFadeTimerRef.current) window.clearTimeout(poseFadeTimerRef.current);
    poseFadeTimerRef.current = window.setTimeout(() => setPrevPose(null), 240);
  }, [displayedPose]);

  // Typing animation + subtle organic murmur blips
  useEffect(() => {
    if (!active || suspended || !tourVisible) return;
    if (reduced) {
      setTypedCount(activeMessage.length);
      return;
    }
    setTypedCount(0);
    let idx = 0;
    const id = window.setInterval(() => {
      idx = Math.min(activeMessage.length, idx + TYPING_STEP_CHARS);
      setTypedCount(idx);
      const ch = activeMessage[idx - 1];
      if (ch && /[a-zA-Z]/.test(ch)) {
        outstandAudio.playVoiceTick(idx);
      }
      if (idx >= activeMessage.length) window.clearInterval(id);
    }, TYPING_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [active, suspended, tourVisible, activeMessage, reduced]);

  const isTyping = tourVisible && typedCount < activeMessage.length;
  const effectiveAnimState: AnimState =
    animState === 'idle' && isTyping ? 'speaking' : animState;

  const resetIdle = useCallback(() => {
    lastActivityRef.current = Date.now();
    if (animState === 'idle-sad') setAnimState('idle');
  }, [animState]);

  // Idle / ignored escalation timer (pauses cleanly when tab is hidden)
  useEffect(() => {
    if (!active || suspended || !tourVisible) return;
    const interval = window.setInterval(() => {
      if (document.hidden) return;
      const elapsed = Date.now() - lastActivityRef.current;
      if (elapsed >= IDLE_SAD_MS) {
        if (overridePose !== 'sad') {
          reactionSeedRef.current += 1;
          outstandAudio.playNudge();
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
  }, [active, suspended, tourVisible, overridePose]);

  const handleNext = useCallback(() => {
    resetIdle();
    setOverrideText(null);
    setOverridePose(null);
    if (isLast) {
      outstandAudio.playCelebration();
      burstAtActor('celebrate');
      window.setTimeout(() => onComplete(), 420);
      return;
    }
    const nextIdx = stepIndex + 1;
    const nextStep = OUTSTAND_TOUR_STEPS[nextIdx];
    outstandAudio.playStepAdvance();
    burstAtActor('spark');
    setStepIndex(nextIdx);
    if (nextStep?.id === 'coach-room') {
      outstandAudio.playCelebration();
      setAnimState('celebrate');
      burstAtActor('celebrate');
      if (reactionTimerRef.current) window.clearTimeout(reactionTimerRef.current);
      reactionTimerRef.current = window.setTimeout(() => setAnimState('idle'), 720);
    } else {
      setAnimState('hop');
      if (reactionTimerRef.current) window.clearTimeout(reactionTimerRef.current);
      reactionTimerRef.current = window.setTimeout(() => setAnimState('idle'), 460);
    }
  }, [burstAtActor, isLast, onComplete, resetIdle, stepIndex]);

  const handleBack = useCallback(() => {
    resetIdle();
    outstandAudio.playStepAdvance();
    setOverrideText(null);
    setOverridePose(null);
    setAnimState('idle');
    setStepIndex((i) => Math.max(0, i - 1));
  }, [resetIdle]);

  const handleSkip = useCallback(() => {
    if (offPageTimerRef.current) window.clearTimeout(offPageTimerRef.current);
    outstandAudio.playFlightSwoosh();
    onSkip();
  }, [onSkip]);

  // Only pure in-place control steps (like Menu) auto-advance on target click.
  // Cross-page steps (Roadmap/Today/Urge help/Focus) NEVER auto-complete on tab click!
  useEffect(() => {
    if (
      !active ||
      suspended ||
      !tourVisible ||
      !step.advanceOnTargetClick ||
      isOffPage ||
      !targetBox?.el
    ) {
      return;
    }
    const el = targetBox.el;
    const onTargetClick = () => {
      window.setTimeout(() => handleNext(), 160);
    };
    el.addEventListener('click', onTargetClick);
    return () => el.removeEventListener('click', onTargetClick);
  }, [active, suspended, tourVisible, step.advanceOnTargetClick, isOffPage, targetBox, handleNext]);

  // Escape skips cleanly
  useEffect(() => {
    if (!active || suspended || !tourVisible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleSkip();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, suspended, tourVisible, handleSkip]);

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
      outstandAudio.playGrumpy();
      setOverridePose('grumpy');
      setOverrideText(pickLine(OUTSTAND_GRUMPY_LINES, reactionSeedRef.current));
      setAnimState('grumpy');
      burstAtActor('spark');
      pokeTimesRef.current = [];
    } else {
      outstandAudio.playPoke();
      setOverridePose('surprised');
      setOverrideText(pickLine(OUTSTAND_POKE_LINES, reactionSeedRef.current));
      setAnimState('hop');
      burstAtActor('spark');
    }

    reactionTimerRef.current = window.setTimeout(() => setAnimState('idle'), 520);
  }, [burstAtActor, resetIdle]);

  const handleToggleMute = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setMuted(outstandAudio.toggleMuted());
  }, []);

  if (!active || suspended) return null;

  const mood: 'normal' | 'grumpy' | 'sad' | 'celebrate' =
    displayedPose === 'grumpy'
      ? 'grumpy'
      : displayedPose === 'sad'
      ? 'sad'
      : displayedPose === 'celebrating'
      ? 'celebrate'
      : 'normal';

  const visibleText = activeMessage.slice(0, typedCount);

  // Compute safe placement avoiding target control and mobile bottom dock
  const isCompact = viewport.w < 640;
  const rigWidth = Math.min(isCompact ? viewport.w - 14 : 490, viewport.w - 16);
  const marginX = isCompact ? 7 : 26;
  const targetIsInBottomHalf = targetBox ? targetBox.top > viewport.h * 0.56 : false;

  const posX = side === 'left' ? marginX : Math.max(marginX, viewport.w - rigWidth - marginX);
  const posY = targetIsInBottomHalf
    ? isCompact
      ? Math.max(250, Math.min(viewport.h - rigHeight - 230, viewport.h * 0.36))
      : Math.max(198, Math.min(viewport.h * 0.30, 240))
    : Math.max(76, viewport.h - rigHeight - (isCompact ? 92 : 28));

  const rigStyle: CSSProperties = {
    left: 0,
    top: 0,
    width: `${rigWidth}px`,
    transform: `translate3d(${Math.round(posX)}px, ${Math.round(posY)}px, 0)`,
  };

  const showSpotlight = tourVisible && Boolean(targetBox);
  const arrowBelow = targetBox ? targetBox.top + targetBox.height < viewport.h * 0.52 : false;
  const arrowX = targetBox
    ? Math.max(12, Math.min(viewport.w - 44, targetBox.left + targetBox.width / 2 - 17))
    : 0;
  const arrowY = targetBox
    ? arrowBelow
      ? targetBox.top + targetBox.height + 8
      : targetBox.top - 40
    : 0;

  return (
    <>
      <OutstandParticleCanvas ref={fxRef} mode="tour" className="outstand-fx-canvas" />

      {!cloudDone && (
        <OutstandCloudReveal
          onRevealed={() => setTourVisible(true)}
          onFinished={() => {
            setCloudDone(true);
            setTourVisible(true);
            burstAtActor('spark');
          }}
          onBurst={(x, y) => {
            fxRef.current?.burst(x, y, 'celebrate');
            fxRef.current?.shockwave(x, y, 'rgba(255, 251, 235, 0.95)');
          }}
        />
      )}

      {tourVisible && (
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
                  width: `${Math.round(targetBox.width + 10)}px`,
                  height: `${Math.round(targetBox.height + 10)}px`,
                  transform: `translate3d(${Math.round(targetBox.left - 5)}px, ${Math.round(targetBox.top - 5)}px, 0)`,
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
                  className="outstand-pointer-arrow-inner w-8 h-8 rounded-full bg-gradient-to-b from-amber-300 via-orange-500 to-orange-600 flex items-center justify-center border border-amber-50/80"
                  data-dir={arrowBelow ? 'up' : 'down'}
                >
                  {arrowBelow ? (
                    <ChevronUp className="w-4 h-4 text-white" strokeWidth={3} />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-white" strokeWidth={3} />
                  )}
                </div>
              </div>
            </>
          )}

          <div
            ref={rigRef}
            className="outstand-rig"
            data-side={side}
            style={rigStyle}
            role="region"
            aria-label="Outstand guided tutorial"
          >
            <button
              type="button"
              onClick={handlePoke}
              data-speaking={isTyping ? 'true' : 'false'}
              aria-label="Tap Outstand"
              title="Tap me!"
              className="outstand-actor-btn"
            >
              <span className="outstand-aura" data-mood={mood} aria-hidden="true" />
              <span className="outstand-voice-ring outstand-voice-ring-1" aria-hidden="true" />
              <span className="outstand-voice-ring outstand-voice-ring-2" aria-hidden="true" />

              {/* Wing-gust wind arc sweeping during flight */}
              <svg
                className="outstand-wind-gust"
                data-active={gustActive ? 'true' : 'false'}
                viewBox="0 0 160 160"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M20 74 Q78 24 142 62"
                  stroke="#fef3c7"
                  strokeWidth="4"
                  strokeLinecap="round"
                  opacity="0.85"
                />
                <path
                  d="M14 98 Q82 136 146 90"
                  stroke="#fb923c"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  opacity="0.72"
                />
              </svg>

              <span className="outstand-ground-shadow" aria-hidden="true" />

              <div
                className="outstand-tilt-layer"
                style={{
                  transform: reduced
                    ? undefined
                    : `perspective(680px) rotateX(${tilt.rx.toFixed(1)}deg) rotateY(${tilt.ry.toFixed(1)}deg)`,
                }}
              >
                <div className="outstand-sprite-shell" data-state={effectiveAnimState}>
                  {prevPose && (
                    <img
                      src={OUTSTAND_SPRITES[prevPose]}
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      className="outstand-sprite-img outstand-sprite-prev"
                      data-flip={flightFlip ? 'true' : 'false'}
                    />
                  )}
                  <img
                    src={OUTSTAND_SPRITES[displayedPose]}
                    alt="Outstand mascot guide"
                    draggable={false}
                    className="outstand-sprite-img outstand-sprite-curr"
                    data-flip={flightFlip ? 'true' : 'false'}
                  />
                </div>
              </div>
            </button>

            {/* Frameless floating editorial speech (NO rectangular box!) */}
            <div
              className="outstand-speech"
              key={`${step.id}-${isOffPage ? 'off' : 'on'}`}
              onClick={() => {
                if (isTyping) setTypedCount(activeMessage.length);
              }}
            >
              <div
                className={`flex items-center gap-2 mb-1 ${
                  side === 'right' ? 'justify-end' : 'justify-start'
                }`}
              >
                <span className="outstand-eq" data-talking={isTyping ? 'true' : 'false'} aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
                <span className="outstand-eyebrow">
                  Outstand · {stepIndex + 1}/{OUTSTAND_TOUR_STEPS.length}
                </span>
              </div>

              <h2 className="outstand-speech-title">{step.title}</h2>

              <p className="outstand-speech-line mt-1 select-none">
                {visibleText}
                {isTyping && <span className="outstand-caret" aria-hidden="true" />}
              </p>

              <div
                className={`mt-2.5 flex items-center gap-2 ${
                  side === 'right' ? 'justify-end' : 'justify-start'
                }`}
              >
                {!isFirst && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleBack();
                    }}
                    aria-label="Previous step"
                    className="outstand-icon-btn"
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
                  className="outstand-next-btn min-h-[32px] px-4 rounded-full text-[12.5px] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  {step.ctaLabel ?? (isLast ? 'Finish' : 'Next')}
                  {!isLast && <ChevronRight className="w-3.5 h-3.5" strokeWidth={2.5} aria-hidden="true" />}
                </button>

                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
                  title={muted ? 'Sound off' : 'Sound on'}
                  className="outstand-icon-btn"
                >
                  {muted ? (
                    <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSkip();
                  }}
                  aria-label="Skip tutorial"
                  title="Skip tutorial"
                  data-testid="outstand-skip-btn"
                  className="outstand-icon-btn"
                >
                  <span aria-hidden="true" className="text-[12px] leading-none">⏭</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
