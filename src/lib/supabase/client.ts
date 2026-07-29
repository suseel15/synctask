// Browser-side Supabase client.
//
// Uses NEXT_PUBLIC_SUPABASE_URL + NEXT_PUBLIC_SUPABASE_ANON_KEY — these are
// SAFE to expose to the browser because Supabase enforces Row-Level Security
// (RLS) at the database level. The anon key only lets a user read/write rows
// they're authorized to access via RLS policies; it cannot bypass RLS.
//
// For admin-privileged operations (scheduled jobs, RLS bypass) use the
// server client in lib/supabase/server.ts which uses the service_role key.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

let _client: SupabaseClient | null = null;

/**
 * Returns the singleton browser Supabase client, or null if env vars are not
 * configured. Callers should null-check the result and fall back to mock data
 * (which is what the demo app does).
 */
export function getBrowserClient(): SupabaseClient | null {
  if (!url || !anonKey) return null;
  if (!_client) {
    _client = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
      realtime: {
        params: { eventsPerSecond: 10 },
      },
    });
  }
  return _client;
}

export const browserSupabase = getBrowserClient();

export const isSupabaseConfigured = Boolean(url && anonKey);
