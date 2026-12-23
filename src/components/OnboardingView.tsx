import React, { useState } from 'react';
import { ArrowRight, Loader2, RotateCcw } from 'lucide-react';
import { calibrateWithAiOnboarding } from '../services/aiOnboarding';
import type { Habit, OnboardingAnswers, OnboardingResult } from '../types';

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
  'Skipping workouts',
  'Weak focus',
];

function formatWindowLabel(window: Habit['timeWindow']): string {
  if (window === 'morning') return 'Morning';
  if (window === 'evening') return 'Evening';
  return 'Anytime';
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

  function appendWeaknessChip(chip: string) {
    setWeaknesses((prev) => {
      const trimmed = prev.trim();
      const lowerItems = trimmed
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      if (lowerItems.includes(chip.toLowerCase())) {
        return prev;
      }
      return trimmed ? `${trimmed}, ${chip}` : chip;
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
      .map((id) => catalog.find((h) => h.id === id))
      .filter((h): h is Habit => Boolean(h));

    return (
      <main className="min-h-screen bg-[#0B0F17] text-[#F1F5F9] px-4 py-8 sm:py-12">
        <div className="mx-auto max-w-2xl">
          <div className="rounded-2xl border border-[#1E293B] bg-[#131A26] p-5 sm:p-7 space-y-6">
            <div>
              <p className="text-xs font-semibold text-[#3B82F6] mb-2">
                Calibration Summary
              </p>
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <h1 className="num text-5xl sm:text-6xl font-bold tracking-tight text-white">
                  {result.startingElo}?
                </h1>
                <span className="text-sm text-[#94A3B8]">
                  7-day calibration at <span className="num text-[#F59E0B] font-semibold">K=32</span>
                </span>
              </div>
              {result.source === 'local-fallback' && result.fallbackReason && (
                <p className="mt-2.5 text-xs text-[#F59E0B]">
                  {result.fallbackReason}
                </p>
              )}
            </div>

            <section className="border-t border-[#1E293B] pt-5">
              <h2 className="text-xs font-semibold text-[#94A3B8] mb-1.5">Primary bottleneck</h2>
              <p className="text-sm sm:text-base leading-relaxed text-[#F1F5F9]">
                {result.primaryBottleneck}
              </p>
            </section>

            <section className="border-t border-[#1E293B] pt-5">
              <div className="flex items-baseline justify-between gap-2 mb-3">
                <h2 className="text-xs font-semibold text-[#94A3B8]">
                  Assigned priority habits ({selectedHabits.length})
                </h2>
                <span className="text-xs text-[#7C8EA6]">
                  {isAfterNoon ? 'After noon cutoff' : 'All windows open'}
                </span>
              </div>

              <ul className="divide-y divide-[#1E293B] border border-[#1E293B] rounded-xl bg-[#0B0F17] overflow-hidden">
                {selectedHabits.map((h) => {
                  const startsTomorrow = isAfterNoon && h.timeWindow === 'morning';
                  return (
                    <li
                      key={h.id}
                      className={`px-4 py-3 flex items-center justify-between gap-3 ${
                        startsTomorrow ? 'opacity-70' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#F1F5F9] truncate">{h.name}</p>
                        <p className="text-xs text-[#94A3B8] mt-0.5 truncate">
                          {h.actionSpec}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                          <span className="num px-1.5 py-0.5 text-[11px] font-medium rounded border border-[#1E293B] bg-[#131A26] text-[#CBD5E1]">
                            T{h.tier}
                          </span>
                          <span className="num px-1.5 py-0.5 text-[11px] rounded border border-[#1E293B] bg-[#131A26] text-[#94A3B8]">
                            {h.timeNeeded}
                          </span>
                          <span className="px-1.5 py-0.5 text-[11px] rounded border border-[#1E293B] bg-[#131A26] text-[#CBD5E1]">
                            {formatWindowLabel(h.timeWindow)}
                          </span>
                          {startsTomorrow && (
                            <span className="px-1.5 py-0.5 text-[11px] font-medium rounded border border-[#3B82F6]/40 bg-[#3B82F6]/10 text-[#60A5FA]">
                              Starts Tomorrow
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="num text-xs text-[#7C8EA6] shrink-0">{h.id}</span>
                    </li>
                  );
                })}
              </ul>
            </section>

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <button
                type="button"
                onClick={() => onComplete(result, submittedAnswers)}
                className="flex-1 min-h-[48px] px-6 py-3 rounded-xl bg-[#3B82F6] hover:bg-[#2563EB] active:scale-[0.99] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6]"
              >
                Start Day 0 Warmup
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setResult(null)}
                className="min-h-[48px] px-5 py-3 rounded-xl border border-[#1E293B] bg-[#0B0F17] hover:bg-[#182130] text-[#CBD5E1] text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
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
    <main className="min-h-screen bg-[#0B0F17] text-[#F1F5F9] px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-2xl">
        <div className="rounded-2xl border border-[#1E293B] bg-[#131A26] p-5 sm:p-7">
          <header className="mb-6 flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#3B82F6] mb-1.5">EloHabit</p>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
                Initial Rating Calibration
              </h1>
              <p className="text-sm text-[#94A3B8] mt-1.5 max-w-[60ch]">
                No placement test. Answer honestly to set your starting Elo (500 to 1300) and assign 3 to 5 priority habits.
              </p>
            </div>
            {canCancel && onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="min-h-[44px] px-4 py-2 text-sm text-[#94A3B8] hover:text-white border border-[#1E293B] bg-[#0B0F17] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            )}
          </header>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="selfDescription" className="block text-sm font-medium text-[#E2E8F0] mb-1.5">
                1. Define who you are right now in one short paragraph
              </label>
              <textarea
                id="selfDescription"
                rows={3}
                value={selfDescription}
                onChange={(e) => setSelfDescription(e.target.value)}
                placeholder="Daily routine, energy level, work or study load, and honesty about follow-through."
                className="w-full min-h-[88px] rounded-xl border border-[#1E293B] bg-[#0B0F17] px-4 py-3 text-sm text-[#F1F5F9] placeholder-[#7C8EA6] focus:outline-none focus:border-[#3B82F6] focus:ring-1 focus:ring-[#3B82F6]/30 transition-colors resize-none"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
              <div>
                <label htmlFor="maxPushups" className="block text-sm font-medium text-[#E2E8F0] mb-1.5">
                  2. Max strict pushups in one set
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
                  className="num w-full min-h-[48px] rounded-xl border border-[#1E293B] bg-[#0B0F17] px-4 py-3 text-sm text-[#F1F5F9] placeholder-[#7C8EA6] focus:outline-none focus:border-[#3B82F6] focus:ring-1 focus:ring-[#3B82F6]/30 transition-colors"
                />
              </div>

              <div>
                <label htmlFor="hobbiesOrSkills" className="block text-sm font-medium text-[#E2E8F0] mb-1.5">
                  3. Current hobbies or skills
                </label>
                <input
                  id="hobbiesOrSkills"
                  type="text"
                  value={hobbiesOrSkills}
                  onChange={(e) => setHobbiesOrSkills(e.target.value)}
                  placeholder="e.g. coding, chess, running"
                  className="w-full min-h-[48px] rounded-xl border border-[#1E293B] bg-[#0B0F17] px-4 py-3 text-sm text-[#F1F5F9] placeholder-[#7C8EA6] focus:outline-none focus:border-[#3B82F6] focus:ring-1 focus:ring-[#3B82F6]/30 transition-colors"
                />
              </div>
            </div>

            <div>
              <label htmlFor="strengths" className="block text-sm font-medium text-[#E2E8F0] mb-1.5">
                4. Your biggest strengths
              </label>
              <input
                id="strengths"
                type="text"
                value={strengths}
                onChange={(e) => setStrengths(e.target.value)}
                placeholder="e.g. fast learner, honest self-audit"
                className="w-full min-h-[48px] rounded-xl border border-[#1E293B] bg-[#0B0F17] px-4 py-3 text-sm text-[#F1F5F9] placeholder-[#7C8EA6] focus:outline-none focus:border-[#3B82F6] focus:ring-1 focus:ring-[#3B82F6]/30 transition-colors"
              />
            </div>

            <div>
              <label htmlFor="weaknesses" className="block text-sm font-medium text-[#E2E8F0] mb-1.5">
                5. Your biggest weaknesses or daily problems
              </label>
              <input
                id="weaknesses"
                type="text"
                value={weaknesses}
                onChange={(e) => setWeaknesses(e.target.value)}
                placeholder="Tap quick tags below or type your own"
                className="w-full min-h-[48px] rounded-xl border border-[#1E293B] bg-[#0B0F17] px-4 py-3 text-sm text-[#F1F5F9] placeholder-[#7C8EA6] focus:outline-none focus:border-[#3B82F6] focus:ring-1 focus:ring-[#3B82F6]/30 transition-colors"
              />
              <div className="flex flex-wrap gap-2 mt-2.5" aria-label="Quick weakness tags">
                {WEAKNESS_CHIPS.map((chip) => {
                  const selected = weaknesses
                    .toLowerCase()
                    .split(',')
                    .map((s) => s.trim())
                    .includes(chip.toLowerCase());
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => appendWeaknessChip(chip)}
                      className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        selected
                          ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-[#93C5FD]'
                          : 'border-[#1E293B] bg-[#0B0F17] text-[#CBD5E1] hover:border-[#334155] hover:text-white'
                      }`}
                    >
                      + {chip}
                    </button>
                  );
                })}
              </div>
            </div>

            {error && (
              <p role="alert" className="text-sm text-[#EF4444]">
                {error}
              </p>
            )}

            <div className="pt-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full min-h-[48px] px-6 py-3 rounded-xl bg-[#3B82F6] hover:bg-[#2563EB] disabled:opacity-60 active:scale-[0.99] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6]"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Calibrating rating...
                  </>
                ) : (
                  <>
                    Calibrate starting Elo
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
              <p className="mt-3 text-xs text-[#7C8EA6] text-center">
                Starts with 100 Honor, 5 Freezes, and a zero-penalty Day 0 warmup.
              </p>
            </div>
          </form>
        </div>
      </div>
    </main>
  );
}
