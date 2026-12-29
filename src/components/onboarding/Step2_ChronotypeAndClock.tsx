import { useMemo } from 'react';
import { ArrowRight, ChevronLeft } from 'lucide-react';
import {
  CHRONOTYPE_QUESTIONS,
  classifyChronotype,
  computeCircadianWindows,
} from '../../services/aiOnboarding';
import type { ChronotypeProfile } from '../../types';

interface Step2ChronotypeAndClockProps {
  answers: number[];
  wakeTime: string;
  bedTime: string;
  onSelectAnswer: (questionIndex: number, score: number) => void;
  onChangeWakeTime: (time: string) => void;
  onChangeBedTime: (time: string) => void;
  onBack: () => void;
  onNext: (profile: ChronotypeProfile) => void;
}

export function Step2_ChronotypeAndClock({
  answers,
  wakeTime,
  bedTime,
  onSelectAnswer,
  onChangeWakeTime,
  onChangeBedTime,
  onBack,
  onNext,
}: Step2ChronotypeAndClockProps) {
  const profile = useMemo(() => {
    const id = classifyChronotype(answers);
    return computeCircadianWindows(id, wakeTime, bedTime);
  }, [answers, wakeTime, bedTime]);

  return (
    <section className="space-y-6" aria-labelledby="step2-heading">
      <div className="space-y-2">
        <p className="text-[12px] text-[var(--ink-muted)]">
          Step 2 of 6 <span aria-hidden="true">·</span> Chronotype & biological clock
        </p>
        <h1
          id="step2-heading"
          className="text-[26px] sm:text-[32px] font-bold tracking-[-0.025em] leading-[1.15] text-[var(--ink)] [text-wrap:balance]"
        >
          Work with your clock, not 5 AM dogma.
        </h1>
        <p className="text-[14px] sm:text-[15px] leading-relaxed text-[var(--ink-secondary)] max-w-[60ch]">
          Three quick cues map your three daily energy phases to the hours you actually live.
        </p>
      </div>

      {/* 3 Chronotype Questions */}
      <div className="space-y-4">
        {CHRONOTYPE_QUESTIONS.map((q, qIdx) => (
          <div key={q.id} className="calm-card rounded-2xl p-4 sm:p-5 space-y-3">
            <p className="text-[14px] font-semibold text-[var(--ink)]">
              {qIdx + 1}. {q.question}
            </p>
            <div className="grid grid-cols-1 gap-2">
              {q.options.map((opt) => {
                const active = answers[qIdx] === opt.score;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelectAnswer(qIdx, opt.score)}
                    className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-left text-[13px] transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--ink)] font-medium'
                        : 'bg-[var(--elevated)] border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Wake / Bed Time Pickers + Dynamic Phase Preview */}
      <div className="calm-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="onb-wake-time" className="block text-[12px] font-medium text-[var(--ink-secondary)]">
              Usual wake time
            </label>
            <input
              id="onb-wake-time"
              type="time"
              value={wakeTime}
              onChange={(e) => onChangeWakeTime(e.target.value)}
              className="calm-input num w-full min-h-[44px] px-3 rounded-xl text-[14px]"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="onb-bed-time" className="block text-[12px] font-medium text-[var(--ink-secondary)]">
              Usual bedtime
            </label>
            <input
              id="onb-bed-time"
              type="time"
              value={bedTime}
              onChange={(e) => onChangeBedTime(e.target.value)}
              className="calm-input num w-full min-h-[44px] px-3 rounded-xl text-[14px]"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-[var(--border-subtle)] space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-[16px] font-semibold text-[var(--ink)]">{profile.label}</p>
            <p className="text-[12px] text-[var(--sage-strong)] num font-medium">
              Peak focus · {profile.peakFocusLabel}
            </p>
          </div>
          <p className="text-[13px] text-[var(--ink-secondary)]">{profile.description}</p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div className="space-y-0.5">
              <p className="text-[12px] font-medium text-[var(--ink)]">Phase 1 · High drive</p>
              <p className="num text-[12px] text-[var(--ink-muted)]">{profile.phase1Window}</p>
            </div>
            <div className="space-y-0.5">
              <p className="text-[12px] font-medium text-[var(--ink)]">Phase 2 · Calm flow</p>
              <p className="num text-[12px] text-[var(--ink-muted)]">{profile.phase2Window}</p>
            </div>
            <div className="space-y-0.5">
              <p className="text-[12px] font-medium text-[var(--ink)]">Phase 3 · Wind down</p>
              <p className="num text-[12px] text-[var(--ink-muted)]">{profile.phase3Window}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="calm-btn-secondary min-h-[48px] px-4 rounded-xl text-[14px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
        <button
          type="button"
          onClick={() => onNext(profile)}
          className="calm-btn-primary min-h-[48px] px-6 rounded-xl text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <span>Continue</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </section>
  );
}
