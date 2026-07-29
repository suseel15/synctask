// Browser-side Supabase client.
//
// Uses NEXT_PUBLIC_SUPABASE_URL + NEXT_PUBLIC_SUPABASE_ANON_KEY — these are
// SAFE to expose to the browser because Supabase enforces Row-Level Security
// (RLS) at the database level. The anon key only lets a user read/write rows
// they're authorized to access via RLS policies; it cannot bypass RLS.
//
// For admin-privileged operations (scheduled jobs, RLS bypass) use the
// server client in lib/supabase/server.ts which uses the service_role key.
//
// DEMO MODE DETECTION:
//   When NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY are unset,
//   empty, or still set to the .env.example placeholder ("your-project-ref"
//   / "your-anon-public-key"), the app runs in DEMO MODE: the Zustand store
//   drives everything in-memory from lib/mock-data.ts and the Supabase
//   network layer is short-circuited. This is what powers the no-config
//   preview — fill in real keys in .env.local to flip to LIVE MODE.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const PLACEHOLDER_URL_TOKENS = ["your-project-ref", "example.supabase.co"];
const PLACEHOLDER_KEY_TOKENS = ["your-anon-public-key", "your-service-role-key", "your-gemini-api-key"];

function isRealValue(v?: string, placeholders: string[] = []): boolean {
  if (!v) return false;
  const trimmed = v.trim();
  if (!trimmed) return false;
  return !placeholders.some((p) => trimmed.toLowerCase().includes(p.toLowerCase()));
}

export const isSupabaseConfigured =
  isRealValue(url, PLACEHOLDER_URL_TOKENS) && isRealValue(anonKey, PLACEHOLDER_KEY_TOKENS);

let _client: SupabaseClient | null = null;

/**
 * Returns the singleton browser Supabase client, or null if env vars are not
 * configured (or are still set to placeholders). Callers should null-check
 * the result and fall back to mock data (which is what the demo app does).
 */
export function getBrowserClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!_client) {
    _client = createClient(url as string, anonKey as string, {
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
