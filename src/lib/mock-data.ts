// Mock data layer that simulates the full Supabase backend in-memory.
// In production, replace `lib/api.ts` calls with real supabase queries —
// the function signatures and return shapes match 1:1 so the UI does not
// need to change.

import type {
  User, Team, TeamMember, Connection, Task, Activity,
  AppNotification, UsageSnapshot, AppUsageRow, DailyUsageArchive,
  FocusSession, ProductivityScore, UserSettings, Mode,
} from "@/types";

// ---------- fixed IDs for the demo ----------
export const CURRENT_USER_ID = "u_demo_admin";
export const CURRENT_USER: User = {
  id: CURRENT_USER_ID,
  email: "alex@synctask.app",
  display_name: "Alex Morgan",
  avatar_url: null,
  created_at: new Date(Date.now() - 86400000 * 30).toISOString(),
};

const teamMembers: User[] = [
  CURRENT_USER,
  { id: "u_jamie",  email: "jamie@synctask.app",  display_name: "Jamie Chen",    avatar_url: null, created_at: new Date(Date.now() - 86400000 * 20).toISOString() },
  { id: "u_priya",  email: "priya@synctask.app",  display_name: "Priya Patel",   avatar_url: null, created_at: new Date(Date.now() - 86400000 * 18).toISOString() },
  { id: "u_omar",   email: "omar@synctask.app",   display_name: "Omar Haddad",   avatar_url: null, created_at: new Date(Date.now() - 86400000 * 14).toISOString() },
  { id: "u_lina",   email: "lina@synctask.app",   display_name: "Lina Park",     avatar_url: null, created_at: new Date(Date.now() - 86400000 * 10).toISOString() },
  { id: "u_sam",    email: "sam@synctask.app",    display_name: "Sam Rivera",    avatar_url: null, created_at: new Date(Date.now() - 86400000 * 7).toISOString() },
];

export const DEMO_TEAM: Team = {
  id: "t_demo",
  admin_id: CURRENT_USER_ID,
  name: "Product Launch Squad",
  watchlist_apps: ["WhatsApp", "Instagram", "YouTube"],
  created_at: new Date(Date.now() - 86400000 * 20).toISOString(),
};

export const DEMO_TEAM_MEMBERS: TeamMember[] = [
  { id: "tm_1", team_id: DEMO_TEAM.id, user_id: CURRENT_USER_ID, role: "admin",  status: "active", monitoring_consent: false, monitoring_consent_at: null, joined_at: DEMO_TEAM.created_at, user: teamMembers[0] },
  { id: "tm_2", team_id: DEMO_TEAM.id, user_id: "u_jamie",        role: "member", status: "active", monitoring_consent: true,  monitoring_consent_at: new Date(Date.now() - 86400000 * 5).toISOString(),  joined_at: new Date(Date.now() - 86400000 * 18).toISOString(), user: teamMembers[1], today_screen_time_minutes: 214 },
  { id: "tm_3", team_id: DEMO_TEAM.id, user_id: "u_priya",        role: "member", status: "active", monitoring_consent: true,  monitoring_consent_at: new Date(Date.now() - 86400000 * 4).toISOString(),  joined_at: new Date(Date.now() - 86400000 * 16).toISOString(), user: teamMembers[2], today_screen_time_minutes: 178 },
  { id: "tm_4", team_id: DEMO_TEAM.id, user_id: "u_omar",         role: "member", status: "active", monitoring_consent: false, monitoring_consent_at: null, joined_at: new Date(Date.now() - 86400000 * 12).toISOString(), user: teamMembers[3] },
  { id: "tm_5", team_id: DEMO_TEAM.id, user_id: "u_lina",         role: "member", status: "active", monitoring_consent: true,  monitoring_consent_at: new Date(Date.now() - 86400000 * 3).toISOString(),  joined_at: new Date(Date.now() - 86400000 * 8).toISOString(),  user: teamMembers[4], today_screen_time_minutes: 96 },
  { id: "tm_6", team_id: DEMO_TEAM.id, user_id: "u_sam",          role: "member", status: "active", monitoring_consent: false, monitoring_consent_at: null, joined_at: new Date(Date.now() - 86400000 * 5).toISOString(),  user: teamMembers[5] },
];

export const DEMO_DUO_CONNECTION: Connection = {
  id: "c_demo",
  user_a_id: CURRENT_USER_ID,
  user_b_id: "u_jamie",
  status: "active",
  connected_at: new Date(Date.now() - 86400000 * 12).toISOString(),
  partner: teamMembers[1],
};

// ---------- Tasks ----------
const today = new Date();
const tomorrow = new Date(today); tomorrow.setDate(today.getDate() + 1);
const dayAfter = new Date(today); dayAfter.setDate(today.getDate() + 2);
const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
const inThreeDays = new Date(today); inThreeDays.setDate(today.getDate() + 3);
const iso = (d: Date) => d.toISOString().slice(0, 10);

export const DEMO_TASKS: Task[] = [
  // Today / in-progress (assigned)
  { id: "tk_1", team_id: DEMO_TEAM.id, connection_id: null, created_by: CURRENT_USER_ID, assigned_to: "u_jamie", type: "shared", assignment_mode: "assigned", title: "Finalize Q3 launch deck", due_date: iso(today), working_on_it: true, status: "in_progress", claimed_at: null, completed_by: null, completed_at: null, created_at: new Date(Date.now() - 86400000).toISOString() },
  { id: "tk_2", team_id: DEMO_TEAM.id, connection_id: null, created_by: CURRENT_USER_ID, assigned_to: "u_priya", type: "shared", assignment_mode: "assigned", title: "Review competitor pricing matrix", due_date: iso(today), working_on_it: false, status: "pending", claimed_at: null, completed_by: null, completed_at: null, created_at: new Date(Date.now() - 3600000 * 8).toISOString() },
  { id: "tk_3", team_id: DEMO_TEAM.id, connection_id: null, created_by: CURRENT_USER_ID, assigned_to: CURRENT_USER_ID, type: "personal", assignment_mode: "assigned", title: "Draft investor update email", due_date: iso(today), working_on_it: true, status: "in_progress", claimed_at: null, completed_by: null, completed_at: null, created_at: new Date(Date.now() - 3600000 * 4).toISOString() },
  // Open pool
  { id: "tk_4", team_id: DEMO_TEAM.id, connection_id: null, created_by: CURRENT_USER_ID, assigned_to: null, type: "shared", assignment_mode: "open", title: "Design social media teaser assets", due_date: iso(tomorrow), working_on_it: false, status: "pending", claimed_at: null, completed_by: null, completed_at: null, created_at: new Date(Date.now() - 3600000 * 6).toISOString() },
  { id: "tk_5", team_id: DEMO_TEAM.id, connection_id: null, created_by: CURRENT_USER_ID, assigned_to: null, type: "shared", assignment_mode: "open", title: "Write blog post: 'Why we built SyncTask'", due_date: iso(dayAfter), working_on_it: false, status: "pending", claimed_at: null, completed_by: null, completed_at: null, created_at: new Date(Date.now() - 3600000 * 10).toISOString() },
  { id: "tk_6", team_id: DEMO_TEAM.id, connection_id: null, created_by: CURRENT_USER_ID, assigned_to: null, type: "shared", assignment_mode: "open", title: "Update Help Center FAQs", due_date: iso(inThreeDays), working_on_it: false, status: "pending", claimed_at: null, completed_by: null, completed_at: null, created_at: new Date(Date.now() - 3600000 * 2).toISOString() },
  // Tomorrow
  { id: "tk_7", team_id: DEMO_TEAM.id, connection_id: null, created_by: "u_jamie", assigned_to: CURRENT_USER_ID, type: "shared", assignment_mode: "assigned", title: "Sync with design on icon set", due_date: iso(tomorrow), working_on_it: false, status: "pending", claimed_at: null, completed_by: null, completed_at: null, created_at: new Date(Date.now() - 3600000 * 12).toISOString() },
  // Overdue
  { id: "tk_8", team_id: DEMO_TEAM.id, connection_id: null, created_by: CURRENT_USER_ID, assigned_to: "u_jamie", type: "shared", assignment_mode: "assigned", title: "Customer interview synthesis notes", due_date: iso(yesterday), working_on_it: false, status: "overdue", claimed_at: null, completed_by: null, completed_at: null, created_at: new Date(Date.now() - 86400000 * 3).toISOString() },
  // Completed
  { id: "tk_9", team_id: DEMO_TEAM.id, connection_id: null, created_by: CURRENT_USER_ID, assigned_to: "u_priya", type: "shared", assignment_mode: "assigned", title: "Set up analytics dashboards", due_date: iso(yesterday), working_on_it: false, status: "completed", claimed_at: null, completed_by: "u_priya", completed_at: new Date(Date.now() - 3600000 * 20).toISOString(), created_at: new Date(Date.now() - 86400000 * 2).toISOString() },
  { id: "tk_10", team_id: DEMO_TEAM.id, connection_id: null, created_by: CURRENT_USER_ID, assigned_to: CURRENT_USER_ID, type: "personal", assignment_mode: "assigned", title: "Weekly team retro notes", due_date: iso(yesterday), working_on_it: false, status: "completed", claimed_at: null, completed_by: CURRENT_USER_ID, completed_at: new Date(Date.now() - 3600000 * 5).toISOString(), created_at: new Date(Date.now() - 86400000 * 2).toISOString() },
  // Duo mode shared task
  { id: "tk_11", team_id: null, connection_id: DEMO_DUO_CONNECTION.id, created_by: CURRENT_USER_ID, assigned_to: null, type: "shared", assignment_mode: "open", title: "Plan weekend trip itinerary", due_date: iso(dayAfter), working_on_it: false, status: "pending", claimed_at: null, completed_by: null, completed_at: null, created_at: new Date(Date.now() - 3600000 * 8).toISOString() },
];

// ---------- Activity timeline ----------
export const DEMO_ACTIVITIES: Activity[] = [
  { id: "ac_1", team_id: DEMO_TEAM.id, connection_id: null, user_id: "u_jamie", task_id: "tk_1", action_type: "working_on_it", created_at: new Date(Date.now() - 1000 * 60 * 5).toISOString(), meta: {}, user: teamMembers[1], task: DEMO_TASKS[0] },
  { id: "ac_2", team_id: DEMO_TEAM.id, connection_id: null, user_id: "u_priya", task_id: "tk_9", action_type: "task_completed", created_at: new Date(Date.now() - 1000 * 60 * 20).toISOString(), meta: {}, user: teamMembers[2], task: DEMO_TASKS[8] },
  { id: "ac_3", team_id: DEMO_TEAM.id, connection_id: null, user_id: CURRENT_USER_ID, task_id: "tk_3", action_type: "working_on_it", created_at: new Date(Date.now() - 1000 * 60 * 35).toISOString(), meta: {}, user: CURRENT_USER, task: DEMO_TASKS[2] },
  { id: "ac_4", team_id: DEMO_TEAM.id, connection_id: null, user_id: CURRENT_USER_ID, task_id: "tk_6", action_type: "task_created", created_at: new Date(Date.now() - 1000 * 60 * 120).toISOString(), meta: {}, user: CURRENT_USER, task: DEMO_TASKS[5] },
  { id: "ac_5", team_id: DEMO_TEAM.id, connection_id: null, user_id: "u_lina", task_id: null, action_type: "login", created_at: new Date(Date.now() - 1000 * 60 * 180).toISOString(), meta: {}, user: teamMembers[4] },
  { id: "ac_6", team_id: DEMO_TEAM.id, connection_id: null, user_id: CURRENT_USER_ID, task_id: "tk_2", action_type: "task_assigned", created_at: new Date(Date.now() - 1000 * 60 * 240).toISOString(), meta: { assignee: "Priya Patel" }, user: CURRENT_USER, task: DEMO_TASKS[1] },
  { id: "ac_7", team_id: DEMO_TEAM.id, connection_id: null, user_id: "u_jamie", task_id: "tk_8", action_type: "help_requested", created_at: new Date(Date.now() - 1000 * 60 * 360).toISOString(), meta: {}, user: teamMembers[1], task: DEMO_TASKS[7] },
];

// ---------- Usage data ----------
export const DEMO_USAGE_SNAPSHOT: UsageSnapshot = {
  id: "us_1",
  user_id: CURRENT_USER_ID,
  captured_at: new Date().toISOString(),
  screen_time_minutes: 187,
  unlock_count: 64,
  screen_on_minutes: 245,
  source: "android_usagestats",
};

export const DEMO_APP_USAGE: AppUsageRow[] = [
  { id: "au_1", user_id: CURRENT_USER_ID, date: iso(today), app_name: "WhatsApp",   package_id: "com.whatsapp",         time_used_today_minutes: 52, time_used_week_minutes: 380, launch_count: 28, last_opened_at: new Date(Date.now() - 1000 * 60 * 4).toISOString() },
  { id: "au_2", user_id: CURRENT_USER_ID, date: iso(today), app_name: "Instagram",  package_id: "com.instagram.android",time_used_today_minutes: 41, time_used_week_minutes: 290, launch_count: 19, last_opened_at: new Date(Date.now() - 1000 * 60 * 22).toISOString() },
  { id: "au_3", user_id: CURRENT_USER_ID, date: iso(today), app_name: "YouTube",    package_id: "com.google.android.youtube", time_used_today_minutes: 38, time_used_week_minutes: 410, launch_count: 8, last_opened_at: new Date(Date.now() - 1000 * 60 * 60).toISOString() },
  { id: "au_4", user_id: CURRENT_USER_ID, date: iso(today), app_name: "Chrome",     package_id: "com.android.chrome",   time_used_today_minutes: 24, time_used_week_minutes: 168, launch_count: 35, last_opened_at: new Date(Date.now() - 1000 * 60 * 8).toISOString() },
  { id: "au_5", user_id: CURRENT_USER_ID, date: iso(today), app_name: "Gmail",      package_id: "com.google.android.gm",time_used_today_minutes: 12, time_used_week_minutes: 88,  launch_count: 14, last_opened_at: new Date(Date.now() - 1000 * 60 * 15).toISOString() },
  { id: "au_6", user_id: CURRENT_USER_ID, date: iso(today), app_name: "Slack",      package_id: "com.slack",            time_used_today_minutes: 10, time_used_week_minutes: 72,  launch_count: 22, last_opened_at: new Date(Date.now() - 1000 * 60 * 2).toISOString() },
  { id: "au_7", user_id: CURRENT_USER_ID, date: iso(today), app_name: "Spotify",    package_id: "com.spotify.music",    time_used_today_minutes: 10, time_used_week_minutes: 84,  launch_count: 4,  last_opened_at: new Date(Date.now() - 1000 * 60 * 90).toISOString() },
];

const dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const weekScreenTime = [165, 198, 212, 178, 240, 187, 187]; // today last
export const DEMO_WEEKLY_ARCHIVE: DailyUsageArchive[] = Array.from({ length: 7 }).map((_, i) => {
  const d = new Date(today);
  d.setDate(today.getDate() - (6 - i));
  return {
    id: `da_${i}`,
    user_id: CURRENT_USER_ID,
    date: iso(d),
    total_screen_time_minutes: weekScreenTime[i],
    total_unlocks: [58, 72, 81, 64, 90, 70, 64][i],
    top_apps: [
      { app: "WhatsApp", minutes: Math.round(weekScreenTime[i] * 0.28) },
      { app: "Instagram", minutes: Math.round(weekScreenTime[i] * 0.22) },
      { app: "YouTube", minutes: Math.round(weekScreenTime[i] * 0.20) },
    ],
    archived_at: i < 6 ? new Date(d.getTime() + 86400000).toISOString() : new Date().toISOString(),
  };
});

export function weekDayLabels(): string[] {
  return dayNames;
}

export const DEMO_FOCUS_SESSIONS: FocusSession[] = [
  { id: "fs_1", user_id: CURRENT_USER_ID, duration_minutes: 25, started_at: new Date(Date.now() - 86400000 * 2).toISOString(), ended_at: new Date(Date.now() - 86400000 * 2 + 1500000).toISOString(), tasks_completed: 2, success: true },
  { id: "fs_2", user_id: CURRENT_USER_ID, duration_minutes: 45, started_at: new Date(Date.now() - 86400000).toISOString(), ended_at: new Date(Date.now() - 86400000 + 2700000).toISOString(), tasks_completed: 3, success: true },
  { id: "fs_3", user_id: CURRENT_USER_ID, duration_minutes: 25, started_at: new Date(Date.now() - 3600000 * 5).toISOString(), ended_at: new Date(Date.now() - 3600000 * 5 + 1500000).toISOString(), tasks_completed: 1, success: true },
];

export const DEMO_PRODUCTIVITY_SCORE: ProductivityScore = {
  id: "ps_1",
  user_id: CURRENT_USER_ID,
  date: iso(today),
  score: 78,
  factors: {
    completion_rate: 0.75,
    focus_time_minutes: 95,
    screen_time_balance: 0.62,
    on_time_rate: 0.80,
  },
};

export const DEMO_USER_SETTINGS: UserSettings = {
  user_id: CURRENT_USER_ID,
  usage_tracking_enabled: true,
  notification_prefs: {
    push_task_updates: true,
    push_help_requests: true,
    push_due_reminders: true,
    push_usage_nudges: true,
    email_daily_summary: true,
    email_weekly_report: true,
  },
};

export const DEMO_NOTIFICATIONS: AppNotification[] = [
  { id: "n_1", team_id: DEMO_TEAM.id, connection_id: null, recipient_id: CURRENT_USER_ID, type: "help_requested", payload: { from: "Jamie Chen", task: "Customer interview synthesis notes" }, read_at: null, created_at: new Date(Date.now() - 1000 * 60 * 360).toISOString() },
  { id: "n_2", team_id: DEMO_TEAM.id, connection_id: null, recipient_id: CURRENT_USER_ID, type: "task_completed", payload: { from: "Priya Patel", task: "Set up analytics dashboards" }, read_at: null, created_at: new Date(Date.now() - 1000 * 60 * 20).toISOString() },
  { id: "n_3", team_id: DEMO_TEAM.id, connection_id: null, recipient_id: CURRENT_USER_ID, type: "task_claimed", payload: { from: "Lina Park", task: "Update onboarding copy" }, read_at: null, created_at: new Date(Date.now() - 1000 * 60 * 120).toISOString() },
  { id: "n_4", team_id: null, connection_id: null, recipient_id: CURRENT_USER_ID, type: "usage_nudge", payload: { msg: "You've crossed 3h screen time today" }, read_at: null, created_at: new Date(Date.now() - 1000 * 60 * 30).toISOString() },
];

// Team-member usage (for admin monitoring views)
export const MEMBER_USAGE_BY_USER: Record<string, { snapshot: UsageSnapshot; apps: AppUsageRow[]; weekly: DailyUsageArchive[] }> = {
  u_jamie: {
    snapshot: { id: "us_j", user_id: "u_jamie", captured_at: new Date().toISOString(), screen_time_minutes: 214, unlock_count: 72, screen_on_minutes: 280, source: "android_usagestats" },
    apps: [
      { id: "au_j1", user_id: "u_jamie", date: iso(today), app_name: "Instagram", package_id: "com.instagram.android", time_used_today_minutes: 78, time_used_week_minutes: 420, launch_count: 31, last_opened_at: new Date(Date.now() - 1000 * 60 * 6).toISOString() },
      { id: "au_j2", user_id: "u_jamie", date: iso(today), app_name: "YouTube",   package_id: "com.google.android.youtube", time_used_today_minutes: 55, time_used_week_minutes: 360, launch_count: 12, last_opened_at: new Date(Date.now() - 1000 * 60 * 45).toISOString() },
      { id: "au_j3", user_id: "u_jamie", date: iso(today), app_name: "WhatsApp",  package_id: "com.whatsapp", time_used_today_minutes: 48, time_used_week_minutes: 310, launch_count: 26, last_opened_at: new Date(Date.now() - 1000 * 60 * 3).toISOString() },
      { id: "au_j4", user_id: "u_jamie", date: iso(today), app_name: "TikTok",    package_id: "com.zhiliaoapp.musically", time_used_today_minutes: 33, time_used_week_minutes: 220, launch_count: 9, last_opened_at: new Date(Date.now() - 1000 * 60 * 90).toISOString() },
    ],
    weekly: Array.from({ length: 7 }).map((_, i) => {
      const d = new Date(today); d.setDate(today.getDate() - (6 - i));
      const v = [180, 240, 195, 260, 220, 198, 214][i];
      return { id: `da_j_${i}`, user_id: "u_jamie", date: iso(d), total_screen_time_minutes: v, total_unlocks: [62, 78, 68, 88, 74, 65, 72][i], top_apps: [{ app: "Instagram", minutes: Math.round(v * 0.35) }, { app: "YouTube", minutes: Math.round(v * 0.25) }], archived_at: new Date().toISOString() };
    }),
  },
  u_priya: {
    snapshot: { id: "us_p", user_id: "u_priya", captured_at: new Date().toISOString(), screen_time_minutes: 178, unlock_count: 54, screen_on_minutes: 220, source: "android_usagestats" },
    apps: [
      { id: "au_p1", user_id: "u_priya", date: iso(today), app_name: "WhatsApp", package_id: "com.whatsapp", time_used_today_minutes: 44, time_used_week_minutes: 320, launch_count: 24, last_opened_at: new Date(Date.now() - 1000 * 60 * 8).toISOString() },
      { id: "au_p2", user_id: "u_priya", date: iso(today), app_name: "Chrome",   package_id: "com.android.chrome", time_used_today_minutes: 38, time_used_week_minutes: 250, launch_count: 42, last_opened_at: new Date(Date.now() - 1000 * 60 * 5).toISOString() },
      { id: "au_p3", user_id: "u_priya", date: iso(today), app_name: "YouTube",  package_id: "com.google.android.youtube", time_used_today_minutes: 30, time_used_week_minutes: 210, launch_count: 6, last_opened_at: new Date(Date.now() - 1000 * 60 * 120).toISOString() },
      { id: "au_p4", user_id: "u_priya", date: iso(today), app_name: "Slack",    package_id: "com.slack", time_used_today_minutes: 22, time_used_week_minutes: 154, launch_count: 18, last_opened_at: new Date(Date.now() - 1000 * 60 * 2).toISOString() },
    ],
    weekly: Array.from({ length: 7 }).map((_, i) => {
      const d = new Date(today); d.setDate(today.getDate() - (6 - i));
      const v = [150, 168, 192, 145, 188, 165, 178][i];
      return { id: `da_p_${i}`, user_id: "u_priya", date: iso(d), total_screen_time_minutes: v, total_unlocks: [48, 55, 62, 47, 60, 52, 54][i], top_apps: [{ app: "WhatsApp", minutes: Math.round(v * 0.25) }, { app: "Chrome", minutes: Math.round(v * 0.22) }], archived_at: new Date().toISOString() };
    }),
  },
  u_lina: {
    snapshot: { id: "us_l", user_id: "u_lina", captured_at: new Date().toISOString(), screen_time_minutes: 96, unlock_count: 38, screen_on_minutes: 130, source: "android_usagestats" },
    apps: [
      { id: "au_l1", user_id: "u_lina", date: iso(today), app_name: "WhatsApp",  package_id: "com.whatsapp", time_used_today_minutes: 28, time_used_week_minutes: 196, launch_count: 16, last_opened_at: new Date(Date.now() - 1000 * 60 * 12).toISOString() },
      { id: "au_l2", user_id: "u_lina", date: iso(today), app_name: "Notion",    package_id: " notion.id", time_used_today_minutes: 24, time_used_week_minutes: 168, launch_count: 12, last_opened_at: new Date(Date.now() - 1000 * 60 * 25).toISOString() },
      { id: "au_l3", user_id: "u_lina", date: iso(today), app_name: "Spotify",   package_id: "com.spotify.music", time_used_today_minutes: 22, time_used_week_minutes: 154, launch_count: 5, last_opened_at: new Date(Date.now() - 1000 * 60 * 60).toISOString() },
      { id: "au_l4", user_id: "u_lina", date: iso(today), app_name: "Chrome",    package_id: "com.android.chrome", time_used_today_minutes: 22, time_used_week_minutes: 154, launch_count: 18, last_opened_at: new Date(Date.now() - 1000 * 60 * 3).toISOString() },
    ],
    weekly: Array.from({ length: 7 }).map((_, i) => {
      const d = new Date(today); d.setDate(today.getDate() - (6 - i));
      const v = [82, 105, 88, 112, 96, 78, 96][i];
      return { id: `da_l_${i}`, user_id: "u_lina", date: iso(d), total_screen_time_minutes: v, total_unlocks: [30, 42, 32, 48, 38, 28, 38][i], top_apps: [{ app: "WhatsApp", minutes: Math.round(v * 0.28) }, { app: "Notion", minutes: Math.round(v * 0.25) }], archived_at: new Date().toISOString() };
    }),
  },
};

export const DEMO_MODE: Mode = "team";
export const DEMO_PRESENCE: Record<string, { status: "online" | "offline" | "away"; last_seen: string }> = {
  [CURRENT_USER_ID]: { status: "online", last_seen: new Date().toISOString() },
  u_jamie: { status: "online", last_seen: new Date(Date.now() - 1000 * 60 * 2).toISOString() },
  u_priya: { status: "away",   last_seen: new Date(Date.now() - 1000 * 60 * 18).toISOString() },
  u_omar:  { status: "offline",last_seen: new Date(Date.now() - 1000 * 60 * 240).toISOString() },
  u_lina:  { status: "online", last_seen: new Date().toISOString() },
  u_sam:   { status: "offline",last_seen: new Date(Date.now() - 1000 * 60 * 480).toISOString() },
};
