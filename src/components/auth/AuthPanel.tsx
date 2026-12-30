import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  MailCheck,
  Phone,
  RefreshCw,
} from 'lucide-react';
import {
  resendSignupConfirmationEmail,
  type AuthActionResult,
  type AuthProviderStatus,
} from '../../lib/supabase';
import { GoogleGlyph } from '../ui/FeatureGate';

export interface AuthPanelHandlers {
  onSignInGoogle: () => Promise<AuthActionResult>;
  onSignInEmail: (email: string, password: string) => Promise<AuthActionResult>;
  onSignUpEmail: (email: string, password: string, displayName?: string) => Promise<AuthActionResult>;
  onRequestPasswordReset: (email: string) => Promise<AuthActionResult>;
  onCompletePasswordRecovery: (newPassword: string) => Promise<AuthActionResult>;
  onRequestEmailOtp: (email: string) => Promise<AuthActionResult>;
  onConfirmEmailOtp: (email: string, token: string) => Promise<AuthActionResult>;
  onRequestPhoneOtp: (phoneE164: string) => Promise<AuthActionResult>;
  onConfirmPhoneOtp: (phoneE164: string, token: string) => Promise<AuthActionResult>;
  onDismissError: () => void;
  onDismissMessage: () => void;
}

interface AuthPanelProps extends AuthPanelHandlers {
  configured: boolean;
  providerStatus: AuthProviderStatus;
  authError: string | null;
  authMessage: string | null;
  passwordRecovery?: boolean;
  onAuthenticated?: () => void;
}

type MethodTab = 'email' | 'phone';
type EmailMode = 'signin' | 'signup' | 'otp' | 'forgot';

const COUNTRY_CODES = [
  { code: '+91', label: 'IN +91' },
  { code: '+1', label: 'US +1' },
  { code: '+44', label: 'UK +44' },
  { code: '+61', label: 'AU +61' },
  { code: '+971', label: 'AE +971' },
  { code: '+65', label: 'SG +65' },
  { code: '+49', label: 'DE +49' },
] as const;

export function AuthPanel({
  configured,
  providerStatus,
  authError,
  authMessage,
  passwordRecovery = false,
  onAuthenticated,
  onSignInGoogle,
  onSignInEmail,
  onSignUpEmail,
  onRequestPasswordReset,
  onCompletePasswordRecovery,
  onRequestEmailOtp,
  onConfirmEmailOtp,
  onRequestPhoneOtp,
  onConfirmPhoneOtp,
  onDismissError,
  onDismissMessage,
}: AuthPanelProps) {
  const [tab, setTab] = useState<MethodTab>('email');
  const [emailMode, setEmailMode] = useState<EmailMode>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailOtpCode, setEmailOtpCode] = useState('');
  const [emailConfirmPending, setEmailConfirmPending] = useState(false);
  const [resendFeedback, setResendFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [countryCode, setCountryCode] = useState<string>('+91');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [phoneOtpSent, setPhoneOtpSent] = useState(false);
  const [phoneOtpCode, setPhoneOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = window.setInterval(() => {
      setResendCooldown((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendCooldown]);

  const clearFeedback = () => {
    setLocalError(null);
    onDismissError();
    onDismissMessage();
  };

  const fullPhoneE164 = () => {
    const digits = phoneNumber.replace(/[^\d]/g, '');
    return `${countryCode}${digits}`;
  };

  const visibleError = localError || authError;

  const handlePasswordRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }
    setBusy(true);
    const res = await onCompletePasswordRecovery(password);
    setBusy(false);
    if (!res.error) {
      setPassword('');
      setConfirmPassword('');
      onAuthenticated?.();
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setLocalError('Enter a valid email address.');
      return;
    }

    setBusy(true);
    try {
      if (emailMode === 'signin') {
        if (!password) {
          setLocalError('Enter your password.');
          return;
        }
        const res = await onSignInEmail(cleanEmail, password);
        if (!res.error) onAuthenticated?.();
      } else if (emailMode === 'signup') {
        if (password.length < 6) {
          setLocalError('Use at least 6 characters for your password.');
          return;
        }
        const res = await onSignUpEmail(cleanEmail, password, displayName);
        if (!res.error) {
          if (res.needsEmailConfirmation) {
            setEmailConfirmPending(true);
            setResendCooldown(30);
            setResendFeedback(null);
          } else {
            onAuthenticated?.();
          }
        }
      } else if (emailMode === 'forgot') {
        await onRequestPasswordReset(cleanEmail);
      } else if (emailMode === 'otp') {
        if (!emailOtpSent) {
          const res = await onRequestEmailOtp(cleanEmail);
          if (!res.error) {
            setEmailOtpSent(true);
            setResendCooldown(30);
          }
        } else {
          const code = emailOtpCode.replace(/\s+/g, '');
          if (code.length < 6) {
            setLocalError('Enter the 6-digit code from your email.');
            return;
          }
          const res = await onConfirmEmailOtp(cleanEmail, code);
          if (!res.error) onAuthenticated?.();
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    const digits = phoneNumber.replace(/[^\d]/g, '');
    if (digits.length < 7 || digits.length > 15) {
      setLocalError('Enter a valid mobile number.');
      return;
    }
    const e164 = fullPhoneE164();

    setBusy(true);
    try {
      if (!phoneOtpSent) {
        const res = await onRequestPhoneOtp(e164);
        if (!res.error) {
          setPhoneOtpSent(true);
          setResendCooldown(30);
        }
      } else {
        const code = phoneOtpCode.replace(/\s+/g, '');
        if (code.length < 4) {
          setLocalError('Enter the SMS verification code.');
          return;
        }
        const res = await onConfirmPhoneOtp(e164, code);
        if (!res.error) onAuthenticated?.();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleClick = async () => {
    clearFeedback();
    setBusy(true);
    try {
      await onSignInGoogle();
    } finally {
      setBusy(false);
    }
  };

  if (passwordRecovery) {
    return (
      <form onSubmit={(e) => void handlePasswordRecoverySubmit(e)} className="space-y-3.5">
        <div className="space-y-1">
          <h3 className="text-[16px] font-semibold text-[var(--ink)]">Set a new password</h3>
          <p className="text-[12.5px] text-[var(--ink-secondary)]">
            Choose a strong password for your EloHabit account.
          </p>
        </div>

        {visibleError && (
          <div role="alert" className="rounded-xl border border-[var(--terracotta-border)] bg-[var(--terracotta-soft)] px-3.5 py-2.5 text-[12px] text-[var(--terracotta)] flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{visibleError}</span>
          </div>
        )}

        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="New password (min 6 chars)"
          autoComplete="new-password"
          className="calm-input w-full min-h-[44px] rounded-xl px-3.5 text-[13.5px]"
        />
        <input
          type="password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder="Confirm new password"
          autoComplete="new-password"
          className="calm-input w-full min-h-[44px] rounded-xl px-3.5 text-[13.5px]"
        />
        <button
          type="submit"
          disabled={busy}
          className="btn-shimmer w-full min-h-[46px] px-4 rounded-xl calm-btn-primary text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          {busy && <Loader2 className="w-4 h-4 animate-spin" />}
          Save new password
        </button>
      </form>
    );
  }

  const handleResendConfirmation = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail || resendCooldown > 0 || busy) return;
    setBusy(true);
    setResendFeedback(null);
    const res = await resendSignupConfirmationEmail(cleanEmail);
    setBusy(false);
    if (res.error) {
      setResendFeedback({ ok: false, text: res.error });
    } else {
      setResendCooldown(30);
      setResendFeedback({ ok: true, text: res.message || 'Sent! Check your inbox and spam folder.' });
    }
  };

  if (emailConfirmPending) {
    return (
      <div className="space-y-4 text-center py-2" data-testid="auth-confirm-email-card">
        <div className="mx-auto w-14 h-14 rounded-2xl border border-[var(--sage-border)] bg-[var(--sage-soft)] flex items-center justify-center text-[var(--sage-strong)]">
          <MailCheck className="w-7 h-7" aria-hidden="true" />
        </div>

        <div className="space-y-1.5">
          <h3 className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
            Check your inbox
          </h3>
          <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed">
            We sent a confirmation link to{' '}
            <span className="font-semibold text-[var(--ink)] break-all">{email.trim()}</span>.
            Tap it to finish creating your account.
          </p>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--inset-well)] px-3.5 py-2.5 text-[12px] text-[var(--ink-secondary)] text-left leading-relaxed">
          <p>• Open the link in the <strong>same browser</strong> you signed up with.</p>
          <p className="mt-1">• Don&apos;t see it? Check your <strong>Spam / Promotions</strong> folder.</p>
        </div>

        {resendFeedback && (
          <p
            role={resendFeedback.ok ? 'status' : 'alert'}
            className={`rounded-xl border px-3.5 py-2 text-[12px] leading-snug ${
              resendFeedback.ok
                ? 'border-[var(--sage-border)] bg-[var(--sage-soft)] text-[var(--sage-strong)]'
                : 'border-[var(--terracotta-border)] bg-[var(--terracotta-soft)] text-[var(--terracotta)]'
            }`}
          >
            {resendFeedback.text}
          </p>
        )}

        <div className="grid gap-2 pt-1">
          <button
            type="button"
            disabled={resendCooldown > 0 || busy}
            onClick={() => void handleResendConfirmation()}
            className="w-full min-h-[44px] px-4 rounded-xl calm-btn-secondary text-[13px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {busy ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {resendCooldown > 0 ? `Resend email in ${resendCooldown}s` : 'Resend confirmation email'}
          </button>

          <button
            type="button"
            onClick={() => {
              setEmailConfirmPending(false);
              setEmailMode('signin');
              setResendFeedback(null);
              clearFeedback();
            }}
            className="min-h-[40px] text-[12.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Back to sign in
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Feedback banners */}
      {visibleError && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--terracotta-border)] bg-[var(--terracotta-soft)] px-3.5 py-2.5 text-[12px] text-[var(--terracotta)] flex items-start justify-between gap-2"
        >
          <span className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span className="leading-snug">{visibleError}</span>
          </span>
          <button
            type="button"
            onClick={clearFeedback}
            className="font-semibold underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {authMessage && !visibleError && (
        <div
          role="status"
          className="rounded-xl border border-[var(--sage-border)] bg-[var(--sage-soft)] px-3.5 py-2.5 text-[12px] text-[var(--sage-strong)] flex items-start gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span className="leading-snug">{authMessage}</span>
        </div>
      )}

      {/* Primary Method Tabs: Email | Phone */}
      <div
        role="tablist"
        aria-label="Sign-in method"
        className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--inset-well)] border border-[var(--border)]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'email'}
          data-testid="auth-tab-email"
          onClick={() => {
            setTab('email');
            clearFeedback();
          }}
          className={`min-h-[38px] rounded-lg text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-ui ${
            tab === 'email'
              ? 'bg-[var(--elevated)] text-[var(--ink)] border border-[var(--border-strong)] shadow-xs'
              : 'text-[var(--ink-secondary)] hover:text-[var(--ink)] border border-transparent'
          }`}
        >
          <Mail className="w-3.5 h-3.5" aria-hidden="true" />
          Email
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'phone'}
          data-testid="auth-tab-phone"
          onClick={() => {
            setTab('phone');
            clearFeedback();
          }}
          className={`min-h-[38px] rounded-lg text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-ui ${
            tab === 'phone'
              ? 'bg-[var(--elevated)] text-[var(--ink)] border border-[var(--border-strong)] shadow-xs'
              : 'text-[var(--ink-secondary)] hover:text-[var(--ink)] border border-transparent'
          }`}
        >
          <Phone className="w-3.5 h-3.5" aria-hidden="true" />
          Phone
        </button>
      </div>

      {/* Email Form */}
      {tab === 'email' && (
        <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-3">
          {emailMode !== 'forgot' ? (
            <div className="flex items-center gap-1.5 text-[11.5px]">
              {(
                [
                  { id: 'signin', label: 'Sign in' },
                  { id: 'signup', label: 'Create account' },
                  { id: 'otp', label: 'Email code' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  data-testid={`auth-email-mode-${m.id}`}
                  onClick={() => {
                    setEmailMode(m.id);
                    setEmailOtpSent(false);
                    setEmailOtpCode('');
                    clearFeedback();
                  }}
                  className={`px-2.5 py-1 rounded-full border cursor-pointer transition-ui whitespace-nowrap ${
                    emailMode === m.id
                      ? 'border-[var(--sage-border)] bg-[var(--sage-soft)] text-[var(--sage-strong)] font-medium'
                      : 'border-[var(--border)] bg-transparent text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setEmailMode('signin');
                clearFeedback();
              }}
              className="text-[12px] text-[var(--ink-secondary)] hover:text-[var(--ink)] inline-flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Back to sign in
            </button>
          )}

          {emailMode === 'signup' && (
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your name (optional)"
              aria-label="Your name"
              autoComplete="name"
              className="calm-input w-full min-h-[44px] rounded-xl px-3.5 text-[13.5px]"
            />
          )}

          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            aria-label="Email address"
            autoComplete="email"
            disabled={emailMode === 'otp' && emailOtpSent}
            data-testid="auth-email-input"
            className="calm-input w-full min-h-[44px] rounded-xl px-3.5 text-[13.5px] disabled:opacity-60"
          />

          {(emailMode === 'signin' || emailMode === 'signup') && (
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={emailMode === 'signup' ? 'Create password (min 6 chars)' : 'Password'}
                aria-label="Password"
                autoComplete={emailMode === 'signup' ? 'new-password' : 'current-password'}
                data-testid="auth-password-input"
                className="calm-input w-full min-h-[44px] rounded-xl pl-3.5 pr-11 text-[13.5px]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          )}

          {emailMode === 'signin' && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setEmailMode('forgot');
                  clearFeedback();
                }}
                className="text-[11.5px] text-[var(--ink-secondary)] hover:text-[var(--sage-strong)] cursor-pointer transition-colors"
              >
                Forgot password?
              </button>
            </div>
          )}

          {emailMode === 'otp' && emailOtpSent && (
            <div className="space-y-1.5">
              <input
                type="text"
                inputMode="numeric"
                value={emailOtpCode}
                onChange={(e) => setEmailOtpCode(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
                placeholder="6-digit verification code"
                aria-label="Email verification code"
                autoComplete="one-time-code"
                data-testid="auth-email-otp-input"
                className="calm-input num tracking-[0.2em] text-center w-full min-h-[44px] rounded-xl px-3.5 text-[15px]"
              />
              <div className="flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
                <button
                  type="button"
                  onClick={() => {
                    setEmailOtpSent(false);
                    setEmailOtpCode('');
                  }}
                  className="hover:text-[var(--ink)] cursor-pointer"
                >
                  Change email
                </button>
                <button
                  type="button"
                  disabled={resendCooldown > 0 || busy}
                  onClick={() => void onRequestEmailOtp(email.trim()).then((r) => !r.error && setResendCooldown(30))}
                  className="hover:text-[var(--sage-strong)] disabled:opacity-50 cursor-pointer"
                >
                  {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend code'}
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={!configured || busy}
            data-testid="auth-email-submit"
            className="btn-shimmer w-full min-h-[46px] px-4 rounded-xl calm-btn-primary text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 active:scale-[0.98] transition-ui"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            {emailMode === 'signin'
              ? 'Sign in'
              : emailMode === 'signup'
              ? 'Create account'
              : emailMode === 'forgot'
              ? 'Send reset link'
              : emailOtpSent
              ? 'Verify & sign in'
              : 'Send email code'}
          </button>
        </form>
      )}

      {/* Phone SMS OTP Form */}
      {tab === 'phone' && (
        <form onSubmit={(e) => void handlePhoneSubmit(e)} className="space-y-3">
          {providerStatus.checked && !providerStatus.phone && (
            <p className="rounded-xl border border-[var(--amber-border)] bg-[var(--amber-soft)] px-3 py-2 text-[11.5px] text-[var(--amber)] leading-snug">
              Phone SMS verification requires an SMS provider (Twilio / Vonage / MessageBird) enabled in Supabase → Authentication → Providers → Phone.
            </p>
          )}

          <div className="flex gap-2">
            <select
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              disabled={phoneOtpSent}
              aria-label="Country code"
              className="calm-input min-h-[44px] rounded-xl px-2.5 text-[12.5px] num shrink-0 cursor-pointer disabled:opacity-60"
            >
              {COUNTRY_CODES.map((c) => (
                <option key={c.code} value={c.code} className="bg-[#121826] text-[#F1F5F9]">
                  {c.label}
                </option>
              ))}
            </select>

            <input
              type="tel"
              required
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              placeholder="98765 43210"
              aria-label="Phone number"
              autoComplete="tel-national"
              disabled={phoneOtpSent}
              data-testid="auth-phone-input"
              className="calm-input flex-1 min-w-0 min-h-[44px] rounded-xl px-3.5 text-[13.5px] num disabled:opacity-60"
            />
          </div>

          {phoneOtpSent && (
            <div className="space-y-1.5">
              <input
                type="text"
                inputMode="numeric"
                value={phoneOtpCode}
                onChange={(e) => setPhoneOtpCode(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
                placeholder="6-digit SMS code"
                aria-label="SMS verification code"
                autoComplete="one-time-code"
                data-testid="auth-phone-otp-input"
                className="calm-input num tracking-[0.2em] text-center w-full min-h-[44px] rounded-xl px-3.5 text-[15px]"
              />
              <div className="flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
                <button
                  type="button"
                  onClick={() => {
                    setPhoneOtpSent(false);
                    setPhoneOtpCode('');
                  }}
                  className="hover:text-[var(--ink)] cursor-pointer"
                >
                  Change number
                </button>
                <button
                  type="button"
                  disabled={resendCooldown > 0 || busy}
                  onClick={() =>
                    void onRequestPhoneOtp(fullPhoneE164()).then((r) => !r.error && setResendCooldown(30))
                  }
                  className="hover:text-[var(--sage-strong)] disabled:opacity-50 cursor-pointer"
                >
                  {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend SMS'}
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={!configured || busy}
            data-testid="auth-phone-submit"
            className="btn-shimmer w-full min-h-[46px] px-4 rounded-xl calm-btn-primary text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 active:scale-[0.98] transition-ui"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            {phoneOtpSent ? 'Verify & sign in' : 'Send verification code'}
          </button>
        </form>
      )}

      {/* Divider + Google OAuth */}
      <div className="relative py-1">
        <div className="absolute inset-0 flex items-center" aria-hidden="true">
          <div className="w-full border-t border-[var(--border-subtle)]" />
        </div>
        <div className="relative flex justify-center">
          <span className="px-2.5 bg-[var(--surface-solid)] text-[10.5px] uppercase tracking-[0.08em] text-[var(--ink-muted)]">
            or
          </span>
        </div>
      </div>

      <button
        type="button"
        disabled={!configured || busy}
        onClick={() => void handleGoogleClick()}
        data-testid="auth-google-btn"
        className="w-full min-h-[46px] px-4 rounded-xl calm-btn-secondary text-[13px] font-medium inline-flex items-center justify-center gap-2.5 transition-ui cursor-pointer disabled:opacity-50 active:scale-[0.98]"
      >
        <GoogleGlyph className="w-[17px] h-[17px]" />
        <span>Continue with Google</span>
        {providerStatus.checked && !providerStatus.google && (
          <span className="text-[10px] px-1.5 py-0.5 rounded-full border border-[var(--amber-border)] bg-[var(--amber-soft)] text-[var(--amber)] leading-none">
            Setup needed
          </span>
        )}
      </button>

      {!configured && (
        <p className="text-[11px] text-[var(--amber)] leading-snug">
          Supabase environment variables are not configured yet — you can explore in Guest mode locally.
        </p>
      )}
    </div>
  );
}
