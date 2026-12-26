import { memo, useState } from 'react';
import { ChevronRight, Cloud, CloudOff, Shield, Sparkles, SunMedium, Target } from 'lucide-react';
import { formatEloDisplay, isProvisional, MAX_FREEZES } from '../engine/eloEngine';
import type { CircadianPhaseInfo } from '../hooks/useCircadianTheme';
import { useTiltPress } from '../hooks/useTiltPress';
import type { AuthRole } from '../services/permissions';
import type { SupabaseUserSummary } from '../services/supabaseSync';
import type { SyncStatus, UserState } from '../types';
import { getHonorBand, MiniHonorRing } from './HonorWaterRing';
import { AppEmoji } from './ui/AppEmoji';
import { GoogleGlyph } from './ui/FeatureGate';
import { PageHeader } from './ui/PageHeader';
import { ScrollReveal } from './ui/ScrollReveal';

interface ProfileViewProps {
  state: UserState;
  displayedHonor: number;
  isPreviewingHonor: boolean;
  phaseInfo: CircadianPhaseInfo;
  user?: SupabaseUserSummary | null;
  role?: AuthRole;
  syncStatus?: SyncStatus;
  onSignIn?: () => void;
  onOpenDeepCalibration?: () => void;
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
  user = null,
  role = 'guest',
  syncStatus = 'guest',
  onSignIn = () => {},
  onOpenDeepCalibration = () => {},
  onOpenHonorPage,
  onEditPlan,
}: ProfileViewProps) {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const provisional = isProvisional(state.daysElapsed);
  const band = getHonorBand(displayedHonor);
  const ratingText = formatEloDisplay(state.elo, state.daysElapsed);

  const initials = (() => {
    if (user?.displayName) return user.displayName.slice(0, 1).toUpperCase();
    const firstWord = state.onboardingAnswers?.selfDescription
      ?.trim()
      .split(/\s+/)
      .find((w) => /[a-zA-Z]/.test(w));
    return firstWord ? firstWord[0].toUpperCase() : 'G';
  })();

  const statusText = state.isWarmupDay
    ? 'First day'
    : provisional
    ? 'Adjusting'
    : 'Active';

  return (
    <div className="space-y-5 animate-panel-in">
      <PageHeader
        title="Profile"
        action={
          role === 'member' ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[var(--sage-border)] bg-[var(--sage-soft)] text-[11px] font-medium text-[var(--sage)]">
              {syncStatus === 'error' || syncStatus === 'offline' ? (
                <CloudOff className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              {syncStatus === 'syncing'
                ? 'Syncing…'
                : syncStatus === 'synced'
                ? 'Cloud synced'
                : syncStatus === 'offline'
                ? 'Offline'
                : syncStatus === 'error'
                ? 'Sync issue'
                : 'Member'}
            </span>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="btn-shimmer min-h-[34px] px-3 rounded-full calm-btn-primary text-[11.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <GoogleGlyph className="w-3.5 h-3.5" />
              Sign in
            </button>
          )
        }
      />

      {/* Compact User Summary Card */}
      <section className="obsidian-card rounded-2xl p-5 space-y-5">
        <div className="flex items-center gap-4">
          {user?.avatarUrl && !avatarFailed ? (
            <img
              src={user.avatarUrl}
              alt=""
              onError={() => setAvatarFailed(true)}
              className="w-12 h-12 rounded-full object-cover border border-[var(--border-strong)] shrink-0"
            />
          ) : (
            <div
              aria-hidden="true"
              className="w-12 h-12 rounded-full bg-[var(--elevated)] border border-[var(--border-strong)] flex items-center justify-center text-[17px] font-semibold text-[var(--ink)] shrink-0"
            >
              {initials}
            </div>
          )}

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
            <p className="text-[12px] text-[var(--ink-muted)] mt-1.5 truncate">
              {user
                ? `${user.displayName}${user.email ? ` · ${user.email}` : user.phone ? ` · ${user.phone}` : ''}`
                : 'Guest account · Stored on this device only'}
            </p>
          </div>
        </div>

        {/* 2-Column Quick Stat Strip (Streak, Freezes) */}
        <div className="grid grid-cols-2 gap-3 pt-4 border-t border-[var(--border-subtle)]">
          <div className="bento-tile card-hover-lift rounded-2xl px-4 py-3.5 flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium text-[var(--ink-secondary)]">Streak</div>
              <div className="num text-[22px] font-semibold tracking-[-0.03em] text-[var(--ink)] mt-0.5 leading-none">
                {state.streak}d
              </div>
            </div>
            <AppEmoji name="streak" size={30} active={state.streak > 0} />
          </div>

          <div className="bento-tile card-hover-lift rounded-2xl px-4 py-3.5 flex items-center justify-between gap-2">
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
      <ScrollReveal delayMs={40}>
        <HonorPreviewButton
          displayedHonor={displayedHonor}
          isPreviewingHonor={isPreviewingHonor}
          bandLabel={band.label}
          bandPillClasses={band.pillClasses}
          onOpenHonorPage={onOpenHonorPage}
        />
      </ScrollReveal>

      {/* Circadian & Focus Bento Row */}
      <ScrollReveal delayMs={80}>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
          <section className="md:col-span-7 bento-tile card-hover-lift rounded-2xl p-4 sm:p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <SunMedium className="w-4 h-4 text-[var(--amber)] shrink-0" strokeWidth={1.9} aria-hidden="true" />
                <h2 className="text-[13px] font-semibold text-[var(--ink)]">{phaseInfo.label}</h2>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="num text-[11px] text-[var(--ink-muted)]">
                  {phaseInfo.hoursSinceWake}h awake
                </span>
                <button
                  type="button"
                  onClick={onOpenDeepCalibration}
                  data-testid="open-deep-calibration-btn"
                  className="min-h-[34px] px-3 rounded-full calm-btn-secondary text-[11.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap active:scale-[0.95]"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[var(--sage)]" aria-hidden="true" />
                  Recalibrate clock &amp; identity
                </button>
              </div>
            </div>
            <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed">
              {phaseInfo.guidance}
            </p>
            {state.onboardingMeta?.identityHypothesis && (
              <p className="text-[12.5px] text-[var(--ink)] rounded-xl border border-[var(--sage-border)] bg-[var(--sage-soft)] px-3.5 py-2 leading-relaxed">
                <span className="font-semibold text-[var(--sage)]">Identity experiment: </span>
                {state.onboardingMeta.identityHypothesis}
              </p>
            )}
          </section>

          <section className="md:col-span-5 bento-tile card-hover-lift rounded-2xl p-4 sm:p-5 space-y-2.5 flex flex-col justify-between">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Target className="w-4 h-4 text-[var(--ink-secondary)] shrink-0" strokeWidth={1.9} aria-hidden="true" />
                  <h2 className="text-[13px] font-semibold text-[var(--ink)]">Current focus</h2>
                </div>

                <button
                  type="button"
                  onClick={onEditPlan}
                  className="min-h-[36px] px-3 py-1 rounded-full calm-btn-secondary text-[12px] font-medium cursor-pointer whitespace-nowrap active:scale-[0.95]"
                >
                  Edit plan
                </button>
              </div>

              <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed">
                {state.primaryBottleneck || 'Build daily consistency across your active habits.'}
              </p>
            </div>
          </section>
        </div>
      </ScrollReveal>
    </div>
  );
});
