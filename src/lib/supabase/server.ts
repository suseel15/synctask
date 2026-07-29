// Server-side Supabase client.
//
// Uses SUPABASE_SERVICE_ROLE_KEY — this key BYPASSES Row-Level Security and
// must NEVER be exposed to the browser. It is loaded here in a server-only
// module (Next.js Server Components, API routes, server actions) and the key
// is not bundled into client JS.
//
// Use cases:
//   - /api/ai/missed-task: fetches a consenting member's app_usage rows
//     server-side (RLS would normally block admins from reading members'
//     rows directly via the browser client; the service-role key bypasses
//     RLS, but the route re-verifies monitoring_consent = true before
//     returning any data to the AI)
//   - Scheduled jobs (e.g. midnight archiving of usage_snapshots →
//     daily_usage_archive) that run with no user session
//   - Internal data migrations / backfills
//
// For all user-scoped reads/writes, prefer lib/supabase/client.ts which
// respects RLS for the logged-in user.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const PLACEHOLDER_URL_TOKENS = ["your-project-ref", "example.supabase.co"];
const PLACEHOLDER_KEY_TOKENS = ["your-anon-public-key", "your-service-role-key", "your-gemini-api-key"];

function isRealValue(v?: string, placeholders: string[] = []): boolean {
  if (!v) return false;
  const trimmed = v.trim();
  if (!trimmed) return false;
  return !placeholders.some((p) => trimmed.toLowerCase().includes(p.toLowerCase()));
}

export const isServiceRoleConfigured =
  isRealValue(url, PLACEHOLDER_URL_TOKENS) && isRealValue(serviceRoleKey, PLACEHOLDER_KEY_TOKENS);

let _client: SupabaseClient | null = null;

/**
 * Returns the service-role Supabase client, or null if env vars are missing.
 * Throws if called from the browser bundle (defensive — the key should never
 * be reachable there, but this guards against misconfiguration).
 */
export function getServerClient(): SupabaseClient | null {
  if (typeof window !== "undefined") {
    throw new Error(
      "[supabase/server] getServerClient() called from the browser. " +
      "The service_role key must never be exposed to the client. " +
      "Use lib/supabase/client.ts instead."
    );
  }
  if (!isServiceRoleConfigured) return null;
  if (!_client) {
    _client = createClient(url as string, serviceRoleKey as string, {
      auth: {
        // The service-role key doesn't need session persistence — it bypasses
        // auth entirely.
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return _client;
}

export const serverSupabase = getServerClient();
