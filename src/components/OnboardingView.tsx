import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { runLocalFallbackOnboarding } from '../services/aiOnboarding';
import type { AuthRole } from '../services/permissions';
import type { Habit, OnboardingAnswers, OnboardingResult } from '../types';
import { BrandMark } from './habitVisuals';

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

const GOAL_OPTIONS = [
  {
    id: 'study',
    title: 'Study better & focus',
    subtitle: 'Finish school or exam work without getting distracted.',
    focusValue: 'Studying & exams, Focus & deep work',
  },
  {
    id: 'quit_habits',
    title: 'Quit scrolling & bad habits',
    subtitle: 'Stop wasting hours on Reels, Shorts, or late-night phone use.',
    focusValue: 'Focus & deep work, Daily routine',
  },
  {
    id: 'routine',
    title: 'Build a daily routine',
    subtitle: 'Wake up on time, stay consistent, and keep promises to yourself.',
    focusValue: 'Daily routine, Reading & learning',
  },
  {
    id: 'fitness',
    title: 'Boost energy & fitness',
    subtitle: 'Move your body daily, sleep better, and feel sharper.',
    focusValue: 'Fitness & energy, Daily routine',
  },
] as const;

const DISTRACTION_OPTIONS = [
  'Instagram Reels',
  'YouTube Shorts',
  'Mobile Games',
  'Procrastination',
  'Late-night phone',
  'Low energy',
] as const;

const PACE_OPTIONS = [
  {
    count: 3,
    title: 'Easy Start (3 habits/day)',
    subtitle: 'Best if you want quick wins and zero overwhelm.',
  },
  {
    count: 4,
    title: 'Steady Path (4 habits/day)',
    subtitle: 'Balanced mix of focus, health, and discipline.',
  },
  {
    count: 5,
    title: 'Challenge Mode (5 habits/day)',
    subtitle: 'For when you are ready to push harder.',
  },
] as const;

export function OnboardingView({
  catalog,
  simulatedHour = null,
  canCancel = false,
  onCancel,
  onComplete,
}: OnboardingViewProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedGoal, setSelectedGoal] = useState<string>(GOAL_OPTIONS[0].id);
  const [distractions, setDistractions] = useState<string[]>(['Instagram Reels']);
  const [dailyPace, setDailyPace] = useState<number>(3);

  const toggleDistraction = (item: string) => {
    setDistractions((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item].slice(0, 3)
    );
  };

  const handleFinish = () => {
    const goalObj = GOAL_OPTIONS.find((g) => g.id === selectedGoal) ?? GOAL_OPTIONS[0];
    const answers: OnboardingAnswers = {
      selfDescription: goalObj.title,
      maxPushups: selectedGoal === 'fitness' ? 10 : 5,
      hobbiesOrSkills: goalObj.focusValue,
      strengths: 'Ready to improve',
      weaknesses: distractions.length > 0 ? distractions.join(', ') : 'Phone distraction',
    };

    const localHour =
      typeof simulatedHour === 'number' && Number.isFinite(simulatedHour)
        ? Math.floor(simulatedHour)
        : new Date().getHours();

    const baseResult = runLocalFallbackOnboarding(answers, catalog, undefined, localHour);
    const trimmedIds = baseResult.selectedHabitIds.slice(0, dailyPace);

    const finalResult: OnboardingResult = {
      ...baseResult,
      selectedHabitIds: trimmedIds.length >= 3 ? trimmedIds : baseResult.selectedHabitIds.slice(0, 3),
      primaryBottleneck: goalObj.subtitle,
      culprits: distractions,
    };

    onComplete(finalResult, answers);
  };

  return (
    <div className="min-h-[100dvh] obsidian-canvas text-[var(--ink)] flex flex-col">
      <header className="h-14 px-4 sm:px-6 border-b border-[var(--border)] desktop-header-surface flex items-center justify-between">
        <div className="flex items-center gap-2">
          <BrandMark size={22} />
          <span className="text-[15px] font-semibold text-[var(--ink)]">EloHabit</span>
        </div>
        {canCancel && onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="text-[13px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
          >
            Cancel
          </button>
        ) : (
          <span className="text-[12px] font-medium text-[var(--ink-muted)] num">
            Step {step} of 3
          </span>
        )}
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-lg space-y-6 animate-panel-in">
          {/* Progress indicator */}
          <div className="grid grid-cols-3 gap-2">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className={`h-1.5 rounded-full transition-ui ${
                  n <= step ? 'bg-[var(--sage)]' : 'bg-[var(--elevated)]'
                }`}
              />
            ))}
          </div>

          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h1 className="text-[24px] sm:text-[26px] font-semibold text-[var(--ink)]">
                  What is your main goal right now?
                </h1>
                <p className="text-[13.5px] text-[var(--ink-secondary)] mt-1">
                  Pick one focus so we can build a simple daily path for you.
                </p>
              </div>

              <div className="space-y-2.5">
                {GOAL_OPTIONS.map((goal) => {
                  const active = selectedGoal === goal.id;
                  return (
                    <button
                      key={goal.id}
                      type="button"
                      onClick={() => setSelectedGoal(goal.id)}
                      className={`w-full text-left rounded-2xl p-4 border transition-ui cursor-pointer flex items-center justify-between gap-3 ${
                        active
                          ? 'bg-[var(--surface)] border-[var(--sage)] ring-1 ring-[var(--sage)]'
                          : 'calm-card hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div>
                        <p className="text-[14.5px] font-semibold text-[var(--ink)]">{goal.title}</p>
                        <p className="text-[12.5px] text-[var(--ink-secondary)] mt-0.5">
                          {goal.subtitle}
                        </p>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border ${
                          active
                            ? 'bg-[var(--sage)] border-[var(--sage)] text-[var(--ink-on-accent)]'
                            : 'border-[var(--border-strong)]'
                        }`}
                      >
                        {active && <Check className="w-3 h-3" strokeWidth={2.5} />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h1 className="text-[24px] sm:text-[26px] font-semibold text-[var(--ink)]">
                  What distracts you the most?
                </h1>
                <p className="text-[13.5px] text-[var(--ink-secondary)] mt-1">
                  Pick up to 3. We will help you break these loops with Urge SOS.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {DISTRACTION_OPTIONS.map((item) => {
                  const active = distractions.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => toggleDistraction(item)}
                      className={`min-h-[48px] px-3.5 py-2.5 rounded-xl border text-[13.5px] font-medium text-left flex items-center justify-between gap-2 transition-ui cursor-pointer ${
                        active
                          ? 'bg-[var(--terracotta-soft)] border-[var(--terracotta-border)] text-[var(--terracotta-strong)]'
                          : 'calm-card text-[var(--ink)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <span className="truncate">{item}</span>
                      {active && <Check className="w-4 h-4 shrink-0" strokeWidth={2.3} />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div>
                <h1 className="text-[24px] sm:text-[26px] font-semibold text-[var(--ink)]">
                  Choose your daily pace
                </h1>
                <p className="text-[13.5px] text-[var(--ink-secondary)] mt-1">
                  Start small so you actually finish every day. You can change this anytime.
                </p>
              </div>

              <div className="space-y-2.5">
                {PACE_OPTIONS.map((opt) => {
                  const active = dailyPace === opt.count;
                  return (
                    <button
                      key={opt.count}
                      type="button"
                      onClick={() => setDailyPace(opt.count)}
                      className={`w-full text-left rounded-2xl p-4 border transition-ui cursor-pointer flex items-center justify-between gap-3 ${
                        active
                          ? 'bg-[var(--surface)] border-[var(--sage)] ring-1 ring-[var(--sage)]'
                          : 'calm-card hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div>
                        <p className="text-[14.5px] font-semibold text-[var(--ink)]">{opt.title}</p>
                        <p className="text-[12.5px] text-[var(--ink-secondary)] mt-0.5">
                          {opt.subtitle}
                        </p>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border ${
                          active
                            ? 'bg-[var(--sage)] border-[var(--sage)] text-[var(--ink-on-accent)]'
                            : 'border-[var(--border-strong)]'
                        }`}
                      >
                        {active && <Check className="w-3 h-3" strokeWidth={2.5} />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Footer Navigation */}
          <div className="flex items-center justify-between gap-3 pt-2">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                className="min-h-[44px] px-4 rounded-xl calm-btn-secondary text-[13.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
            ) : (
              <div />
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
                className="min-h-[44px] px-6 rounded-xl calm-btn-primary text-[14px] font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                Next
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinish}
                className="min-h-[44px] px-6 rounded-xl calm-btn-primary text-[14px] font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                Build my path
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
