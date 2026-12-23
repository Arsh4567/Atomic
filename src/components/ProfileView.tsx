import { memo } from 'react';
import { ChevronRight, Flame, Shield, SunMedium, Target } from 'lucide-react';
import { formatEloDisplay, isProvisional, MAX_FREEZES } from '../engine/eloEngine';
import type { CircadianPhaseInfo } from '../hooks/useCircadianTheme';
import { useTiltPress } from '../hooks/useTiltPress';
import type { UserState } from '../types';
import { getHonorBand, MiniHonorRing } from './HonorWaterRing';

interface ProfileViewProps {
  state: UserState;
  displayedHonor: number;
  isPreviewingHonor: boolean;
  phaseInfo: CircadianPhaseInfo;
  onOpenHonorPage: () => void;
  onEditPlan: () => void;
}

interface HonorPreviewButtonProps {
  displayedHonor: number;
  isPreviewingHonor: boolean;
  bandLabel: string;
  bandPillClasses: string;
  onOpenHonorPage: () => void;
}

const HonorPreviewButton = memo(function HonorPreviewButton({
  displayedHonor,
  isPreviewingHonor,
  bandLabel,
  bandPillClasses,
  onOpenHonorPage,
}: HonorPreviewButtonProps) {
  const tilt = useTiltPress<HTMLButtonElement>(2.5, 3);

  return (
    <button
      {...tilt.tiltProps}
      type="button"
      onClick={onOpenHonorPage}
      data-testid="honor-preview-card"
      className="w-full obsidian-card tilt-card rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4 text-left hover:bg-[var(--surface-hover)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sage)]"
    >
      <div className="tilt-glint" aria-hidden="true" />

      <div className="relative z-[1] flex items-center gap-3.5 min-w-0 flex-1">
        <MiniHonorRing score={displayedHonor} size={52} />

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[15px] font-semibold text-[var(--ink)] leading-snug">
              Honor
            </span>
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-medium leading-none whitespace-nowrap ${bandPillClasses}`}
            >
              {bandLabel}
            </span>
            {isPreviewingHonor && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full border border-[var(--amber-border)] bg-[var(--amber-soft)] text-[10px] font-medium text-[var(--amber)] leading-none whitespace-nowrap">
                Preview
              </span>
            )}
          </div>
          <p className="text-[12px] text-[var(--ink-muted)] mt-1 leading-snug">
            Tap to view your Honor ring and pace details
          </p>
        </div>
      </div>

      <div className="relative z-[1] flex items-center gap-2.5 shrink-0">
        <span className="num text-[24px] font-semibold tracking-[-0.03em] text-[var(--ink)] leading-none">
          {displayedHonor}
        </span>
        <ChevronRight className="w-4 h-4 text-[var(--ink-muted)]" aria-hidden="true" />
      </div>
    </button>
  );
});

export const ProfileView = memo(function ProfileView({
  state,
  displayedHonor,
  isPreviewingHonor,
  phaseInfo,
  onOpenHonorPage,
  onEditPlan,
}: ProfileViewProps) {
  const provisional = isProvisional(state.daysElapsed);
  const band = getHonorBand(displayedHonor);
  const ratingText = formatEloDisplay(state.elo, state.daysElapsed);

  const initials = (() => {
    const firstWord = state.onboardingAnswers?.selfDescription
      ?.trim()
      .split(/\s+/)
      .find((w) => /[a-zA-Z]/.test(w));
    return firstWord ? firstWord[0].toUpperCase() : 'E';
  })();

  const statusText = state.isWarmupDay
    ? 'First day'
    : provisional
    ? 'Adjusting'
    : 'Active';

  return (
    <div className="space-y-4 max-w-2xl mx-auto animate-panel-in">
      <div className="px-0.5">
        <h1 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
          Profile
        </h1>
      </div>

      {/* Compact User Summary Card */}
      <section className="obsidian-card rounded-2xl p-5 space-y-5">
        <div className="flex items-center gap-4">
          <div
            aria-hidden="true"
            className="w-12 h-12 rounded-full bg-[var(--elevated)] border border-[var(--border-strong)] flex items-center justify-center text-[17px] font-semibold text-[var(--ink)] shrink-0"
          >
            {initials}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="num text-[32px] font-semibold tracking-[-0.03em] text-[var(--ink)] leading-none">
                {ratingText}
              </span>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-medium leading-none ${
                  provisional || state.isWarmupDay
                    ? 'border-[var(--amber-border)] bg-[var(--amber-soft)] text-[var(--amber)]'
                    : 'border-[var(--sage-border)] bg-[var(--sage-soft)] text-[var(--sage)]'
                }`}
              >
                {statusText}
              </span>
            </div>
            <p className="text-[12px] text-[var(--ink-muted)] mt-1.5">
              {state.isWarmupDay
                ? 'Morning tasks start tomorrow'
                : provisional
                ? `First week · Day ${state.daysElapsed + 1} of 7`
                : 'Personal consistency rating'}
            </p>
          </div>
        </div>

        {/* 2-Column Quick Stat Strip (Streak, Saves left) */}
        <div className="grid grid-cols-2 gap-3 pt-4 border-t border-[var(--border-subtle)]">
          <div className="rounded-xl bg-[var(--elevated)] border border-[var(--border)] px-4 py-3 flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium text-[var(--ink-secondary)]">Streak</div>
              <div className="num text-[22px] font-semibold tracking-[-0.03em] text-[var(--ink)] mt-0.5 leading-none">
                {state.streak}d
              </div>
            </div>
            <span className="w-8 h-8 rounded-lg bg-[var(--amber-soft)] border border-[var(--amber-border)] flex items-center justify-center shrink-0">
              <Flame className="w-4 h-4 text-[var(--amber)]" strokeWidth={2} aria-hidden="true" />
            </span>
          </div>

          <div className="rounded-xl bg-[var(--elevated)] border border-[var(--border)] px-4 py-3 flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium text-[var(--ink-secondary)]">Saves left</div>
              <div className="num text-[22px] font-semibold tracking-[-0.03em] text-[var(--ink)] mt-0.5 leading-none">
                {state.freezes}/{MAX_FREEZES}
              </div>
            </div>
            <span className="w-8 h-8 rounded-lg bg-[var(--slate-soft)] border border-[var(--slate-border)] flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4 text-[var(--slate)]" strokeWidth={2} aria-hidden="true" />
            </span>
          </div>
        </div>
      </section>

      {/* Interactive Honor Preview Card */}
      <HonorPreviewButton
        displayedHonor={displayedHonor}
        isPreviewingHonor={isPreviewingHonor}
        bandLabel={band.label}
        bandPillClasses={band.pillClasses}
        onOpenHonorPage={onOpenHonorPage}
      />

      {/* Circadian Rhythm Snapshot */}
      <section className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-2">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <SunMedium className="w-4 h-4 text-[var(--amber)] shrink-0" strokeWidth={1.9} aria-hidden="true" />
            <h2 className="text-[13px] font-semibold text-[var(--ink)]">{phaseInfo.label}</h2>
          </div>
          <span className="num text-[11px] text-[var(--ink-muted)]">
            {phaseInfo.hoursSinceWake}h awake
          </span>
        </div>
        <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed">
          {phaseInfo.guidance}
        </p>
      </section>

      {/* Short Focus Snapshot Card */}
      <section className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-[var(--ink-secondary)] shrink-0" strokeWidth={1.9} aria-hidden="true" />
            <h2 className="text-[13px] font-semibold text-[var(--ink)]">Current focus</h2>
          </div>

          <button
            type="button"
            onClick={onEditPlan}
            className="min-h-[36px] px-3 py-1 rounded-full calm-btn-secondary text-[12px] font-medium cursor-pointer whitespace-nowrap"
          >
            Edit plan
          </button>
        </div>

        <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed">
          {state.primaryBottleneck || 'Build daily consistency across your active habits.'}
        </p>
      </section>
    </div>
  );
});
