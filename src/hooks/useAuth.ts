import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  getSupabaseClient,
  isSupabaseConfigured,
  signInWithGoogleOAuth,
  signOutSupabase,
} from '../lib/supabase';
import type { AuthRole } from '../services/permissions';
import { clearSyncCache, type SupabaseUserSummary } from '../services/supabaseSync';

const GUEST_MODE_KEY = 'elohabit.guest.v1';

export interface AuthState {
  user: SupabaseUserSummary | null;
  role: AuthRole;
  loading: boolean;
  guestAcknowledged: boolean;
  authError: string | null;
  configured: boolean;
  signInWithGoogle: () => Promise<void>;
  continueAsGuest: () => void;
  signOut: () => Promise<void>;
  clearAuthError: () => void;
}

function mapSessionUser(session: Session | null): SupabaseUserSummary | null {
  const u = session?.user;
  if (!u) return null;
  const meta = (u.user_metadata ?? {}) as Record<string, unknown>;
  const name =
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta.name === 'string' && meta.name.trim()) ||
    u.email?.split('@')[0] ||
    'Member';
  const avatar =
    (typeof meta.avatar_url === 'string' && meta.avatar_url) ||
    (typeof meta.picture === 'string' && meta.picture) ||
    null;
  return {
    id: u.id,
    email: u.email ?? null,
    displayName: name,
    avatarUrl: avatar && /^https:\/\//i.test(avatar) ? avatar : null,
  };
}

function readGuestFlag(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(GUEST_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

export function useAuth(): AuthState {
  const [user, setUser] = useState<SupabaseUserSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [guestAcknowledged, setGuestAcknowledged] = useState<boolean>(() => readGuestFlag());
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const sb = getSupabaseClient();
    if (!sb) {
      setLoading(false);
      return;
    }

    let mounted = true;
    void sb.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;
      if (error) {
        setAuthError(error.message);
      }
      setUser(mapSessionUser(data.session));
      setLoading(false);
    });

    const { data: sub } = sb.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      const mapped = mapSessionUser(session);
      setUser(mapped);
      if (mapped) {
        try {
          window.localStorage.removeItem(GUEST_MODE_KEY);
        } catch {
          // Ignore storage error
        }
        setGuestAcknowledged(true);
      } else {
        clearSyncCache();
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    const { error } = await signInWithGoogleOAuth();
    if (error) setAuthError(error);
  }, []);

  const continueAsGuest = useCallback(() => {
    setAuthError(null);
    try {
      window.localStorage.setItem(GUEST_MODE_KEY, '1');
    } catch {
      // Ignore storage error
    }
    setGuestAcknowledged(true);
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    const { error } = await signOutSupabase();
    if (error) {
      setAuthError(error);
      return;
    }
    clearSyncCache();
    setUser(null);
    try {
      window.localStorage.removeItem(GUEST_MODE_KEY);
    } catch {
      // Ignore
    }
    setGuestAcknowledged(false);
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return {
    user,
    role: user ? 'member' : 'guest',
    loading,
    guestAcknowledged,
    authError,
    configured: isSupabaseConfigured,
    signInWithGoogle,
    continueAsGuest,
    signOut,
    clearAuthError,
  };
}
