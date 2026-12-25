import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronLeft, Clock, Moon, Sun } from 'lucide-react';
import { calibrateWithAiOnboarding, runLocalFallbackOnboarding } from '../services/aiOnboarding';
import type { AuthRole } from '../services/permissions';
import type { Habit, OnboardingAnswers, OnboardingResult } from '../types';
import { PillarBadge } from './habitVisuals';

interface OnboardingViewProps {
  catalog: Habit[];
  initialAnswers?: OnboardingAnswers | null;
  isRerun?: boolean;
  existingRating?: number;
  simulatedHour?: number | null;
  canCancel?: boolean;
  role?: AuthRole;
  onSignIn?: () => void;
  onCancel?: () => void;
  onComplete: (result: OnboardingResult, answers: OnboardingAnswers) => void;
}

type FlowPhase = 'hook' | 'questions' | 'building' | 'reveal';
type SlideDir = 'forward' | 'back';

const MYSTERY_TICKS = [412, 768, 1185, 640, 930, 1420];

const RHYTHM_OPTIONS = [
  'Packed school or work schedule',
  'Lots of free time, low drive',
  'Late nights and tired mornings',
  'Up and down, no steady routine',
  'Already consistent, pushing higher',
] as const;

const PUSHUP_OPTIONS = [
  { range: '0', label: 'Just starting', value: 0 },
  { range: '1–5', label: 'Building up', value: 3 },
  { range: '6–15', label: 'Solid base', value: 10 },
  { range: '16–30', label: 'Strong', value: 22 },
  { range: '30+', label: 'Advanced', value: 35 },
] as const;

const FOCUS_CHIPS = [
  'Studying & exams',
  'Fitness & energy',
  'Coding & building',
  'Speaking & confidence',
  'Focus & deep work',
  'Reading & learning',
  'Strategy & thinking',
  'Daily routine',
] as const;

const STRENGTH_CHIPS = [
  'Fast learner',
  'Calm under pressure',
  'Good once I start',
  'Creative thinker',
  'Detail-oriented',
  'Hard worker',
  'Good planner',
  'Quick adapter',
] as const;

const OBSTACLE_CHIPS = [
  'Phone distraction',
  'Procrastination',
  'Late sleep',
  'Low energy',
  'Skipping workouts',
  'Overthinking',
  'Weak focus',
  'Mood swings',
] as const;

const BUILD_PHRASES = [
  'Reading your answers...',
  'Picking your daily habits...',
  'Setting your starting score...',
] as const;

function parseInitialMulti(raw: string | undefined, presets: readonly string[]): {
  chips: string[];
  custom: string;
} {
  if (!raw || !raw.trim()) return { chips: [], custom: '' };
  const parts = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const presetMap = new Map(presets.map((p) => [p.toLowerCase(), p]));
  const chips: string[] = [];
  const leftovers: string[] = [];
  for (const part of parts) {
    const matched = presetMap.get(part.toLowerCase());
    if (matched && chips.length < 3 && !chips.includes(matched)) {
      chips.push(matched);
    } else if (!matched) {
      leftovers.push(part);
    }
  }
  return { chips, custom: leftovers.join(', ') };
}

function joinMulti(chips: string[], custom: string): string {
  const parts = [...chips];
  const trimmed = custom.trim();
  if (trimmed) parts.push(trimmed);
  return parts.join(', ');
}

function formatReadableTime(timeNeeded: string): string {
  const clean = timeNeeded.trim();
  if (!clean) return '5 min';
  return clean
    .replace(/\bm\b$/i, 'min')
    .replace(/\bmins\b$/i, 'min')
    .replace(/\bminutes?\b$/i, 'min');
}

export function OnboardingView({
  catalog,
  initialAnswers,
  isRerun = false,
  existingRating,
  simulatedHour = null,
  canCancel = false,
  onCancel,
  onComplete,
}: OnboardingViewProps) {
  const prefersReducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const [phase, setPhase] = useState<FlowPhase>(isRerun ? 'questions' : 'hook');
  const [step, setStep] = useState<number>(1);
  const [slideDir, setSlideDir] = useState<SlideDir>('forward');
  const [isExiting, setIsExiting] = useState(false);

  // Phase 1 Hook state
  const [hookRingActive, setHookRingActive] = useState(prefersReducedMotion);
  const [hookTickValue, setHookTickValue] = useState<number>(MYSTERY_TICKS[0]);
  const [hookSettled, setHookSettled] = useState(prefersReducedMotion);
  const hookTimersRef = useRef<number[]>([]);

  // Phase 2 Answer state (cleanly mapped to OnboardingAnswers)
  const [rhythmChoice, setRhythmChoice] = useState<string>(() => {
    const raw = initialAnswers?.selfDescription?.trim() ?? '';
    return RHYTHM_OPTIONS.includes(raw as (typeof RHYTHM_OPTIONS)[number]) ? raw : '';
  });
  const [rhythmCustomOpen, setRhythmCustomOpen] = useState<boolean>(() => {
    const raw = initialAnswers?.selfDescription?.trim() ?? '';
    return raw.length > 0 && !RHYTHM_OPTIONS.includes(raw as (typeof RHYTHM_OPTIONS)[number]);
  });
  const [rhythmCustom, setRhythmCustom] = useState<string>(() => {
    const raw = initialAnswers?.selfDescription?.trim() ?? '';
    return RHYTHM_OPTIONS.includes(raw as (typeof RHYTHM_OPTIONS)[number]) ? '' : raw;
  });

  const [pushupValue, setPushupValue] = useState<number | null>(() => {
    if (!initialAnswers) return null;
    const raw = initialAnswers.maxPushups;
    if (typeof raw !== 'number' || !Number.isFinite(raw)) return null;
    const exact = PUSHUP_OPTIONS.find((o) => o.value === raw);
    if (exact) return exact.value;
    if (raw <= 0) return 0;
    if (raw <= 5) return 3;
    if (raw <= 15) return 10;
    if (raw <= 30) return 22;
    return 35;
  });

  const initialFocus = useMemo(
    () => parseInitialMulti(initialAnswers?.hobbiesOrSkills, FOCUS_CHIPS),
    [initialAnswers?.hobbiesOrSkills]
  );
  const [focusChips, setFocusChips] = useState<string[]>(initialFocus.chips);
  const [focusCustomOpen, setFocusCustomOpen] = useState(initialFocus.custom.length > 0);
  const [focusCustom, setFocusCustom] = useState(initialFocus.custom);

  const initialStrengths = useMemo(
    () => parseInitialMulti(initialAnswers?.strengths, STRENGTH_CHIPS),
    [initialAnswers?.strengths]
  );
  const [strengthChips, setStrengthChips] = useState<string[]>(initialStrengths.chips);
  const [strengthCustomOpen, setStrengthCustomOpen] = useState(initialStrengths.custom.length > 0);
  const [strengthCustom, setStrengthCustom] = useState(initialStrengths.custom);

  const initialObstacles = useMemo(
    () => parseInitialMulti(initialAnswers?.weaknesses, OBSTACLE_CHIPS),
    [initialAnswers?.weaknesses]
  );
  const [obstacleChips, setObstacleChips] = useState<string[]>(initialObstacles.chips);
  const [obstacleCustomOpen, setObstacleCustomOpen] = useState(initialObstacles.custom.length > 0);
  const [obstacleCustom, setObstacleCustom] = useState(initialObstacles.custom);

  // Max-3 shake feedback
  const [maxHintStep, setMaxHintStep] = useState<number | null>(null);
  const [shakeChipKey, setShakeChipKey] = useState<string | null>(null);
  const maxHintTimerRef = useRef<number | null>(null);
  const autoAdvanceRef = useRef<number | null>(null);
  const transitionTimerRef = useRef<number | null>(null);

  // Phase 3 Build & Reveal state
  const [buildProgress, setBuildProgress] = useState(0);
  const [buildDisplayPct, setBuildDisplayPct] = useState(0);
  const [buildHolding, setBuildHolding] = useState(false);
  const [buildPhraseIdx, setBuildPhraseIdx] = useState(0);
  const [result, setResult] = useState<OnboardingResult | null>(null);
  const [submittedAnswers, setSubmittedAnswers] = useState<OnboardingAnswers | null>(null);
  const [rolledScore, setRolledScore] = useState(400);
  const [infoOpen, setInfoOpen] = useState(false);
  const buildTimersRef = useRef<number[]>([]);
  const mountedRef = useRef(true);

  const effectiveHour = simulatedHour ?? new Date().getHours();
  const isAfterNoon = effectiveHour >= 12;

  const catalogMap = useMemo(() => {
    const map = new Map<string, Habit>();
    for (const h of catalog) map.set(h.id, h);
    return map;
  }, [catalog]);

  // Cleanup all timers on unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      hookTimersRef.current.forEach((id) => window.clearTimeout(id));
      buildTimersRef.current.forEach((id) => window.clearTimeout(id));
      if (maxHintTimerRef.current) window.clearTimeout(maxHintTimerRef.current);
      if (autoAdvanceRef.current) window.clearTimeout(autoAdvanceRef.current);
      if (transitionTimerRef.current) window.clearTimeout(transitionTimerRef.current);
    };
  }, []);

  // Phase 1 Hook animation
  const settleHookNow = useCallback(() => {
    hookTimersRef.current.forEach((id) => window.clearTimeout(id));
    hookTimersRef.current = [];
    setHookRingActive(true);
    setHookSettled(true);
  }, []);

  useEffect(() => {
    if (phase !== 'hook' || prefersReducedMotion) return;

    const raf = window.requestAnimationFrame(() => {
      setHookRingActive(true);
    });

    const intervalMs = 900 / MYSTERY_TICKS.length;
    MYSTERY_TICKS.forEach((val, idx) => {
      const id = window.setTimeout(() => {
        setHookTickValue(val);
      }, Math.round(idx * intervalMs));
      hookTimersRef.current.push(id);
    });

    const settleId = window.setTimeout(() => {
      setHookSettled(true);
    }, 920);
    hookTimersRef.current.push(settleId);

    return () => {
      window.cancelAnimationFrame(raf);
      hookTimersRef.current.forEach((id) => window.clearTimeout(id));
      hookTimersRef.current = [];
    };
  }, [phase, prefersReducedMotion]);

  // Phase 3 score roll animation when entering reveal
  useEffect(() => {
    if (phase !== 'reveal' || !result) return;
    const targetScore =
      isRerun && typeof existingRating === 'number'
        ? Math.round(existingRating)
        : Math.round(result.startingElo);
    const startScore =
      targetScore > 650 ? 400 : Math.max(200, targetScore - 250);

    if (prefersReducedMotion) {
      setRolledScore(targetScore);
      return;
    }

    setRolledScore(startScore);
    const duration = 650;
    let startTime: number | null = null;
    let rafId = 0;

    const stepFrame = (now: number) => {
      if (startTime === null) startTime = now;
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setRolledScore(Math.round(startScore + (targetScore - startScore) * eased));
      if (t < 1) {
        rafId = window.requestAnimationFrame(stepFrame);
      }
    };

    rafId = window.requestAnimationFrame(stepFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [phase, result, isRerun, existingRating, prefersReducedMotion]);

  // Phase 3 smooth numeric % counter synchronized with ring stroke
  useEffect(() => {
    if (phase !== 'building') return;
    if (prefersReducedMotion) {
      setBuildDisplayPct(buildProgress);
      return;
    }

    const startPct = buildDisplayPct;
    const endPct = buildProgress;
    if (startPct === endPct) return;
    const duration = endPct === 100 ? 200 : 1800;
    let startTime: number | null = null;
    let rafId = 0;

    const frame = (now: number) => {
      if (startTime === null) startTime = now;
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setBuildDisplayPct(Math.round(startPct + (endPct - startPct) * eased));
      if (t < 1) {
        rafId = window.requestAnimationFrame(frame);
      }
    };
    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, buildProgress, prefersReducedMotion]);

  const navigateStep = useCallback((nextStep: number, dir: SlideDir) => {
    if (autoAdvanceRef.current) {
      window.clearTimeout(autoAdvanceRef.current);
      autoAdvanceRef.current = null;
    }
    if (transitionTimerRef.current) {
      window.clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = null;
    }
    setSlideDir(dir);
    setMaxHintStep(null);
    setShakeChipKey(null);
    setIsExiting(true);
    transitionTimerRef.current = window.setTimeout(() => {
      setStep(nextStep);
      setIsExiting(false);
    }, 150);
  }, []);

  const handleRhythmPresetTap = (option: string) => {
    setRhythmChoice(option);
    if (autoAdvanceRef.current) window.clearTimeout(autoAdvanceRef.current);
    // Pause auto-advance if custom input is expanded
    if (!rhythmCustomOpen) {
      autoAdvanceRef.current = window.setTimeout(() => {
        navigateStep(2, 'forward');
      }, 400);
    }
  };

  const handleRhythmCustomChange = (val: string) => {
    setRhythmCustom(val);
    if (autoAdvanceRef.current) {
      window.clearTimeout(autoAdvanceRef.current);
      autoAdvanceRef.current = null;
    }
    if (val.trim().length > 0 && rhythmChoice) {
      setRhythmChoice('');
    }
  };

  const handlePushupTap = (value: number) => {
    setPushupValue(value);
    if (autoAdvanceRef.current) window.clearTimeout(autoAdvanceRef.current);
    autoAdvanceRef.current = window.setTimeout(() => {
      navigateStep(3, 'forward');
    }, 400);
  };

  const toggleMultiChip = (
    stepNum: number,
    chip: string,
    setSelected: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    setSelected((prev) => {
      if (prev.includes(chip)) {
        if (maxHintStep === stepNum) setMaxHintStep(null);
        return prev.filter((item) => item !== chip);
      }
      if (prev.length >= 3) {
        setMaxHintStep(stepNum);
        setShakeChipKey(`${stepNum}:${chip}:${Date.now()}`);
        if (maxHintTimerRef.current) window.clearTimeout(maxHintTimerRef.current);
        maxHintTimerRef.current = window.setTimeout(() => {
          setMaxHintStep((cur) => (cur === stepNum ? null : cur));
        }, 1800);
        return prev;
      }
      return [...prev, chip];
    });
  };

  const handleSkipStep = (stepNum: number) => {
    if (stepNum === 3) {
      setFocusChips([]);
      setFocusCustom('');
      navigateStep(4, 'forward');
    } else if (stepNum === 4) {
      setStrengthChips([]);
      setStrengthCustom('');
      navigateStep(5, 'forward');
    }
  };

  const handleInputFocus = (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    window.setTimeout(() => {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 180);
  };

  const startBuildPhase = async () => {
    if (autoAdvanceRef.current) window.clearTimeout(autoAdvanceRef.current);
    buildTimersRef.current.forEach((id) => window.clearTimeout(id));
    buildTimersRef.current = [];

    const answers: OnboardingAnswers = {
      selfDescription: (rhythmCustom.trim() || rhythmChoice).trim(),
      maxPushups: pushupValue ?? 0,
      hobbiesOrSkills: joinMulti(focusChips, focusCustom),
      strengths: joinMulti(strengthChips, strengthCustom),
      weaknesses: joinMulti(obstacleChips, obstacleCustom),
    };

    setSubmittedAnswers(answers);
    setBuildProgress(0);
    setBuildDisplayPct(0);
    setBuildHolding(false);
    setBuildPhraseIdx(0);
    setInfoOpen(false);
    setPhase('building');

    const minWaitMs = prefersReducedMotion ? 150 : 1800;

    // Kick off ring fill smoothly to 85% over 1.8s
    window.requestAnimationFrame(() => {
      if (mountedRef.current) setBuildProgress(85);
    });

    if (!prefersReducedMotion) {
      buildTimersRef.current.push(
        window.setTimeout(() => mountedRef.current && setBuildPhraseIdx(1), 600),
        window.setTimeout(() => mountedRef.current && setBuildPhraseIdx(2), 1200)
      );
    }

    let apiDone = false;
    const minDone = new Promise<void>((resolve) => {
      const id = window.setTimeout(() => {
        if (!apiDone && mountedRef.current) {
          setBuildHolding(true);
        }
        resolve();
      }, minWaitMs);
      buildTimersRef.current.push(id);
    });

    let builtResult: OnboardingResult;
    try {
      const apiPromise = calibrateWithAiOnboarding(answers, catalog, effectiveHour).then((res) => {
        apiDone = true;
        return res;
      });
      [builtResult] = await Promise.all([apiPromise, minDone]);
    } catch {
      apiDone = true;
      await minDone;
      builtResult = runLocalFallbackOnboarding(answers, catalog, 'Calibration request failed', effectiveHour);
    }
    if (!mountedRef.current) return;

    setBuildHolding(false);
    setBuildProgress(100);
    setResult(builtResult);

    const revealTimer = window.setTimeout(() => {
      if (mountedRef.current) setPhase('reveal');
    }, prefersReducedMotion ? 60 : 220);
    buildTimersRef.current.push(revealTimer);
  };

  // --- PHASE 1: MYSTERY RATING HOOK ---
  if (phase === 'hook') {
    const ringSize = 164;
    const strokeW = 3;
    const radius = (ringSize - strokeW * 2) / 2;
    const circumference = 2 * Math.PI * radius;

    return (
      <main
        onClick={() => {
          if (!hookSettled) settleHookNow();
        }}
        className="min-h-[100dvh] w-full obsidian-canvas text-[var(--ink)] px-6 py-10 flex flex-col items-center justify-center relative overflow-hidden select-none cursor-pointer"
      >
        <div className="w-full max-w-sm flex flex-col items-center text-center relative z-[1]">
          <div className="relative w-[164px] h-[164px] flex items-center justify-center mb-9">
            <svg
              width={ringSize}
              height={ringSize}
              viewBox={`0 0 ${ringSize} ${ringSize}`}
              fill="none"
              aria-hidden="true"
              className="block"
            >
              <circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={radius}
                stroke="var(--ring-track)"
                strokeWidth={strokeW}
              />
              <circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={radius}
                stroke="var(--ink)"
                strokeWidth={strokeW}
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={hookRingActive ? 0 : circumference}
                transform={`rotate(-90 ${ringSize / 2} ${ringSize / 2})`}
                style={{
                  transition: prefersReducedMotion
                    ? 'none'
                    : 'stroke-dashoffset 550ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              />
            </svg>

            <div className="absolute inset-0 flex items-center justify-center">
              {hookSettled ? (
                <span
                  data-testid="hook-question-mark"
                  className="num text-[64px] font-semibold tracking-[-0.04em] text-[var(--ink)] leading-none animate-ob-pop"
                >
                  ?
                </span>
              ) : (
                <span className="num text-[42px] font-semibold tracking-[-0.03em] text-[var(--ink)] leading-none">
                  {hookTickValue}
                </span>
              )}
            </div>
          </div>

          <div
            className={`space-y-3 w-full ${
              hookSettled ? 'animate-ob-up opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          >
            <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-[-0.025em] text-[var(--ink)] leading-tight [text-wrap:balance]">
              Where do you actually stand?
            </h1>
            <p className="text-[15px] text-[var(--ink-secondary)]">
              5 quick taps. Zero typing needed.
            </p>
          </div>

          <div
            className={`w-full pt-8 ${
              hookSettled ? 'animate-ob-up opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          >
            <button
              type="button"
              data-testid="hook-start-btn"
              onClick={(e) => {
                e.stopPropagation();
                settleHookNow();
                setSlideDir('forward');
                setStep(1);
                setPhase('questions');
              }}
              className="w-full min-h-[50px] px-6 py-3 rounded-xl calm-btn-primary text-[15px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              Find out
              <ArrowRight className="w-4 h-4" strokeWidth={2.3} />
            </button>
          </div>
        </div>
      </main>
    );
  }

  // --- PHASE 3A: SMART BUILD SCREEN ---
  if (phase === 'building') {
    const ringSize = 152;
    const strokeW = 3.5;
    const radius = (ringSize - strokeW * 2) / 2;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference * (1 - buildProgress / 100);
    const transitionMs = buildProgress === 100 ? 200 : 1800;

    return (
      <main className="min-h-[100dvh] w-full obsidian-canvas text-[var(--ink)] px-6 py-10 flex flex-col items-center justify-center text-center">
        <div className="relative w-[152px] h-[152px] flex items-center justify-center mb-8">
          <svg
            width={ringSize}
            height={ringSize}
            viewBox={`0 0 ${ringSize} ${ringSize}`}
            fill="none"
            aria-hidden="true"
            className="block"
          >
            <circle
              cx={ringSize / 2}
              cy={ringSize / 2}
              r={radius}
              stroke="var(--ring-track)"
              strokeWidth={strokeW}
            />
            <circle
              cx={ringSize / 2}
              cy={ringSize / 2}
              r={radius}
              stroke="var(--sage)"
              strokeWidth={strokeW}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={offset}
              transform={`rotate(-90 ${ringSize / 2} ${ringSize / 2})`}
              className={buildHolding ? 'animate-ob-ring-pulse' : ''}
              style={{
                transition: prefersReducedMotion
                  ? 'none'
                  : `stroke-dashoffset ${transitionMs}ms cubic-bezier(0.22, 1, 0.36, 1)`,
              }}
            />
          </svg>
          <span className="num absolute text-[22px] font-semibold text-[var(--ink)]">
            {buildDisplayPct}%
          </span>
        </div>

        <p
          key={buildPhraseIdx}
          data-testid="build-status-phrase"
          className="text-[15px] font-medium text-[var(--ink-secondary)] animate-ob-up"
        >
          {BUILD_PHRASES[buildPhraseIdx]}
        </p>
      </main>
    );
  }

  // --- PHASE 3B: SCORE REVEAL SCREEN ---
  if (phase === 'reveal' && result && submittedAnswers) {
    const selectedHabits = result.selectedHabitIds
      .map((id) => catalogMap.get(id))
      .filter((h): h is Habit => Boolean(h));

    const finalScore =
      isRerun && typeof existingRating === 'number'
        ? Math.round(existingRating)
        : Math.round(result.startingElo);

    return (
      <main className="min-h-[100dvh] w-full obsidian-canvas text-[var(--ink)] px-5 py-8 sm:py-12 flex flex-col items-center justify-center">
        <div className="w-full max-w-lg flex flex-col gap-6 animate-ob-up">
          <div className="text-center space-y-2.5 pt-2">
            <p className="text-[13px] font-medium text-[var(--ink-secondary)]">
              {isRerun ? 'Your current rating' : 'Your starting rating'}
            </p>

            <div className="inline-flex items-center justify-center gap-2">
              <h1
                data-testid="reveal-score"
                className="num text-[60px] sm:text-[68px] font-semibold tracking-[-0.04em] text-[var(--ink)] leading-none"
              >
                {rolledScore}
                {isRerun ? '' : '?'}
              </h1>
              {!isRerun && (
                <button
                  type="button"
                  aria-label="What does the question mark mean?"
                  aria-expanded={infoOpen}
                  onClick={() => setInfoOpen((prev) => !prev)}
                  className="w-7 h-7 rounded-full border border-[var(--border-strong)] bg-[var(--elevated)] hover:bg-[var(--surface-hover)] text-[13px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink)] flex items-center justify-center active:scale-[0.95] transition-ui cursor-pointer self-start mt-1"
                >
                  ?
                </button>
              )}
            </div>

            {!isRerun && infoOpen && (
              <p className="text-[12px] text-[var(--sage)] animate-ob-up">
                Still adjusting during your first week.
              </p>
            )}

            <p
              data-testid="reveal-focus-line"
              className="text-[15px] text-[var(--ink-secondary)] max-w-[36ch] mx-auto leading-snug pt-1"
            >
              {result.primaryBottleneck}
            </p>
          </div>

          <section className="obsidian-card rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
              <h2 className="text-[13px] font-semibold text-[var(--ink)]">
                Your daily habits
              </h2>
              <span className="num text-[12px] text-[var(--ink-muted)]">
                {selectedHabits.length} picked
              </span>
            </div>

            <ul className="divide-y divide-[var(--border-subtle)]">
              {selectedHabits.map((h) => {
                const tomorrowMorning = isAfterNoon && h.timeWindow === 'morning';
                const windowLabel = tomorrowMorning
                  ? 'Tomorrow morning'
                  : h.timeWindow === 'morning'
                  ? 'Morning'
                  : h.timeWindow === 'evening'
                  ? 'Evening'
                  : 'Anytime';
                const WindowIcon =
                  h.timeWindow === 'morning'
                    ? Sun
                    : h.timeWindow === 'evening'
                    ? Moon
                    : Clock;
                const windowClasses = tomorrowMorning
                  ? 'bg-[var(--elevated)] text-[var(--ink-secondary)] border-[var(--border)]'
                  : h.timeWindow === 'morning'
                  ? 'bg-[var(--amber-soft)] text-[var(--amber)] border-[var(--amber-border)]'
                  : h.timeWindow === 'evening'
                  ? 'bg-[var(--slate-soft)] text-[var(--slate)] border-[var(--slate-border)]'
                  : 'bg-[var(--elevated)] text-[var(--ink-secondary)] border-[var(--border)]';

                return (
                  <li
                    key={h.id}
                    data-testid="reveal-habit-row"
                    data-window={h.timeWindow}
                    className={`px-4 py-3.5 flex items-center gap-3 ${
                      tomorrowMorning ? 'opacity-65' : ''
                    }`}
                  >
                    <PillarBadge pillar={h.pillar} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-semibold text-[var(--ink)] leading-snug">
                        {h.name}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <span className="text-[12px] text-[var(--ink-secondary)]">
                          {(() => {
                            const txt = formatReadableTime(h.timeNeeded);
                            const m = txt.match(/^(\d+)\s*(.*)$/);
                            return m ? (
                              <>
                                <span className="num">{m[1]}</span> {m[2]}
                              </>
                            ) : (
                              txt
                            );
                          })()}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-medium leading-none whitespace-nowrap ${windowClasses}`}
                        >
                          <WindowIcon className="w-3 h-3 shrink-0" strokeWidth={2} aria-hidden="true" />
                          {windowLabel}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <div className="space-y-3 pt-1">
            <button
              type="button"
              data-testid="reveal-begin-btn"
              onClick={() => onComplete({ ...result, startingElo: isRerun ? finalScore : result.startingElo }, submittedAnswers)}
              className="w-full min-h-[50px] px-6 py-3 rounded-xl calm-btn-primary text-[15px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              {isRerun ? 'Save new plan' : "Let's begin"}
              <ArrowRight className="w-4 h-4" strokeWidth={2.3} />
            </button>

            <p className="text-[12px] text-[var(--ink-muted)] text-center">
              {isRerun
                ? 'Your streak, Honor, and Saves stay intact.'
                : 'No pressure on day one.'}
            </p>
          </div>
        </div>
      </main>
    );
  }

  // --- PHASE 2: SLIDING 1-QUESTION-AT-A-TIME FLOW ---
  const stepAnimClass = isExiting
    ? slideDir === 'forward'
      ? 'animate-ob-out-forward'
      : 'animate-ob-out-back'
    : slideDir === 'forward'
    ? 'animate-ob-in-forward'
    : 'animate-ob-in-back';

  const canProceedStep1 = Boolean(rhythmCustom.trim() || rhythmChoice);
  const canProceedStep5 = obstacleChips.length > 0 || obstacleCustom.trim().length > 0;

  return (
    <main className="min-h-[100dvh] w-full obsidian-canvas text-[var(--ink)] flex flex-col">
      <header className="sticky top-0 z-20 mobile-bar-surface border-b border-[var(--border-subtle)] px-4 sm:px-6 pt-4 pb-3">
        <div className="mx-auto w-full max-w-lg flex items-center gap-3">
          <div className="w-10 h-10 flex items-center justify-center shrink-0">
            {step > 1 ? (
              <button
                type="button"
                aria-label="Go back"
                onClick={() => navigateStep(step - 1, 'back')}
                className="w-10 h-10 rounded-xl flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--elevated)] active:scale-[0.95] transition-ui cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" strokeWidth={2.1} />
              </button>
            ) : canCancel && onCancel ? (
              <button
                type="button"
                aria-label="Cancel setup"
                onClick={onCancel}
                className="w-10 h-10 rounded-xl flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--elevated)] active:scale-[0.95] transition-ui cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" strokeWidth={2.1} />
              </button>
            ) : null}
          </div>

          <div
            className="flex-1 h-1 rounded-full bg-[var(--ring-track)] overflow-hidden"
            aria-hidden="true"
          >
            <div
              className="h-full w-full bg-[var(--ink)] rounded-full origin-left"
              style={{
                transform: `scaleX(${step / 5})`,
                transition: prefersReducedMotion
                  ? 'none'
                  : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            />
          </div>

          <span className="num w-10 text-right text-[12px] font-medium text-[var(--ink-secondary)] shrink-0">
            {step}/5
          </span>
        </div>
      </header>

      <div className="flex-1 px-5 pt-5 pb-8 flex flex-col justify-between mx-auto w-full max-w-lg">
        <div key={step} className={`flex-1 flex flex-col ${stepAnimClass}`}>
          {step === 1 && (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <h1 className="text-[24px] sm:text-[26px] font-semibold tracking-[-0.025em] text-[var(--ink)] leading-tight">
                  Which describes your days best?
                </h1>
                <p className="text-[14px] text-[var(--ink-secondary)]">
                  Pick the closest fit.
                </p>
              </div>

              <div className="space-y-2.5" role="radiogroup" aria-label="Daily rhythm">
                {RHYTHM_OPTIONS.map((option) => {
                  const selected = rhythmChoice === option && !rhythmCustom.trim();
                  return (
                    <button
                      key={option}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => handleRhythmPresetTap(option)}
                      className={`w-full min-h-[54px] px-4 py-3.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-ui active:scale-[0.98] cursor-pointer ${
                        selected
                          ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--ink)]'
                          : 'bg-[var(--surface)] border-[var(--border)] text-[var(--ink-secondary)] hover:bg-[var(--elevated)] hover:text-[var(--ink)]'
                      }`}
                    >
                      <span className="text-[15px] font-medium leading-snug">{option}</span>
                      <span
                        aria-hidden="true"
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors duration-150 ${
                          selected
                            ? 'bg-[var(--sage)] border-[var(--sage)] text-[var(--ink-on-accent)]'
                            : 'border-[var(--border-strong)] bg-transparent'
                        }`}
                      >
                        {selected && <Check className="w-3 h-3" strokeWidth={3} />}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    if (autoAdvanceRef.current) {
                      window.clearTimeout(autoAdvanceRef.current);
                      autoAdvanceRef.current = null;
                    }
                    setRhythmCustomOpen((prev) => !prev);
                  }}
                  className="text-[13px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] py-1.5 cursor-pointer"
                >
                  {rhythmCustomOpen ? 'Hide custom answer' : 'Type my own'}
                </button>

                <div className="ob-expand-grid" data-open={rhythmCustomOpen}>
                  <div className="ob-expand-inner">
                    <textarea
                      rows={2}
                      value={rhythmCustom}
                      aria-label="Describe a normal day in your own words"
                      onFocus={handleInputFocus}
                      onChange={(e) => handleRhythmCustomChange(e.target.value)}
                      placeholder="Describe a normal day in a few words..."
                      className="calm-input w-full mt-1 rounded-xl px-4 py-3 text-[14px] resize-none"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <h1 className="text-[24px] sm:text-[26px] font-semibold tracking-[-0.025em] text-[var(--ink)] leading-tight">
                  Max pushups in one set?
                </h1>
                <p className="text-[14px] text-[var(--ink-secondary)]">
                  Only tunes physical tasks. Nobody sees this.
                </p>
              </div>

              <div
                className="grid grid-cols-2 gap-2.5"
                role="radiogroup"
                aria-label="Max pushups in one set"
              >
                {PUSHUP_OPTIONS.map((opt, idx) => {
                  const selected = pushupValue === opt.value;
                  const isLastOdd = idx === PUSHUP_OPTIONS.length - 1;
                  return (
                    <button
                      key={opt.range}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => handlePushupTap(opt.value)}
                      className={`min-h-[82px] px-4 py-3.5 rounded-xl border text-left flex flex-col justify-between transition-ui active:scale-[0.97] cursor-pointer ${
                        isLastOdd ? 'col-span-2 flex-row items-center' : ''
                      } ${
                        selected
                          ? 'bg-[var(--sage-soft)] border-[var(--sage-border)]'
                          : 'bg-[var(--surface)] border-[var(--border)] hover:bg-[var(--elevated)]'
                      }`}
                    >
                      <div>
                        <span className="num block text-[24px] font-semibold tracking-[-0.02em] text-[var(--ink)] leading-none">
                          {opt.range}
                        </span>
                        <span className="block text-[13px] text-[var(--ink-secondary)] mt-1.5">
                          {opt.label}
                        </span>
                      </div>
                      {isLastOdd && (
                        <span
                          aria-hidden="true"
                          className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors duration-150 ${
                            selected
                              ? 'bg-[var(--sage)] border-[var(--sage)] text-[var(--ink-on-accent)]'
                              : 'border-[var(--border-strong)]'
                          }`}
                        >
                          {selected && <Check className="w-3 h-3" strokeWidth={3} />}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <h1 className="text-[24px] sm:text-[26px] font-semibold tracking-[-0.025em] text-[var(--ink)] leading-tight">
                  What are you focused on right now?
                </h1>
                <div className="flex items-center justify-between gap-2 min-h-[20px]">
                  <p className="text-[14px] text-[var(--ink-secondary)]">Pick up to 3.</p>
                  {maxHintStep === 3 && (
                    <span
                      data-testid="max-picked-hint"
                      className="text-[12px] font-medium text-[var(--amber)] animate-ob-up"
                    >
                      Max 3 picked
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                {FOCUS_CHIPS.map((chip) => {
                  const selected = focusChips.includes(chip);
                  const isShaking = shakeChipKey?.startsWith(`3:${chip}:`);
                  return (
                    <button
                      key={isShaking ? shakeChipKey : chip}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleMultiChip(3, chip, setFocusChips)}
                      className={`min-h-[46px] px-4 py-2.5 rounded-xl border text-[14px] font-medium inline-flex items-center gap-1.5 transition-ui active:scale-[0.97] cursor-pointer ${
                        selected
                          ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--sage)]'
                          : 'bg-[var(--surface)] border-[var(--border)] text-[var(--ink-secondary)] hover:bg-[var(--elevated)] hover:text-[var(--ink)]'
                      } ${isShaking ? 'animate-ob-shake' : ''}`}
                    >
                      {selected && <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />}
                      {chip}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setFocusCustomOpen((prev) => !prev)}
                  className="text-[13px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] py-1.5 cursor-pointer"
                >
                  {focusCustomOpen ? 'Hide custom focus' : '+ Add your own'}
                </button>
                <div className="ob-expand-grid" data-open={focusCustomOpen}>
                  <div className="ob-expand-inner">
                    <input
                      type="text"
                      value={focusCustom}
                      aria-label="Custom focus area"
                      onFocus={handleInputFocus}
                      onChange={(e) => setFocusCustom(e.target.value)}
                      placeholder="e.g. Learning guitar, writing"
                      className="calm-input w-full min-h-[48px] mt-1 rounded-xl px-4 py-3 text-[14px]"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <h1 className="text-[24px] sm:text-[26px] font-semibold tracking-[-0.025em] text-[var(--ink)] leading-tight">
                  What are you already good at?
                </h1>
                <div className="flex items-center justify-between gap-2 min-h-[20px]">
                  <p className="text-[14px] text-[var(--ink-secondary)]">Pick up to 3.</p>
                  {maxHintStep === 4 && (
                    <span
                      data-testid="max-picked-hint"
                      className="text-[12px] font-medium text-[var(--amber)] animate-ob-up"
                    >
                      Max 3 picked
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                {STRENGTH_CHIPS.map((chip) => {
                  const selected = strengthChips.includes(chip);
                  const isShaking = shakeChipKey?.startsWith(`4:${chip}:`);
                  return (
                    <button
                      key={isShaking ? shakeChipKey : chip}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleMultiChip(4, chip, setStrengthChips)}
                      className={`min-h-[46px] px-4 py-2.5 rounded-xl border text-[14px] font-medium inline-flex items-center gap-1.5 transition-ui active:scale-[0.97] cursor-pointer ${
                        selected
                          ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--sage)]'
                          : 'bg-[var(--surface)] border-[var(--border)] text-[var(--ink-secondary)] hover:bg-[var(--elevated)] hover:text-[var(--ink)]'
                      } ${isShaking ? 'animate-ob-shake' : ''}`}
                    >
                      {selected && <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />}
                      {chip}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setStrengthCustomOpen((prev) => !prev)}
                  className="text-[13px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] py-1.5 cursor-pointer"
                >
                  {strengthCustomOpen ? 'Hide custom strength' : '+ Add your own'}
                </button>
                <div className="ob-expand-grid" data-open={strengthCustomOpen}>
                  <div className="ob-expand-inner">
                    <input
                      type="text"
                      value={strengthCustom}
                      aria-label="Custom strength"
                      onFocus={handleInputFocus}
                      onChange={(e) => setStrengthCustom(e.target.value)}
                      placeholder="e.g. Stay calm, bounce back fast"
                      className="calm-input w-full min-h-[48px] mt-1 rounded-xl px-4 py-3 text-[14px]"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <h1 className="text-[24px] sm:text-[26px] font-semibold tracking-[-0.025em] text-[var(--ink)] leading-tight">
                  What holds you back most?
                </h1>
                <div className="flex items-center justify-between gap-2 min-h-[20px]">
                  <p className="text-[14px] text-[var(--ink-secondary)]">
                    Pick up to 3 so we target the real issue.
                  </p>
                  {maxHintStep === 5 && (
                    <span
                      data-testid="max-picked-hint"
                      className="text-[12px] font-medium text-[var(--amber)] shrink-0 animate-ob-up"
                    >
                      Max 3 picked
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                {OBSTACLE_CHIPS.map((chip) => {
                  const selected = obstacleChips.includes(chip);
                  const isShaking = shakeChipKey?.startsWith(`5:${chip}:`);
                  return (
                    <button
                      key={isShaking ? shakeChipKey : chip}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleMultiChip(5, chip, setObstacleChips)}
                      className={`min-h-[46px] px-4 py-2.5 rounded-xl border text-[14px] font-medium inline-flex items-center gap-1.5 transition-ui active:scale-[0.97] cursor-pointer ${
                        selected
                          ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--sage)]'
                          : 'bg-[var(--surface)] border-[var(--border)] text-[var(--ink-secondary)] hover:bg-[var(--elevated)] hover:text-[var(--ink)]'
                      } ${isShaking ? 'animate-ob-shake' : ''}`}
                    >
                      {selected && <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />}
                      {chip}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setObstacleCustomOpen((prev) => !prev)}
                  className="text-[13px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] py-1.5 cursor-pointer"
                >
                  {obstacleCustomOpen ? 'Hide custom answer' : '+ Add your own'}
                </button>
                <div className="ob-expand-grid" data-open={obstacleCustomOpen}>
                  <div className="ob-expand-inner">
                    <input
                      type="text"
                      value={obstacleCustom}
                      aria-label="Custom obstacle holding you back"
                      onFocus={handleInputFocus}
                      onChange={(e) => setObstacleCustom(e.target.value)}
                      placeholder="e.g. Late gaming, skipping lunch"
                      className="calm-input w-full min-h-[48px] mt-1 rounded-xl px-4 py-3 text-[14px]"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <footer className="sticky bottom-0 pt-5 pb-safe bg-[var(--canvas)]">
          {step === 1 && rhythmCustomOpen && (
            <button
              type="button"
              disabled={!canProceedStep1}
              onClick={() => navigateStep(2, 'forward')}
              className="w-full min-h-[50px] px-6 py-3 rounded-xl calm-btn-primary disabled:opacity-40 disabled:cursor-not-allowed text-[15px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              Next
              <ArrowRight className="w-4 h-4" strokeWidth={2.3} />
            </button>
          )}

          {step === 3 && (
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => navigateStep(4, 'forward')}
                className="w-full min-h-[50px] px-6 py-3 rounded-xl calm-btn-primary text-[15px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                Next
                <ArrowRight className="w-4 h-4" strokeWidth={2.3} />
              </button>
              <button
                type="button"
                data-testid="skip-step-btn"
                onClick={() => handleSkipStep(3)}
                className="w-full min-h-[44px] text-[14px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-colors duration-150 cursor-pointer"
              >
                Skip
              </button>
            </div>
          )}

          {step === 4 && (
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => navigateStep(5, 'forward')}
                className="w-full min-h-[50px] px-6 py-3 rounded-xl calm-btn-primary text-[15px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                Next
                <ArrowRight className="w-4 h-4" strokeWidth={2.3} />
              </button>
              <button
                type="button"
                data-testid="skip-step-btn"
                onClick={() => handleSkipStep(4)}
                className="w-full min-h-[44px] text-[14px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-colors duration-150 cursor-pointer"
              >
                Skip
              </button>
            </div>
          )}

          {step === 5 && (
            <button
              type="button"
              data-testid="build-plan-btn"
              disabled={!canProceedStep5}
              onClick={startBuildPhase}
              className="w-full min-h-[50px] px-6 py-3 rounded-xl calm-btn-primary disabled:opacity-40 disabled:cursor-not-allowed text-[15px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              Build my plan
              <ArrowRight className="w-4 h-4" strokeWidth={2.3} />
            </button>
          )}
        </footer>
      </div>
    </main>
  );
}
