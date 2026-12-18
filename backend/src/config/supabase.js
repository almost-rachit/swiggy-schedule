import { createClient } from '@supabase/supabase-js';
import { env } from './env.js';

let supabaseAdminClient = null;
let supabaseAnonClient = null;

/**
 * Server-side service-role client (for background workers & auth admin only).
 * Never expose to frontend or use to bypass user ownership on user routes.
 */
export function getSupabaseClient() {
  if (env.isDemoMode || !env.supabase.configured) {
    return null;
  }

  if (!supabaseAdminClient) {
    const key = env.supabase.serviceRoleKey || env.supabase.anonKey;
    supabaseAdminClient = createClient(env.supabase.url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  return supabaseAdminClient;
}

/**
 * Public anon client for auth operations (getUser, signInWithPassword, resetPassword).
 */
export function getSupabaseAnonClient() {
  if (env.isDemoMode || !env.supabase.configured) {
    return null;
  }

  if (!supabaseAnonClient) {
    supabaseAnonClient = createClient(env.supabase.url, env.supabase.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  return supabaseAnonClient;
}

/**
 * Per-request user-scoped Supabase client carrying the verified user's JWT.
 * Ensures PostgreSQL Row Level Security (auth.uid()) is enforced on every query.
 */
export function getSupabaseUserClient(accessToken) {
  if (env.isDemoMode || !env.supabase.configured || !accessToken) {
    return null;
  }

  return createClient(env.supabase.url, env.supabase.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}
