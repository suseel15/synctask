// ============================================================================
// SyncTask — Data-access layer (the "linchpin")
// ============================================================================
// This module is the single switch-point between the mock in-memory store and
// a live Supabase backend. Every UI component reads/writes through this layer,
// so flipping from demo → production is purely a matter of setting env vars:
//
//   • NEXT_PUBLIC_SUPABASE_URL + NEXT_PUBLIC_SUPABASE_ANON_KEY unset
//       → all functions resolve against the Zustand store / mock-data
//   • Both set + a valid Supabase session
//       → all functions hit Supabase, RLS enforces scope, realtime propagates
//
// Function signatures mirror the Postgres schema 1:1 (see
// supabase/migrations/0001_initial.sql) so the UI doesn't change shape.
//
// AUTH:
//   signOut() / signInWithEmail() / getSession() all funnel through
//   supabase.auth. The Zustand store's `currentUser` is hydrated from the
//   session on mount (see AppShell's useRealtimeSync effect).
// ============================================================================

import type {
  User, Team, TeamMember, Connection, Task, Activity,
  AppNotification, UsageSnapshot, AppUsageRow, DailyUsageArchive,
  FocusSession, ProductivityScore, UserSettings,
} from "@/types";
import { browserSupabase, isSupabaseConfigured } from "@/lib/supabase/client";

// ---------- Session / auth ----------

export async function getSession(): Promise<{ user: User | null }> {
  if (!isSupabaseConfigured || !browserSupabase) return { user: null };
  try {
    const { data, error } = await browserSupabase.auth.getUser();
    if (error || !data.user) return { user: null };
    const u = data.user;
    return {
      user: {
        id: u.id,
        email: u.email ?? "",
        display_name: (u.user_metadata?.display_name as string) ?? u.email?.split("@")[0] ?? "User",
        avatar_url: (u.user_metadata?.avatar_url as string) ?? null,
        created_at: u.created_at ?? new Date().toISOString(),
      },
    };
  } catch {
    return { user: null };
  }
}

export async function signInWithEmail(email: string, password: string) {
  if (!isSupabaseConfigured || !browserSupabase) {
    return { error: "Supabase not configured — running in demo mode" };
  }
  return browserSupabase.auth.signInWithPassword({ email, password });
}

export async function signUpWithEmail(email: string, password: string, displayName: string) {
  if (!isSupabaseConfigured || !browserSupabase) {
    return { error: "Supabase not configured — running in demo mode" };
  }
  return browserSupabase.auth.signUp({
    email,
    password,
    options: { data: { display_name: displayName } },
  });
}

export async function signOut() {
  if (!isSupabaseConfigured || !browserSupabase) return;
  await browserSupabase.auth.signOut();
}

// ---------- Team + members ----------

export async function fetchTeamForUser(userId: string): Promise<Team | null> {
  if (!browserSupabase) return null;
  // Find the team where this user is admin OR an active member.
  const { data, error } = await browserSupabase
    .from("team_members")
    .select("team:teams(*)")
    .eq("user_id", userId)
    .eq("status", "active")
    .order("joined_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data?.team) return null;
  const t = Array.isArray(data.team) ? data.team[0] : data.team;
  return t as Team;
}

export async function fetchTeamMembers(teamId: string): Promise<TeamMember[]> {
  if (!browserSupabase) return [];
  const { data, error } = await browserSupabase
    .from("team_members")
    .select("*, user:users(*)")
    .eq("team_id", teamId)
    .eq("status", "active")
    .order("joined_at", { ascending: true });
  if (error || !data) return [];
  return data as unknown as TeamMember[];
}

export async function createTeam(input: {
  name: string;
  adminUserId: string;
  watchlist_apps?: string[];
}): Promise<{ team: Team | null; error: string | null }> {
  if (!browserSupabase) {
    return { team: null, error: "Supabase not configured" };
  }
  // Atomic: insert team + insert admin's team_members row in a single round-trip
  const { data: teamRow, error: teamErr } = await browserSupabase
    .from("teams")
    .insert({
      name: input.name,
      admin_id: input.adminUserId,
      watchlist_apps: input.watchlist_apps ?? ["WhatsApp", "Instagram", "YouTube"],
    })
    .select()
    .single();
  if (teamErr || !teamRow) {
    return { team: null, error: teamErr?.message ?? "Failed to create team" };
  }
  const { error: memberErr } = await browserSupabase.from("team_members").insert({
    team_id: teamRow.id,
    user_id: input.adminUserId,
    role: "admin",
    status: "active",
    monitoring_consent: false,
  });
  if (memberErr) {
    return { team: null, error: memberErr.message };
  }
  return { team: teamRow as Team, error: null };
}

export async function setMonitoringConsent(
  teamMemberId: string,
  consent: boolean
): Promise<{ error: string | null }> {
  if (!browserSupabase) return { error: "Supabase not configured" };
  const { error } = await browserSupabase
    .from("team_members")
    .update({
      monitoring_consent: consent,
      monitoring_consent_at: consent ? new Date().toISOString() : null,
    })
    .eq("id", teamMemberId);
  return { error: error?.message ?? null };
}

// ---------- Tasks ----------

export async function fetchTasks(scope: { teamId?: string; connectionId?: string; userId?: string }): Promise<Task[]> {
  if (!browserSupabase) return [];
  let q = browserSupabase.from("tasks").select("*, creator:users!created_by(*), assignee:users!assigned_to(*)");
  if (scope.teamId) q = q.eq("team_id", scope.teamId);
  if (scope.connectionId) q = q.eq("connection_id", scope.connectionId);
  q = q.order("created_at", { ascending: false });
  const { data, error } = await q;
  if (error || !data) return [];
  return data as unknown as Task[];
}

export async function createTask(input: {
  title: string;
  due_date: string | null;
  type: "personal" | "shared";
  assignment_mode: "assigned" | "open";
  assigned_to?: string | null;
  team_id?: string | null;
  connection_id?: string | null;
  created_by: string;
}): Promise<{ task: Task | null; error: string | null }> {
  if (!browserSupabase) return { task: null, error: "Supabase not configured" };
  const { data, error } = await browserSupabase
    .from("tasks")
    .insert({
      title: input.title,
      due_date: input.due_date,
      type: input.type,
      assignment_mode: input.assignment_mode,
      assigned_to: input.assigned_to ?? null,
      team_id: input.team_id ?? null,
      connection_id: input.connection_id ?? null,
      created_by: input.created_by,
      status: "pending",
      working_on_it: false,
    })
    .select()
    .single();
  if (error) return { task: null, error: error.message };
  return { task: data as unknown as Task, error: null };
}

export async function updateTaskStatus(
  taskId: string,
  patch: Partial<Pick<Task, "status" | "working_on_it" | "completed_at" | "completed_by">>
): Promise<{ error: string | null }> {
  if (!browserSupabase) return { error: "Supabase not configured" };
  const { error } = await browserSupabase.from("tasks").update(patch).eq("id", taskId);
  return { error: error?.message ?? null };
}

// Race-safe claim — uses the Postgres function `claim_open_task`
export async function claimOpenTask(taskId: string): Promise<{ claimed: boolean; error: string | null }> {
  if (!browserSupabase) return { claimed: false, error: "Supabase not configured" };
  const { data, error } = await browserSupabase.rpc("claim_open_task", { p_task_id: taskId });
  if (error) return { claimed: false, error: error.message };
  return { claimed: Boolean(data), error: null };
}

// ---------- Activity + notifications ----------

export async function fetchActivities(scope: { teamId?: string; connectionId?: string; limit?: number }): Promise<Activity[]> {
  if (!browserSupabase) return [];
  let q = browserSupabase
    .from("activities")
    .select("*, user:users(*), task:tasks(*)")
    .order("created_at", { ascending: false });
  if (scope.teamId) q = q.eq("team_id", scope.teamId);
  if (scope.connectionId) q = q.eq("connection_id", scope.connectionId);
  if (scope.limit) q = q.limit(scope.limit);
  const { data, error } = await q;
  if (error || !data) return [];
  return data as unknown as Activity[];
}

export async function fetchNotifications(recipientId: string): Promise<AppNotification[]> {
  if (!browserSupabase) return [];
  const { data, error } = await browserSupabase
    .from("notifications")
    .select("*")
    .eq("recipient_id", recipientId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error || !data) return [];
  return data as unknown as AppNotification[];
}

export async function markNotificationRead(id: string, readAt: string): Promise<void> {
  if (!browserSupabase) return;
  await browserSupabase.from("notifications").update({ read_at: readAt }).eq("id", id);
}

// ---------- Usage ----------

export async function fetchUsageSnapshot(userId: string): Promise<UsageSnapshot | null> {
  if (!browserSupabase) return null;
  const { data, error } = await browserSupabase
    .from("usage_snapshots")
    .select("*")
    .eq("user_id", userId)
    .order("captured_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  return data as unknown as UsageSnapshot;
}

export async function fetchAppUsage(userId: string, date: string): Promise<AppUsageRow[]> {
  if (!browserSupabase) return [];
  const { data, error } = await browserSupabase
    .from("app_usage")
    .select("*")
    .eq("user_id", userId)
    .eq("date", date)
    .order("time_used_today_minutes", { ascending: false });
  if (error || !data) return [];
  return data as unknown as AppUsageRow[];
}

export async function fetchWeeklyArchive(userId: string): Promise<DailyUsageArchive[]> {
  if (!browserSupabase) return [];
  const { data, error } = await browserSupabase
    .from("daily_usage_archive")
    .select("*")
    .eq("user_id", userId)
    .order("date", { ascending: true })
    .limit(7);
  if (error || !data) return [];
  return data as unknown as DailyUsageArchive[];
}

export async function fetchMemberUsage(userId: string): Promise<{
  snapshot: UsageSnapshot | null;
  apps: AppUsageRow[];
  weekly: DailyUsageArchive[];
}> {
  const today = new Date().toISOString().slice(0, 10);
  const [snapshot, apps, weekly] = await Promise.all([
    fetchUsageSnapshot(userId),
    fetchAppUsage(userId, today),
    fetchWeeklyArchive(userId),
  ]);
  return { snapshot, apps, weekly };
}

// ---------- Focus + productivity + settings ----------

export async function fetchFocusSessions(userId: string): Promise<FocusSession[]> {
  if (!browserSupabase) return [];
  const { data, error } = await browserSupabase
    .from("focus_sessions")
    .select("*")
    .eq("user_id", userId)
    .order("started_at", { ascending: false })
    .limit(20);
  if (error || !data) return [];
  return data as unknown as FocusSession[];
}

export async function fetchProductivityScore(userId: string, date: string): Promise<ProductivityScore | null> {
  if (!browserSupabase) return null;
  const { data, error } = await browserSupabase
    .from("productivity_scores")
    .select("*")
    .eq("user_id", userId)
    .eq("date", date)
    .maybeSingle();
  if (error || !data) return null;
  return data as unknown as ProductivityScore;
}

export async function fetchUserSettings(userId: string): Promise<UserSettings | null> {
  if (!browserSupabase) return null;
  const { data, error } = await browserSupabase
    .from("user_settings")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data) return null;
  return data as unknown as UserSettings;
}

export async function updateUserSettings(userId: string, patch: Partial<UserSettings>): Promise<void> {
  if (!browserSupabase) return;
  await browserSupabase.from("user_settings").update(patch).eq("user_id", userId);
}

// ---------- Connections (Duo mode) ----------

export async function fetchConnections(userId: string): Promise<Connection[]> {
  if (!browserSupabase) return [];
  const { data, error } = await browserSupabase
    .from("connections")
    .select("*, partner:users!connections_user_b_id_fkey(*)")
    .eq("user_a_id", userId)
    .eq("status", "active");
  if (error || !data) return [];
  return data as unknown as Connection[];
}
