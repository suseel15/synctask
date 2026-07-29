// Server-side Supabase client.
//
// Uses SUPABASE_SERVICE_ROLE_KEY — this key BYPASSES Row-Level Security and
// must NEVER be exposed to the browser. It is loaded here in a server-only
// module (Next.js Server Components, API routes, server actions) and the key
// is not bundled into client JS.
//
// Use cases:
//   - Scheduled jobs (e.g. midnight archiving of usage_snapshots →
//     daily_usage_archive) that run with no user session
//   - Admin-privileged writes (e.g. admin revoking a member's monitoring
//     consent — the admin's own session RLS would let them do this, but the
//     service_role provides a guaranteed path)
//   - Internal data migrations / backfills
//
// For all user-scoped reads/writes, prefer lib/supabase/client.ts which
// respects RLS for the logged-in user.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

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
  if (!url || !serviceRoleKey) return null;
  if (!_client) {
    _client = createClient(url, serviceRoleKey, {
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

export const isServiceRoleConfigured = Boolean(url && serviceRoleKey);
