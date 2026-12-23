import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, Loader2, RotateCcw } from 'lucide-react';
import { calibrateWithAiOnboarding } from '../services/aiOnboarding';
import type { Habit, OnboardingAnswers, OnboardingResult } from '../types';
import {
  BrandMark,
  formatCompactTime,
  formatDifficultyLabel,
  PillarBadge,
  WindowBadge,
} from './habitVisuals';

interface OnboardingViewProps {
  catalog: Habit[];
  initialAnswers?: OnboardingAnswers | null;
  canCancel?: boolean;
  onCancel?: () => void;
  onComplete: (result: OnboardingResult, answers: OnboardingAnswers) => void;
}

const WEAKNESS_CHIPS = [
  'Phone distraction',
  'Late sleep',
  'Procrastination',
  'Low energy',
  'Inconsistent workouts',
  'Weak focus',
];

function parseCsvItems(text: string): string[] {
  return text
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function OnboardingView({
  catalog,
  initialAnswers,
  canCancel = false,
  onCancel,
  onComplete,
}: OnboardingViewProps) {
  const [selfDescription, setSelfDescription] = useState(initialAnswers?.selfDescription ?? '');
  const [maxPushups, setMaxPushups] = useState<string>(
    initialAnswers ? String(initialAnswers.maxPushups) : ''
  );
  const [hobbiesOrSkills, setHobbiesOrSkills] = useState(initialAnswers?.hobbiesOrSkills ?? '');
  const [strengths, setStrengths] = useState(initialAnswers?.strengths ?? '');
  const [weaknesses, setWeaknesses] = useState(initialAnswers?.weaknesses ?? '');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState<OnboardingResult | null>(null);
  const [submittedAnswers, setSubmittedAnswers] = useState<OnboardingAnswers | null>(null);

  const isAfterNoon = new Date().getHours() >= 12;

  const catalogMap = useMemo(() => {
    const map = new Map<string, Habit>();
    for (const h of catalog) map.set(h.id, h);
    return map;
  }, [catalog]);

  const selectedWeaknessSet = useMemo(() => {
    return new Set(parseCsvItems(weaknesses).map((s) => s.toLowerCase()));
  }, [weaknesses]);

  function toggleWeaknessChip(chip: string) {
    setWeaknesses((prev) => {
      const items = parseCsvItems(prev);
      const lower = chip.toLowerCase();
      const exists = items.some((item) => item.toLowerCase() === lower);
      if (exists) {
        return items.filter((item) => item.toLowerCase() !== lower).join(', ');
      }
      return [...items, chip].join(', ');
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (selfDescription.trim().length < 10) {
      setError('Write at least one short sentence describing where you are right now.');
      return;
    }

    const pushupsNum = maxPushups.trim() === '' ? 0 : Number(maxPushups);
    if (!Number.isFinite(pushupsNum) || pushupsNum < 0) {
      setError('Enter 0 or a positive number for max strict pushups.');
      return;
    }

    const answers: OnboardingAnswers = {
      selfDescription: selfDescription.trim(),
      maxPushups: Math.round(pushupsNum),
      hobbiesOrSkills: hobbiesOrSkills.trim(),
      strengths: strengths.trim(),
      weaknesses: weaknesses.trim(),
    };

    setIsSubmitting(true);
    try {
      const calibration = await calibrateWithAiOnboarding(answers, catalog);
      setSubmittedAnswers(answers);
      setResult(calibration);
    } finally {
      setIsSubmitting(false);
    }
  }

  if (result && submittedAnswers) {
    const selectedHabits = result.selectedHabitIds
      .map((id) => catalogMap.get(id))
      .filter((h): h is Habit => Boolean(h));

    return (
      <main className="min-h-[100dvh] obsidian-canvas text-[#FAFAFA] px-4 py-8 sm:py-12 flex items-start sm:items-center justify-center">
        <div className="w-full max-w-xl animate-panel-in">
          <div className="obsidian-card rounded-2xl p-6 sm:p-9 space-y-6">
            <div className="flex items-center gap-2.5">
              <BrandMark size={24} />
              <span className="text-[13px] font-medium text-[#A1A1AA]">
                Calibration Summary
              </span>
            </div>

            <div className="obsidian-hero-glow rounded-2xl p-5 sm:p-6">
              <p className="text-[12px] font-medium text-[#A1A1AA] mb-1.5">
                Starting rating
              </p>
              <div className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
                <h1 className="num text-[52px] sm:text-[60px] font-semibold tracking-[-0.03em] text-[#FAFAFA] leading-none">
                  {result.startingElo}?
                </h1>
                <span className="inline-flex items-center px-2.5 py-1 rounded-full border border-[#F59E0B]/25 bg-[#F59E0B]/12 text-[11px] font-medium text-[#FBBF24]">
                  7-day calibration
                </span>
              </div>
              <p className="mt-3.5 text-[14px] leading-relaxed text-[#D4D4D8]">
                {result.primaryBottleneck}
              </p>
              {result.source === 'local-fallback' && result.fallbackReason && (
                <p className="mt-2.5 text-[12px] text-[#FBBF24]">
                  {result.fallbackReason}
                </p>
              )}
            </div>

            <section className="space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-[13px] font-semibold text-[#FAFAFA]">
                  Assigned daily plan ({selectedHabits.length})
                </h2>
                <span className="text-[12px] text-[#71717A]">
                  {isAfterNoon ? 'Morning tasks start tomorrow' : 'All windows open'}
                </span>
              </div>

              <ul className="space-y-2">
                {selectedHabits.map((h) => {
                  const startsTomorrow = isAfterNoon && h.timeWindow === 'morning';
                  return (
                    <li
                      key={h.id}
                      className={`rounded-xl bg-[#17171C] border border-white/[0.06] px-3.5 py-3 flex items-center gap-3 ${
                        startsTomorrow ? 'opacity-65' : ''
                      }`}
                    >
                      <PillarBadge pillar={h.pillar} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[14px] font-semibold text-[#FAFAFA] leading-snug">
                          {h.name}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                          <span className="text-[11px] text-[#A1A1AA]">
                            {formatDifficultyLabel(h.tier)} ·{' '}
                            <span className="num">{formatCompactTime(h.timeNeeded)}</span>
                          </span>
                          <WindowBadge window={h.timeWindow} />
                          {startsTomorrow && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full border border-white/[0.08] bg-white/[0.04] text-[11px] text-[#A1A1AA]">
                              Starts tomorrow
                            </span>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onComplete(result, submittedAnswers)}
                className="flex-1 min-h-[48px] px-6 py-3 rounded-xl bg-[#FAFAFA] hover:bg-[#E4E4E7] active:scale-[0.97] text-[#09090B] text-[14px] font-semibold flex items-center justify-center gap-2 transition-ui cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                Enter Day 0
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setResult(null)}
                className="min-h-[48px] px-5 py-3 rounded-xl border border-white/[0.08] bg-[#17171C] hover:bg-[#1C1C22] active:scale-[0.97] text-[#A1A1AA] hover:text-[#FAFAFA] text-[13px] font-medium flex items-center justify-center gap-2 transition-ui cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                Edit answers
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-[100dvh] obsidian-canvas text-[#FAFAFA] px-4 py-7 sm:py-12 flex items-start sm:items-center justify-center">
      <div className="w-full max-w-xl animate-panel-in">
        <div className="obsidian-card rounded-2xl p-6 sm:p-9">
          <header className="mb-7 flex items-start justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <BrandMark size={26} />
                <span className="text-[15px] font-semibold tracking-tight text-[#FAFAFA]">
                  EloHabit
                </span>
              </div>
              <div>
                <h1 className="text-[24px] sm:text-[28px] font-semibold tracking-[-0.02em] text-[#FAFAFA] leading-tight [text-wrap:balance]">
                  Set your baseline rating
                </h1>
                <p className="text-[14px] text-[#A1A1AA] mt-1.5 leading-relaxed">
                  Five honest answers. Custom starting rating and daily plan.
                </p>
              </div>
            </div>
            {canCancel && onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="min-h-[44px] px-4 py-2 text-[13px] font-medium text-[#A1A1AA] hover:text-[#FAFAFA] border border-white/[0.08] bg-[#17171C] hover:bg-[#1C1C22] active:scale-[0.97] rounded-xl transition-ui cursor-pointer whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            )}
          </header>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="selfDescription" className="block text-[13px] font-medium text-[#FAFAFA] mb-2">
                1. Where are you right now?
              </label>
              <textarea
                id="selfDescription"
                rows={3}
                value={selfDescription}
                onChange={(e) => setSelfDescription(e.target.value)}
                placeholder="Daily routine, energy level, work or study load, and honest follow-through."
                className="w-full min-h-[92px] rounded-xl border border-white/[0.08] bg-[#17171C] px-4 py-3 text-[14px] text-[#FAFAFA] placeholder-[#71717A] focus:outline-none focus:border-white/[0.28] transition-colors duration-150 resize-none"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="maxPushups" className="block text-[13px] font-medium text-[#FAFAFA] mb-2">
                  2. Max strict pushups
                </label>
                <input
                  id="maxPushups"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={300}
                  value={maxPushups}
                  onChange={(e) => setMaxPushups(e.target.value)}
                  placeholder="0"
                  className="num w-full min-h-[48px] rounded-xl border border-white/[0.08] bg-[#17171C] px-4 py-3 text-[14px] text-[#FAFAFA] placeholder-[#71717A] focus:outline-none focus:border-white/[0.28] transition-colors duration-150"
                />
              </div>

              <div>
                <label htmlFor="hobbiesOrSkills" className="block text-[13px] font-medium text-[#FAFAFA] mb-2">
                  3. Hobbies or skills
                </label>
                <input
                  id="hobbiesOrSkills"
                  type="text"
                  value={hobbiesOrSkills}
                  onChange={(e) => setHobbiesOrSkills(e.target.value)}
                  placeholder="e.g. coding, chess, running"
                  className="w-full min-h-[48px] rounded-xl border border-white/[0.08] bg-[#17171C] px-4 py-3 text-[14px] text-[#FAFAFA] placeholder-[#71717A] focus:outline-none focus:border-white/[0.28] transition-colors duration-150"
                />
              </div>
            </div>

            <div>
              <label htmlFor="strengths" className="block text-[13px] font-medium text-[#FAFAFA] mb-2">
                4. Biggest strengths
              </label>
              <input
                id="strengths"
                type="text"
                value={strengths}
                onChange={(e) => setStrengths(e.target.value)}
                placeholder="e.g. fast learner, honest self-audit"
                className="w-full min-h-[48px] rounded-xl border border-white/[0.08] bg-[#17171C] px-4 py-3 text-[14px] text-[#FAFAFA] placeholder-[#71717A] focus:outline-none focus:border-white/[0.28] transition-colors duration-150"
              />
            </div>

            <div>
              <label htmlFor="weaknesses" className="block text-[13px] font-medium text-[#FAFAFA] mb-2">
                5. Biggest weaknesses or daily friction
              </label>
              <input
                id="weaknesses"
                type="text"
                value={weaknesses}
                onChange={(e) => setWeaknesses(e.target.value)}
                placeholder="Tap quick tags below or type your own"
                className="w-full min-h-[48px] rounded-xl border border-white/[0.08] bg-[#17171C] px-4 py-3 text-[14px] text-[#FAFAFA] placeholder-[#71717A] focus:outline-none focus:border-white/[0.28] transition-colors duration-150"
              />
              <div className="flex flex-wrap gap-2 mt-2.5" aria-label="Quick weakness tags">
                {WEAKNESS_CHIPS.map((chip) => {
                  const selected = selectedWeaknessSet.has(chip.toLowerCase());
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => toggleWeaknessChip(chip)}
                      aria-pressed={selected}
                      className={`min-h-[36px] px-3 py-1.5 rounded-full border text-[12px] font-medium inline-flex items-center gap-1.5 transition-ui active:scale-[0.97] cursor-pointer whitespace-nowrap ${
                        selected
                          ? 'border-[#10B981]/35 bg-[#10B981]/12 text-[#34D399]'
                          : 'border-white/[0.08] bg-[#17171C] text-[#A1A1AA] hover:text-[#FAFAFA] hover:border-white/[0.16]'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3 shrink-0" strokeWidth={2.5} aria-hidden="true" />}
                      {chip}
                    </button>
                  );
                })}
              </div>
            </div>

            {error && (
              <p role="alert" className="text-[13px] font-medium text-[#FB7185]">
                {error}
              </p>
            )}

            <div className="pt-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full min-h-[48px] px-6 py-3 rounded-xl bg-[#FAFAFA] hover:bg-[#E4E4E7] disabled:opacity-70 active:scale-[0.97] text-[#09090B] text-[14px] font-semibold flex items-center justify-center gap-2 transition-ui cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Calibrating rating...
                  </>
                ) : (
                  <>
                    Calibrate starting rating
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
              <p className="mt-3 text-[12px] text-[#71717A] text-center">
                Starts with 100 Honor, 5 Saves, and a zero-penalty Day 0 warmup.
              </p>
            </div>
          </form>
        </div>
      </div>
    </main>
  );
}
