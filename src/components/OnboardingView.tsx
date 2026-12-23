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
          <div className="mb-8">
            <p className="text-xs font-medium text-[#94A3B8] mb-2">
              EloHabit · Calibration complete
            </p>
            <div className="flex items-baseline gap-4 flex-wrap">
              <h1 className="num text-5xl sm:text-6xl font-bold tracking-tight text-white">
                {result.startingElo}?
              </h1>
              <span className="text-sm text-[#94A3B8]">
                Starting Elo · <span className="num text-[#F59E0B]">K=32</span> provisional (Days 1–7)
              </span>
            </div>
            {result.source === 'local-fallback' && result.fallbackReason && (
              <p className="mt-3 text-xs text-[#F59E0B]">
                {result.fallbackReason}
              </p>
            )}
          </div>

          <section className="border-t border-[#1E293B] pt-6 mb-6">
            <h2 className="text-xs font-semibold text-[#94A3B8] mb-2">Primary bottleneck</h2>
            <p className="text-base sm:text-lg leading-relaxed text-[#F1F5F9]">
              {result.primaryBottleneck}
            </p>
          </section>

          <section className="border-t border-[#1E293B] pt-6 mb-8">
            <div className="flex items-baseline justify-between mb-3">
              <h2 className="text-xs font-semibold text-[#94A3B8]">
                Assigned priority habits ({selectedHabits.length})
              </h2>
              <span className="text-xs text-[#64748B]">Editable anytime in Progress</span>
            </div>
            <ul className="divide-y divide-[#1E293B] border border-[#1E293B] rounded-xl bg-[#131A26]">
              {selectedHabits.map((h) => (
                <li key={h.id} className="px-4 py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#F1F5F9] truncate">{h.name}</p>
                    <p className="text-xs text-[#94A3B8] mt-0.5 truncate">
                      <span>T{h.tier} {h.tierLabel}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="num">{h.habitElo}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{h.timeNeeded}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{h.pillar}</span>
                    </p>
                  </div>
                  <span className="num text-xs text-[#64748B] shrink-0">{h.id}</span>
                </li>
              ))}
            </ul>
          </section>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => onComplete(result, submittedAnswers)}
              className="flex-1 min-h-[48px] px-6 py-3 rounded-xl bg-[#3B82F6] hover:bg-[#2563EB] active:scale-[0.99] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6]"
            >
              Start Day 1
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setResult(null)}
              className="min-h-[48px] px-5 py-3 rounded-xl border border-[#1E293B] bg-[#131A26] hover:bg-[#182130] text-[#CBD5E1] text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              Edit answers
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#0B0F17] text-[#F1F5F9] px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-2xl">
        <header className="mb-8 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#3B82F6] mb-2">EloHabit</p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
              Initial Rating Calibration
            </h1>
            <p className="text-sm text-[#94A3B8] mt-1.5 max-w-[60ch]">
              Five direct questions to set your starting Elo (500–1300) and assign 3 to 5 priority habits from your catalog.
            </p>
          </div>
          {canCancel && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[44px] px-4 py-2 text-sm text-[#94A3B8] hover:text-white border border-[#1E293B] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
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
              placeholder="Current daily routine, energy level, work or study load, and honesty about follow-through."
              className="w-full rounded-xl border border-[#1E293B] bg-[#131A26] px-4 py-3 text-sm text-[#F1F5F9] placeholder-[#64748B] focus:outline-none focus:border-[#3B82F6] transition-colors resize-none"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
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
                className="num w-full min-h-[48px] rounded-xl border border-[#1E293B] bg-[#131A26] px-4 py-3 text-sm text-[#F1F5F9] placeholder-[#64748B] focus:outline-none focus:border-[#3B82F6] transition-colors"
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
                placeholder="e.g. coding, chess, running, drawing"
                className="w-full min-h-[48px] rounded-xl border border-[#1E293B] bg-[#131A26] px-4 py-3 text-sm text-[#F1F5F9] placeholder-[#64748B] focus:outline-none focus:border-[#3B82F6] transition-colors"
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
              placeholder="e.g. fast learner, honest self-audit, works well under deadlines"
              className="w-full min-h-[48px] rounded-xl border border-[#1E293B] bg-[#131A26] px-4 py-3 text-sm text-[#F1F5F9] placeholder-[#64748B] focus:outline-none focus:border-[#3B82F6] transition-colors"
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
              placeholder="e.g. late nights scrolling, inconsistent workouts, avoiding hard work"
              className="w-full min-h-[48px] rounded-xl border border-[#1E293B] bg-[#131A26] px-4 py-3 text-sm text-[#F1F5F9] placeholder-[#64748B] focus:outline-none focus:border-[#3B82F6] transition-colors"
            />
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
              className="w-full min-h-[50px] px-6 py-3 rounded-xl bg-[#3B82F6] hover:bg-[#2563EB] disabled:opacity-60 active:scale-[0.99] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6]"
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
            <p className="mt-3 text-xs text-[#64748B] text-center">
              Starts with 100 Honor and 5 Freezes. Uses Gemini when configured, or local offline calibration.
            </p>
          </div>
        </form>
      </div>
    </main>
  );
}
