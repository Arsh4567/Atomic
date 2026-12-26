import { memo } from 'react';
import { Check, Cloud, Lock, Shield, Sparkles, Timer } from 'lucide-react';
import type { AuthProviderStatus } from '../lib/supabase';
import { AuthPanel, type AuthPanelHandlers } from './auth/AuthPanel';
import { BrandMark } from './habitVisuals';

interface AuthLandingViewProps extends AuthPanelHandlers {
  configured: boolean;
  providerStatus: AuthProviderStatus;
  authError: string | null;
  authMessage: string | null;
  passwordRecovery?: boolean;
  onContinueGuest: () => void;
}

const MEMBER_PERKS = [
  { icon: Cloud, label: 'Private cloud sync & voice memos' },
  { icon: Shield, label: '7-day locked rules & rest protection' },
  { icon: Sparkles, label: 'Personal Gemini AI Habit Coach' },
  { icon: Timer, label: 'Deep focus blocks & NSDR' },
] as const;

const GUEST_LIMITS = [
  'Local preview only',
  '15/5 & 25/5 focus + SOS',
  'No cloud sync or voice uploads',
] as const;

export const AuthLandingView = memo(function AuthLandingView({
  configured,
  providerStatus,
  authError,
  authMessage,
  passwordRecovery = false,
  onContinueGuest,
  ...handlers
}: AuthLandingViewProps) {
  return (
    <div className="min-h-[100dvh] obsidian-canvas text-[var(--ink)] flex flex-col justify-center px-4 sm:px-6 py-10">
      <div className="obsidian-grain" aria-hidden="true" />

      <main className="relative z-[1] mx-auto w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
        {/* Left column: calm product positioning */}
        <div className="lg:col-span-6 space-y-6">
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
              Elo-rated daily protocols, guided focus blocks, and your personal AI coach in one calm workspace.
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

        {/* Right column: unified account card */}
        <section
          aria-label="Account sign in"
          className="lg:col-span-6 obsidian-hero-glow rounded-3xl p-6 sm:p-7 space-y-5 bg-[var(--surface-solid)]/90 backdrop-blur-xl border border-[var(--border-strong)]"
        >
          <div className="space-y-1">
            <h2 className="text-[20px] font-semibold tracking-[-0.025em] text-[var(--ink)]">
              {passwordRecovery ? 'Reset password' : 'Sign in'}
            </h2>
            <p className="text-[13px] text-[var(--ink-secondary)]">
              Use email, phone verification, or Google — or explore locally.
            </p>
          </div>

          <AuthPanel
            configured={configured}
            providerStatus={providerStatus}
            authError={authError}
            authMessage={authMessage}
            passwordRecovery={passwordRecovery}
            {...handlers}
          />

          <button
            type="button"
            onClick={onContinueGuest}
            data-testid="auth-guest-btn"
            className="w-full min-h-[42px] px-4 rounded-xl border border-[var(--border)] bg-transparent hover:bg-[var(--elevated)] text-[12.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] inline-flex items-center justify-center gap-2 transition-ui cursor-pointer active:scale-[0.98]"
          >
            Continue as Guest
          </button>

          <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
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
