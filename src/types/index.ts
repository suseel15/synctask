// SyncTask — full domain type system
// Mirrors the Supabase Postgres schema 1:1.

export type Role = "admin" | "member";
export type TeamMemberStatus = "active" | "removed";
export type ConnectionStatus = "active" | "ended";
export type TaskType = "personal" | "shared";
export type AssignmentMode = "assigned" | "open";
export type TaskStatus = "pending" | "in_progress" | "completed" | "overdue";
export type ActionType =
  | "task_created"
  | "task_assigned"
  | "task_claimed"
  | "task_completed"
  | "login"
  | "logout"
  | "help_requested"
  | "comment_added"
  | "focus_started"
  | "focus_completed"
  | "working_on_it"
  | "consent_granted"
  | "consent_revoked";
export type PresenceStatus = "online" | "offline" | "away";
export type UsageSource = "android_usagestats" | "manual";
export type WorkloadStatus = "free" | "working" | "busy";

export interface User {
  id: string;
  email: string;
  display_name: string;
  avatar_url: string | null;
  created_at: string;
}

export interface Team {
  id: string;
  admin_id: string;
  name: string;
  watchlist_apps: string[];
  created_at: string;
}

export interface TeamMember {
  id: string;
  team_id: string;
  user_id: string;
  role: Role;
  status: TeamMemberStatus;
  monitoring_consent: boolean;
  monitoring_consent_at: string | null;
  joined_at: string;
  user?: User;
  today_screen_time_minutes?: number;
}

export interface Connection {
  id: string;
  user_a_id: string;
  user_b_id: string;
  status: ConnectionStatus;
  connected_at: string;
  partner?: User;
}

export interface Task {
  id: string;
  team_id: string | null;
  connection_id: string | null;
  created_by: string;
  assigned_to: string | null;
  type: TaskType;
  assignment_mode: AssignmentMode;
  title: string;
  due_date: string | null;
  working_on_it: boolean;
  status: TaskStatus;
  claimed_at: string | null;
  completed_by: string | null;
  completed_at: string | null;
  created_at: string;
  creator?: User;
  assignee?: User;
}

export interface Activity {
  id: string;
  team_id: string | null;
  connection_id: string | null;
  user_id: string;
  task_id: string | null;
  action_type: ActionType;
  created_at: string;
  meta?: Record<string, unknown>;
  user?: User;
  task?: Task;
}

export interface AppNotification {
  id: string;
  team_id: string | null;
  connection_id: string | null;
  recipient_id: string;
  type: string;
  payload: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
}

export interface Presence {
  user_id: string;
  team_id: string | null;
  connection_id: string | null;
  status: PresenceStatus;
  last_seen_at: string;
  session_started_at: string;
}

export interface UsageSnapshot {
  id: string;
  user_id: string;
  captured_at: string;
  screen_time_minutes: number;
  unlock_count: number;
  screen_on_minutes: number;
  source: UsageSource;
}

export interface AppUsageRow {
  id: string;
  user_id: string;
  date: string;
  app_name: string;
  package_id: string;
  time_used_today_minutes: number;
  time_used_week_minutes: number;
  launch_count: number;
  last_opened_at: string;
}

export interface DailyUsageArchive {
  id: string;
  user_id: string;
  date: string;
  total_screen_time_minutes: number;
  total_unlocks: number;
  top_apps: { app: string; minutes: number }[];
  archived_at: string;
}

export interface FocusSession {
  id: string;
  user_id: string;
  duration_minutes: number;
  started_at: string;
  ended_at: string | null;
  tasks_completed: number;
  success: boolean;
}

export interface ProductivityScore {
  id: string;
  user_id: string;
  date: string;
  score: number;
  factors: {
    completion_rate: number;
    focus_time_minutes: number;
    screen_time_balance: number;
    on_time_rate: number;
  };
}

export interface UserSettings {
  user_id: string;
  usage_tracking_enabled: boolean;
  notification_prefs: {
    push_task_updates: boolean;
    push_help_requests: boolean;
    push_due_reminders: boolean;
    push_usage_nudges: boolean;
    email_daily_summary: boolean;
    email_weekly_report: boolean;
  };
}

export type Mode = "duo" | "team" | "solo";

export type SectionKey =
  | "dashboard"
  | "tasks"
  | "calendar"
  | "wellbeing"
  | "focus"
  | "team"
  | "admin"
  | "profile";
