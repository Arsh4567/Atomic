import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl =
  typeof import.meta !== 'undefined' ? (import.meta.env?.VITE_SUPABASE_URL as string | undefined) : undefined;
const supabasePublishableKey =
  typeof import.meta !== 'undefined'
    ? ((import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env?.VITE_SUPABASE_ANON_KEY) as
        | string
        | undefined)
    : undefined;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabasePublishableKey &&
    /^https?:\/\//.test(supabaseUrl) &&
    !supabaseUrl.includes('YOUR_PROJECT_REF')
);

export interface AuthProviderStatus {
  google: boolean;
  email: boolean;
  phone: boolean;
  checked: boolean;
}

export interface AuthActionResult {
  error: string | null;
  message?: string | null;
  needsEmailConfirmation?: boolean;
}

let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured || !supabaseUrl || !supabasePublishableKey) {
    return null;
  }
  if (!client) {
    client = createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    });
  }
  return client;
}

/** Login token for our own /api endpoints. `null` when nobody is signed in. */
export async function getAccessToken(): Promise<string | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session?.access_token ?? null;
}

function getSafeRedirectUrl(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  return `${window.location.origin}/`;
}

export function friendlyAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('code verifier') || lower.includes('pkce')) {
    return 'This confirmation link was opened in a different browser or app. Sign in on the same browser you signed up with, or resend the email below.';
  }
  if (lower.includes('provider is not enabled') || lower.includes('unsupported provider')) {
    return 'This sign-in method is disabled in Supabase. Turn it on under Supabase Dashboard → Authentication → Providers.';
  }
  if (lower.includes('redirect') && (lower.includes('not allowed') || lower.includes('invalid'))) {
    return 'This website URL is not allowed in Supabase yet. Add it under Supabase → Authentication → URL Configuration → Redirect URLs.';
  }
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password. Try again or use "Forgot password?".';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please confirm your email address from the inbox link before signing in. You can resend it below.';
  }
  if (lower.includes('user already registered')) {
    return 'An account with this email already exists. Switch to "Sign in" or use "Forgot password?".';
  }
  if (lower.includes('sms') && (lower.includes('provider') || lower.includes('unsupported') || lower.includes('disabled'))) {
    return 'SMS provider is not configured in Supabase yet. Enable Twilio/MessageBird/Vonage under Supabase → Auth → Providers → Phone.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests') || lower.includes('email rate limit')) {
    return 'Email limit reached (Supabase free SMTP allows only a few emails/hour). Wait a bit, or add custom SMTP (e.g. Resend) in Supabase settings.';
  }
  if (lower.includes('otp_expired') || lower.includes('token has expired') || lower.includes('invalid')) {
    return message.includes('expired')
      ? 'That link or code expired. Request a fresh one and try again.'
      : message;
  }
  return message;
}

export async function fetchAuthProviderStatus(): Promise<AuthProviderStatus> {
  if (!isSupabaseConfigured || !supabaseUrl || !supabasePublishableKey) {
    return { google: false, email: false, phone: false, checked: true };
  }
  try {
    const res = await fetch(`${supabaseUrl.replace(/\/+$/, '')}/auth/v1/settings`, {
      headers: { apikey: supabasePublishableKey },
    });
    if (!res.ok) {
      return { google: true, email: true, phone: true, checked: false };
    }
    const data = (await res.json()) as {
      external?: { google?: boolean; email?: boolean; phone?: boolean };
    };
    return {
      google: Boolean(data.external?.google),
      email: data.external?.email !== false,
      phone: Boolean(data.external?.phone),
      checked: true,
    };
  } catch {
    return { google: true, email: true, phone: true, checked: false };
  }
}

export async function signInWithGoogleOAuth(): Promise<AuthActionResult> {
  const sb = getSupabaseClient();
  if (!sb) {
    return { error: 'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.' };
  }
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: getSafeRedirectUrl(),
      queryParams: {
        access_type: 'online',
        prompt: 'select_account',
      },
    },
  });
  return { error: error ? friendlyAuthError(error.message) : null };
}

export async function signInWithEmailPassword(
  email: string,
  password: string
): Promise<AuthActionResult> {
  const sb = getSupabaseClient();
  if (!sb) return { error: 'Supabase is not configured.' };
  const { error } = await sb.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  return { error: error ? friendlyAuthError(error.message) : null };
}

export async function signUpWithEmailPassword(
  email: string,
  password: string,
  displayName?: string
): Promise<AuthActionResult> {
  const sb = getSupabaseClient();
  if (!sb) return { error: 'Supabase is not configured.' };
  const cleanName = displayName?.trim() || undefined;
  const { data, error } = await sb.auth.signUp({
    email: email.trim(),
    password,
    options: {
      emailRedirectTo: getSafeRedirectUrl(),
      ...(cleanName ? { data: { full_name: cleanName } } : {}),
    },
  });
  if (error) return { error: friendlyAuthError(error.message) };
  if (!data.session) {
    return {
      error: null,
      needsEmailConfirmation: true,
      message: 'We sent a confirmation link to your email.',
    };
  }
  return { error: null, message: 'Account created and signed in.' };
}

export async function resendSignupConfirmationEmail(email: string): Promise<AuthActionResult> {
  const sb = getSupabaseClient();
  if (!sb) return { error: 'Supabase is not configured.' };
  const { error } = await sb.auth.resend({
    type: 'signup',
    email: email.trim(),
    options: {
      emailRedirectTo: getSafeRedirectUrl(),
    },
  });
  if (error) return { error: friendlyAuthError(error.message) };
  return { error: null, message: 'Confirmation email sent again. Check your inbox and spam folder.' };
}

export async function sendPasswordResetEmail(email: string): Promise<AuthActionResult> {
  const sb = getSupabaseClient();
  if (!sb) return { error: 'Supabase is not configured.' };
  const { error } = await sb.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: getSafeRedirectUrl(),
  });
  if (error) return { error: friendlyAuthError(error.message) };
  return {
    error: null,
    message: 'Password reset link sent. Check your email inbox.',
  };
}

export async function updateUserPassword(newPassword: string): Promise<AuthActionResult> {
  const sb = getSupabaseClient();
  if (!sb) return { error: 'Supabase is not configured.' };
  const { error } = await sb.auth.updateUser({ password: newPassword });
  if (error) return { error: friendlyAuthError(error.message) };
  return { error: null, message: 'Password updated successfully.' };
}

export async function sendEmailOtp(email: string): Promise<AuthActionResult> {
  const sb = getSupabaseClient();
  if (!sb) return { error: 'Supabase is not configured.' };
  const { error } = await sb.auth.signInWithOtp({
    email: email.trim(),
    options: {
      emailRedirectTo: getSafeRedirectUrl(),
    },
  });
  if (error) return { error: friendlyAuthError(error.message) };
  return {
    error: null,
    message: 'Sign-in link and verification code sent to your email.',
  };
}

export async function verifyEmailOtp(email: string, token: string): Promise<AuthActionResult> {
  const sb = getSupabaseClient();
  if (!sb) return { error: 'Supabase is not configured.' };
  const { error } = await sb.auth.verifyOtp({
    email: email.trim(),
    token: token.trim(),
    type: 'email',
  });
  return { error: error ? friendlyAuthError(error.message) : null };
}

export async function sendPhoneOtp(phoneE164: string): Promise<AuthActionResult> {
  const sb = getSupabaseClient();
  if (!sb) return { error: 'Supabase is not configured.' };
  const { error } = await sb.auth.signInWithOtp({
    phone: phoneE164.trim(),
  });
  if (error) return { error: friendlyAuthError(error.message) };
  return {
    error: null,
    message: 'Verification code sent via SMS.',
  };
}

export async function verifyPhoneOtp(phoneE164: string, token: string): Promise<AuthActionResult> {
  const sb = getSupabaseClient();
  if (!sb) return { error: 'Supabase is not configured.' };
  const { error } = await sb.auth.verifyOtp({
    phone: phoneE164.trim(),
    token: token.trim(),
    type: 'sms',
  });
  return { error: error ? friendlyAuthError(error.message) : null };
}

export async function signOutSupabase(): Promise<{ error: string | null }> {
  const sb = getSupabaseClient();
  if (!sb) return { error: null };
  const { error } = await sb.auth.signOut();
  return { error: error ? error.message : null };
}
