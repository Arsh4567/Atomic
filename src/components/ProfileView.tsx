import { memo } from 'react';
import { ChevronRight, Flame, Shield, Target } from 'lucide-react';
import { formatEloDisplay, isProvisional, MAX_FREEZES } from '../engine/eloEngine';
import type { UserState } from '../types';
import { getHonorBand, MiniHonorRing } from './HonorWaterRing';

interface ProfileViewProps {
  state: UserState;
  displayedHonor: number;
  isPreviewingHonor: boolean;
  onOpenHonorPage: () => void;
  onEditPlan: () => void;
}

export const ProfileView = memo(function ProfileView({
  state,
  displayedHonor,
  isPreviewingHonor,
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
    ? 'Warmup'
    : provisional
    ? 'Calibrating'
    : 'Active';

  return (
    <div className="space-y-4 max-w-2xl mx-auto animate-panel-in">
      <div className="px-0.5">
        <h1 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-[#FAFAFA]">
          Profile
        </h1>
      </div>

      {/* Compact User Summary Card */}
      <section className="obsidian-card rounded-2xl p-5 space-y-5">
        <div className="flex items-center gap-4">
          <div
            aria-hidden="true"
            className="w-12 h-12 rounded-full bg-[#17171C] border border-white/[0.1] flex items-center justify-center text-[17px] font-semibold text-[#FAFAFA] shrink-0"
          >
            {initials}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="num text-[32px] font-semibold tracking-[-0.03em] text-[#FAFAFA] leading-none">
                {ratingText}
              </span>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-medium leading-none ${
                  provisional || state.isWarmupDay
                    ? 'border-[#F59E0B]/25 bg-[#F59E0B]/12 text-[#FBBF24]'
                    : 'border-[#10B981]/25 bg-[#10B981]/12 text-[#34D399]'
                }`}
              >
                {statusText}
              </span>
            </div>
            <p className="text-[12px] text-[#71717A] mt-1.5">
              {state.isWarmupDay
                ? 'Day 0 warmup active'
                : provisional
                ? `First week calibration · Day ${state.daysElapsed + 1} of 7`
                : 'Personal consistency rating'}
            </p>
          </div>
        </div>

        {/* 2-Column Quick Stat Strip (Streak, Saves left) */}
        <div className="grid grid-cols-2 gap-3 pt-4 border-t border-white/[0.06]">
          <div className="rounded-xl bg-[#17171C] border border-white/[0.06] px-4 py-3 flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium text-[#A1A1AA]">Streak</div>
              <div className="num text-[22px] font-semibold tracking-[-0.03em] text-[#FAFAFA] mt-0.5 leading-none">
                {state.streak}d
              </div>
            </div>
            <span className="w-8 h-8 rounded-lg bg-[#F59E0B]/12 border border-[#F59E0B]/20 flex items-center justify-center shrink-0">
              <Flame className="w-4 h-4 text-[#F59E0B]" strokeWidth={2} aria-hidden="true" />
            </span>
          </div>

          <div className="rounded-xl bg-[#17171C] border border-white/[0.06] px-4 py-3 flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium text-[#A1A1AA]">Saves left</div>
              <div className="num text-[22px] font-semibold tracking-[-0.03em] text-[#FAFAFA] mt-0.5 leading-none">
                {state.freezes}/{MAX_FREEZES}
              </div>
            </div>
            <span className="w-8 h-8 rounded-lg bg-[#38BDF8]/12 border border-[#38BDF8]/20 flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4 text-[#38BDF8]" strokeWidth={2} aria-hidden="true" />
            </span>
          </div>
        </div>
      </section>

      {/* Interactive Honor Preview Card (Main Tap Target) */}
      <button
        type="button"
        onClick={onOpenHonorPage}
        data-testid="honor-preview-card"
        className="w-full min-h-[84px] obsidian-card rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4 text-left hover:bg-[#151519] active:scale-[0.98] transition-ui cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <MiniHonorRing score={displayedHonor} size={52} />

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[15px] font-semibold text-[#FAFAFA] leading-snug">
                Honor Score
              </span>
              {isPreviewingHonor && (
                <span className="px-1.5 py-0.5 rounded-full border border-white/[0.12] bg-white/[0.06] text-[10px] font-medium text-[#A1A1AA] leading-none">
                  Preview
                </span>
              )}
            </div>

            <div className="mt-1.5">
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-medium leading-none ${band.pillClasses}`}
              >
                {band.label}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            data-testid="profile-honor-score"
            className="num text-[30px] sm:text-[34px] font-semibold tracking-[-0.03em] text-[#FAFAFA] leading-none"
          >
            {displayedHonor}
          </span>
          <ChevronRight className="w-5 h-5 text-[#71717A]" strokeWidth={2} aria-hidden="true" />
        </div>
      </button>

      {/* Short Focus Snapshot Card */}
      <section className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-[#A1A1AA] shrink-0" strokeWidth={1.9} aria-hidden="true" />
            <h2 className="text-[13px] font-semibold text-[#FAFAFA]">Current focus</h2>
          </div>

          <button
            type="button"
            onClick={onEditPlan}
            className="min-h-[36px] px-3 py-1 rounded-full border border-white/[0.08] bg-[#17171C] hover:bg-[#1C1C22] active:scale-[0.97] text-[12px] font-medium text-[#FAFAFA] transition-ui cursor-pointer whitespace-nowrap"
          >
            Edit plan
          </button>
        </div>

        <p className="text-[13px] text-[#A1A1AA] leading-relaxed">
          {state.primaryBottleneck || 'Build daily consistency across your active habits.'}
        </p>
      </section>
    </div>
  );
});
