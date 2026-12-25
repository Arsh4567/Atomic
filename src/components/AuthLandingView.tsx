import { memo } from 'react';
import { Check, Cloud, Lock, Shield, Sparkles, Timer } from 'lucide-react';
import { BrandMark } from './habitVisuals';
import { GoogleGlyph } from './ui/FeatureGate';

interface AuthLandingViewProps {
  configured: boolean;
  authError: string | null;
  onSignInGoogle: () => void;
  onContinueGuest: () => void;
  onDismissError: () => void;
}

const MEMBER_PERKS = [
  { icon: Cloud, label: 'Private cloud sync & voice memos' },
  { icon: Shield, label: '7-day locked rules & rest protection' },
  { icon: Sparkles, label: 'Guided System & AI coaching' },
  { icon: Timer, label: 'Deep focus blocks & NSDR' },
] as const;

const GUEST_LIMITS = [
  'Local preview only',
  '15/5 & 25/5 focus + SOS',
  'No cloud sync or voice uploads',
] as const;

export const AuthLandingView = memo(function AuthLandingView({
  configured,
  authError,
  onSignInGoogle,
  onContinueGuest,
  onDismissError,
}: AuthLandingViewProps) {
  return (
    <div className="min-h-[100dvh] obsidian-canvas text-[var(--ink)] flex flex-col justify-center px-4 sm:px-6 py-10">
      <div className="obsidian-grain" aria-hidden="true" />

      <main className="relative z-[1] mx-auto w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
        {/* Left column: calm product positioning */}
        <div className="lg:col-span-7 space-y-6">
          <div className="flex items-center gap-3">
            <BrandMark size={36} />
            <p className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--ink)] leading-none">
              EloHabit
            </p>
          </div>

          <div className="space-y-3">
            <h1 className="text-[36px] sm:text-[46px] font-semibold tracking-[-0.035em] text-[var(--ink)] leading-[1.06] [text-wrap:balance]">
              Steady habits, zero noise.
            </h1>
            <p className="text-[15px] text-[var(--ink-secondary)] leading-relaxed max-w-[42ch]">
              Elo-rated daily protocols, guided focus blocks, and Urge SOS in one calm workspace.
            </p>
          </div>

          <ul className="space-y-2.5 pt-1">
            {MEMBER_PERKS.map(({ icon: Icon, label }) => (
              <li key={label} className="flex items-center gap-3 text-[13.5px] text-[var(--ink-secondary)]">
                <span className="w-8 h-8 rounded-lg bg-[var(--elevated)] border border-[var(--border)] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-[var(--sage)]" strokeWidth={1.85} aria-hidden="true" />
                </span>
                <span>{label}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Right column: clean account card */}
        <section
          aria-label="Account sign in"
          className="lg:col-span-5 obsidian-hero-glow rounded-3xl p-6 sm:p-7 space-y-5"
        >
          <div className="space-y-1">
            <h2 className="text-[20px] font-semibold tracking-[-0.025em] text-[var(--ink)]">
              Sign in
            </h2>
            <p className="text-[13px] text-[var(--ink-secondary)]">
              Sync with Google or explore locally.
            </p>
          </div>

          {authError && (
            <div
              role="alert"
              className="rounded-xl border border-[var(--terracotta-border)] bg-[var(--terracotta-soft)] px-3.5 py-2.5 text-[12px] text-[var(--terracotta)] flex items-start justify-between gap-2"
            >
              <span>{authError}</span>
              <button
                type="button"
                onClick={onDismissError}
                className="font-semibold underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={!configured}
              onClick={onSignInGoogle}
              data-testid="auth-google-btn"
              className="w-full min-h-[48px] px-4 rounded-xl bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-bg-hover)] text-[var(--btn-primary-fg)] text-[14px] font-semibold inline-flex items-center justify-center gap-2.5 transition-ui cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98]"
            >
              <GoogleGlyph className="w-[18px] h-[18px]" />
              Continue with Google
            </button>

            <button
              type="button"
              onClick={onContinueGuest}
              data-testid="auth-guest-btn"
              className="w-full min-h-[46px] px-4 rounded-xl calm-btn-secondary text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-ui cursor-pointer active:scale-[0.98]"
            >
              Continue as Guest
            </button>
          </div>

          {!configured && (
            <p className="text-[11px] text-[var(--amber)] leading-snug">
              Supabase environment variables are not configured yet — you can explore in Guest mode locally.
            </p>
          )}

          <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
              <Lock className="w-3 h-3" aria-hidden="true" />
              Guest permissions
            </div>
            <ul className="space-y-1.5">
              {GUEST_LIMITS.map((item) => (
                <li key={item} className="flex items-start gap-2 text-[12px] text-[var(--ink-secondary)]">
                  <Check className="w-3.5 h-3.5 text-[var(--ink-muted)] mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>
    </div>
  );
});
