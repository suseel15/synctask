// ============================================================================
// Server-side admin usage fetcher
// ============================================================================
// Used by /api/ai/missed-task to fetch a member's app_usage rows during a
// task window. The fetch uses the service_role client (bypasses RLS) but
// only after re-verifying that:
//   1. The caller is authenticated (Supabase session)
//   2. The caller is the admin of a team where the target member is active
//   3. The target member has monitoring_consent = true (LIVE check, not
//      cached — consent can be revoked between two requests)
//
// Returns the aggregated watchlist minutes + per-app breakdown, or null if
// any check fails. The caller (/api/ai/missed-task) treats null as a 403.
// ============================================================================

import { NextRequest } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const PLACEHOLDER_TOKENS = ["your-project-ref", "your-anon-public-key", "your-service-role-key", "example.supabase.co"];

function isRealValue(v?: string): boolean {
  if (!v) return false;
  const trimmed = v.trim();
  if (!trimmed) return false;
  return !PLACEHOLDER_TOKENS.some((p) => trimmed.toLowerCase().includes(p.toLowerCase()));
}

function getServerClient(): SupabaseClient | null {
  if (!isRealValue(url) || !isRealValue(serviceRoleKey)) return null;
  return createClient(url as string, serviceRoleKey as string, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getAnonClient(): SupabaseClient | null {
  if (!isRealValue(url) || !isRealValue(anonKey)) return null;
  return createClient(url as string, anonKey as string, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export interface MemberUsageWindow {
  watchlistApps: { app: string; minutes: number }[];
  totalWatchlistMinutes: number;
}

/**
 * Authenticates the caller via the Authorization header (Supabase access
 * token), verifies admin status + member consent, then fetches the member's
 * app_usage rows during [taskCreatedAt, taskDueDate | now] and aggregates
 * watchlist minutes.
 *
 * Returns null if any check fails — caller should treat as 403.
 */
export async function fetchMemberUsageDuringWindow(
  req: NextRequest,
  opts: {
    memberUserId: string;
    taskTitle: string;
    taskCreatedAt: string;
    taskDueDate: string | null;
  }
): Promise<MemberUsageWindow | null> {
  const server = getServerClient();
  const anon = getAnonClient();
  if (!server || !anon) return null;

  // 1. Authenticate the caller
  const authHeader = req.headers.get("authorization");
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;
  if (!token) return null;

  const { data: userData, error: userErr } = await anon.auth.getUser(token);
  if (userErr || !userData.user) return null;
  const adminId = userData.user.id;

  // 2. Verify admin status + member consent
  // Find any team where this admin is admin AND the target user is an active
  // member with monitoring_consent = true.
  const { data: teamMemberRow, error: tmErr } = await server
    .from("team_members")
    .select("id, team_id, status, monitoring_consent, team:teams(id, name, watchlist_apps, admin_id)")
    .eq("user_id", opts.memberUserId)
    .eq("status", "active")
    .eq("monitoring_consent", true)
    .limit(5);
  if (tmErr || !teamMemberRow || teamMemberRow.length === 0) return null;

  // Pick the team where the caller is the admin
  const qualifying = teamMemberRow.find((row: any) => {
    const t = Array.isArray(row.team) ? row.team[0] : row.team;
    return t && t.admin_id === adminId;
  });
  if (!qualifying) return null;
  const team = Array.isArray((qualifying as any).team) ? (qualifying as any).team[0] : (qualifying as any).team;
  if (!team) return null;

  const watchlist: string[] = Array.isArray(team.watchlist_apps) ? team.watchlist_apps : [];

  // 3. Compute the time window
  const start = new Date(opts.taskCreatedAt);
  const end = opts.taskDueDate ? new Date(opts.taskDueDate) : new Date();
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) return null;

  // app_usage is keyed by date (one row per user/date/package_id). To get the
  // window sum we sum time_used_today_minutes across all rows with date in
  // [start..end] for the watchlist apps. This is approximate (per-day totals
  // rather than hour-granular) but matches what the admin sees in the UI.
  const startDate = start.toISOString().slice(0, 10);
  const endDate = end.toISOString().slice(0, 10);

  const { data: usageRows, error: usageErr } = await server
    .from("app_usage")
    .select("app_name, time_used_today_minutes, date")
    .eq("user_id", opts.memberUserId)
    .gte("date", startDate)
    .lte("date", endDate);
  if (usageErr || !usageRows) return null;

  // 4. Aggregate watchlist minutes
  const perApp: Record<string, number> = {};
  for (const row of usageRows) {
    if (!watchlist.includes(row.app_name)) continue;
    perApp[row.app_name] = (perApp[row.app_name] ?? 0) + (row.time_used_today_minutes ?? 0);
  }
  const watchlistApps = Object.entries(perApp).map(([app, minutes]) => ({ app, minutes }));
  const totalWatchlistMinutes = watchlistApps.reduce((sum, a) => sum + a.minutes, 0);

  return { watchlistApps, totalWatchlistMinutes };
}

/**
 * Convenience helper for the live route — wraps fetchMemberUsageDuringWindow
 * and returns a friendly 403 response if the caller is not authorized.
 */
export async function requireAdminUsageWindow(
  req: NextRequest,
  opts: {
    memberUserId: string;
    taskTitle: string;
    taskCreatedAt: string;
    taskDueDate: string | null;
  }
): Promise<{ data: MemberUsageWindow | null; error: Response | null }> {
  const data = await fetchMemberUsageDuringWindow(req, opts);
  if (!data) {
    return {
      data: null,
      error: new Response(
        JSON.stringify({ error: "Not authorized — admin status or member consent not verified" }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      ),
    };
  }
  return { data, error: null };
}
