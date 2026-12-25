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

export async function signInWithGoogleOAuth(): Promise<{ error: string | null }> {
  const sb = getSupabaseClient();
  if (!sb) {
    return { error: 'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.' };
  }
  const redirectTo =
    typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : undefined;
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      queryParams: {
        access_type: 'online',
        prompt: 'select_account',
      },
    },
  });
  return { error: error ? error.message : null };
}

export async function signOutSupabase(): Promise<{ error: string | null }> {
  const sb = getSupabaseClient();
  if (!sb) return { error: null };
  const { error } = await sb.auth.signOut();
  return { error: error ? error.message : null };
}
