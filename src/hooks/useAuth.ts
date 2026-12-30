import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  fetchAuthProviderStatus,
  friendlyAuthError,
  getSupabaseClient,
  isSupabaseConfigured,
  sendEmailOtp,
  sendPasswordResetEmail,
  sendPhoneOtp,
  signInWithEmailPassword,
  signInWithGoogleOAuth,
  signOutSupabase,
  signUpWithEmailPassword,
  updateUserPassword,
  verifyEmailOtp,
  verifyPhoneOtp,
  type AuthActionResult,
  type AuthProviderStatus,
} from '../lib/supabase';
import type { AuthRole } from '../services/permissions';
import type { SupabaseUserSummary } from '../services/supabaseSync';

const GUEST_MODE_KEY = 'elohabit.guest.session.v1';
const LEGACY_GUEST_MODE_KEY = 'elohabit.guest.v1';

export interface AuthState {
  user: SupabaseUserSummary | null;
  role: AuthRole;
  loading: boolean;
  guestAcknowledged: boolean;
  authError: string | null;
  authMessage: string | null;
  passwordRecovery: boolean;
  configured: boolean;
  providerStatus: AuthProviderStatus;
  signInWithGoogle: () => Promise<AuthActionResult>;
  signInWithEmail: (email: string, password: string) => Promise<AuthActionResult>;
  signUpWithEmail: (email: string, password: string, displayName?: string) => Promise<AuthActionResult>;
  requestPasswordReset: (email: string) => Promise<AuthActionResult>;
  completePasswordRecovery: (newPassword: string) => Promise<AuthActionResult>;
  dismissPasswordRecovery: () => void;
  requestEmailOtp: (email: string) => Promise<AuthActionResult>;
  confirmEmailOtp: (email: string, token: string) => Promise<AuthActionResult>;
  requestPhoneOtp: (phoneE164: string) => Promise<AuthActionResult>;
  confirmPhoneOtp: (phoneE164: string, token: string) => Promise<AuthActionResult>;
  continueAsGuest: () => void;
  signOut: () => Promise<{ error: string | null }>;
  clearAuthError: () => void;
  clearAuthMessage: () => void;
}

function mapSessionUser(session: Session | null): SupabaseUserSummary | null {
  const u = session?.user;
  if (!u) return null;
  const meta = (u.user_metadata ?? {}) as Record<string, unknown>;
  const explicitName =
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta.name === 'string' && meta.name.trim()) ||
    null;
  const name =
    explicitName ||
    u.email?.split('@')[0] ||
    (u.phone ? `Member ${u.phone.slice(-4)}` : 'Member');
  const avatar =
    (typeof meta.avatar_url === 'string' && meta.avatar_url) ||
    (typeof meta.picture === 'string' && meta.picture) ||
    null;
  return {
    id: u.id,
    email: u.email ?? null,
    phone: u.phone ?? null,
    displayName: name,
    givenName: explicitName,
    avatarUrl: avatar && /^https:\/\//i.test(avatar) ? avatar : null,
  };
}

function readGuestFlag(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    return (
      window.localStorage.getItem(GUEST_MODE_KEY) === '1' ||
      window.sessionStorage.getItem(GUEST_MODE_KEY) === '1'
    );
  } catch {
    return false;
  }
}

export function useAuth(): AuthState {
  const [user, setUser] = useState<SupabaseUserSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [guestAcknowledged, setGuestAcknowledged] = useState<boolean>(() => readGuestFlag());
  const [authError, setAuthError] = useState<string | null>(null);
  const [authMessage, setAuthMessage] = useState<string | null>(null);
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const [providerStatus, setProviderStatus] = useState<AuthProviderStatus>({
    google: true,
    email: true,
    phone: true,
    checked: false,
  });

  useEffect(() => {
    let active = true;
    void fetchAuthProviderStatus().then((status) => {
      if (active) setProviderStatus(status);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const sb = getSupabaseClient();
    if (!sb) {
      setLoading(false);
      return;
    }

    let mounted = true;
    // Auth events repeat (token refresh, tab focus). Keep the same object unless something changed,
    // otherwise everything that depends on `user` restarts each time.
    const updateUser = (next: SupabaseUserSummary | null) =>
      setUser((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    // Detect PKCE OAuth/email error params returned in URL query or hash
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const urlErr =
        urlParams.get('error_description') ||
        hashParams.get('error_description') ||
        urlParams.get('error') ||
        hashParams.get('error');
      if (urlErr) {
        setAuthError(friendlyAuthError(urlErr)); // URLSearchParams already decoded it
        try {
          urlParams.delete('error');
          urlParams.delete('error_code');
          urlParams.delete('error_description');
          const nextSearch = urlParams.toString();
          const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`;
          window.history.replaceState({}, document.title, cleanUrl);
        } catch {
          // Ignore history replace errors
        }
      }
    }

    void sb.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;
      if (error) {
        setAuthError(friendlyAuthError(error.message));
      }
      updateUser(mapSessionUser(data.session));
      setLoading(false);
    });

    const { data: sub } = sb.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecovery(true);
      }
      const mapped = mapSessionUser(session);
      updateUser(mapped);
      if (mapped) {
        try {
          window.localStorage.removeItem(GUEST_MODE_KEY);
          window.sessionStorage.removeItem(GUEST_MODE_KEY);
          window.localStorage.removeItem(LEGACY_GUEST_MODE_KEY);
        } catch {
          // Ignore storage error
        }
        setGuestAcknowledged(true);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const wrap = useCallback(async (fn: () => Promise<AuthActionResult>): Promise<AuthActionResult> => {
    setAuthError(null);
    setAuthMessage(null);
    const result = await fn();
    if (result.error) setAuthError(result.error);
    if (result.message) setAuthMessage(result.message);
    return result;
  }, []);

  const signInWithGoogle = useCallback(() => wrap(signInWithGoogleOAuth), [wrap]);
  const signInWithEmail = useCallback(
    (email: string, password: string) => wrap(() => signInWithEmailPassword(email, password)),
    [wrap]
  );
  const signUpWithEmail = useCallback(
    (email: string, password: string, displayName?: string) =>
      wrap(() => signUpWithEmailPassword(email, password, displayName)),
    [wrap]
  );
  const requestPasswordReset = useCallback(
    (email: string) => wrap(() => sendPasswordResetEmail(email)),
    [wrap]
  );
  const completePasswordRecovery = useCallback(
    async (newPassword: string) => {
      const res = await wrap(() => updateUserPassword(newPassword));
      if (!res.error) setPasswordRecovery(false);
      return res;
    },
    [wrap]
  );
  const dismissPasswordRecovery = useCallback(() => setPasswordRecovery(false), []);
  const requestEmailOtp = useCallback((email: string) => wrap(() => sendEmailOtp(email)), [wrap]);
  const confirmEmailOtp = useCallback(
    (email: string, token: string) => wrap(() => verifyEmailOtp(email, token)),
    [wrap]
  );
  const requestPhoneOtp = useCallback((phone: string) => wrap(() => sendPhoneOtp(phone)), [wrap]);
  const confirmPhoneOtp = useCallback(
    (phone: string, token: string) => wrap(() => verifyPhoneOtp(phone, token)),
    [wrap]
  );

  const continueAsGuest = useCallback(() => {
    setAuthError(null);
    setAuthMessage(null);
    try {
      window.localStorage.setItem(GUEST_MODE_KEY, '1');
      window.sessionStorage.setItem(GUEST_MODE_KEY, '1');
    } catch {
      // Ignore storage error
    }
    setGuestAcknowledged(true);
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    setAuthMessage(null);
    const { error } = await signOutSupabase();
    if (error) {
      setAuthError(error);
      return { error };
    }
    setUser(null);
    setPasswordRecovery(false);
    try {
      window.localStorage.removeItem(GUEST_MODE_KEY);
      window.sessionStorage.removeItem(GUEST_MODE_KEY);
      window.localStorage.removeItem(LEGACY_GUEST_MODE_KEY);
    } catch {
      // Ignore
    }
    setGuestAcknowledged(false);
    return { error: null };
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);
  const clearAuthMessage = useCallback(() => setAuthMessage(null), []);

  return {
    user,
    role: user ? 'member' : 'guest',
    loading,
    guestAcknowledged,
    authError,
    authMessage,
    passwordRecovery,
    configured: isSupabaseConfigured,
    providerStatus,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    requestPasswordReset,
    completePasswordRecovery,
    dismissPasswordRecovery,
    requestEmailOtp,
    confirmEmailOtp,
    requestPhoneOtp,
    confirmPhoneOtp,
    continueAsGuest,
    signOut,
    clearAuthError,
    clearAuthMessage,
  };
}
