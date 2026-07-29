// ============================================================================
// SyncTask — Zustand store (dual-mode: live Supabase OR demo in-memory)
// ============================================================================
// Initial state shape depends on whether NEXT_PUBLIC_SUPABASE_URL +
// NEXT_PUBLIC_SUPABASE_ANON_KEY are filled in:
//
//   • DEMO MODE  — store seeds from lib/mock-data.ts and the UI renders
//                  Alex Morgan / Product Launch Squad immediately
//   • LIVE MODE  — store starts empty, authRequired=true, authReady=false.
//                  useBootstrapSession() (called from AppShell) checks
//                  supabase.auth.getSession(); if a session exists it
//                  hydrates the store from live rows, else AuthScreen
//                  stays mounted until the user signs in.
//
// All mutation actions (createTask, completeTask, claimTask, …) check
// isSupabaseConfigured and route to lib/api.ts when true. The local state
// mutation still happens first (optimistic) so the UI doesn't block on
// network round-trips; on success the optimistic row is reconciled with
// the real Supabase row (which then arrives again via Realtime — idempotent).
// ============================================================================

import { create } from "zustand";
import type {
  User, Team, TeamMember, Connection, Task, Activity,
  AppNotification, UsageSnapshot, AppUsageRow, DailyUsageArchive,
  FocusSession, ProductivityScore, UserSettings, Mode, SectionKey,
  WorkloadStatus, PresenceStatus, Role,
} from "@/types";
import {
  CURRENT_USER, CURRENT_USER_ID, DEMO_TEAM, DEMO_TEAM_MEMBERS,
  DEMO_DUO_CONNECTION, DEMO_TASKS, DEMO_ACTIVITIES, DEMO_NOTIFICATIONS,
  DEMO_USAGE_SNAPSHOT, DEMO_APP_USAGE, DEMO_WEEKLY_ARCHIVE,
  DEMO_FOCUS_SESSIONS, DEMO_PRODUCTIVITY_SCORE, DEMO_USER_SETTINGS,
  DEMO_MODE, MEMBER_USAGE_BY_USER, DEMO_PRESENCE,
} from "./mock-data";
import { isSupabaseConfigured } from "./supabase/client";
import * as api from "./api";

type Listener = (event: { type: string; payload?: unknown }) => void;

const EMPTY_USER: User = {
  id: "",
  email: "",
  display_name: "",
  avatar_url: null,
  created_at: new Date().toISOString(),
};

const EMPTY_SETTINGS: UserSettings = {
  user_id: "",
  usage_tracking_enabled: false,
  notification_prefs: {
    push_task_updates: true,
    push_help_requests: true,
    push_due_reminders: true,
    push_usage_nudges: true,
    email_daily_summary: true,
    email_weekly_report: true,
  },
};

interface SyncTaskState {
  // ── Mode flag (computed once at module load) ──
  liveMode: boolean;
  // ── Auth bootstrap state (LIVE MODE only) ──
  authReady: boolean;        // false until bootstrap finishes (session check)
  authRequired: boolean;     // true when no session — AuthScreen mounts

  // identity & mode
  currentUser: User;
  mode: Mode;
  section: SectionKey;
  // team / duo
  team: Team | null;
  teamMembers: TeamMember[];
  duoConnection: Connection | null;
  // tasks
  tasks: Task[];
  activities: Activity[];
  notifications: AppNotification[];
  // usage
  usageSnapshot: UsageSnapshot | null;
  appUsage: AppUsageRow[];
  weeklyArchive: DailyUsageArchive[];
  focusSessions: FocusSession[];
  productivityScore: ProductivityScore | null;
  settings: UserSettings;
  presence: Record<string, { status: PresenceStatus; last_seen: string }>;
  // admin view of members' usage (only for consenting members)
  memberUsage: typeof MEMBER_USAGE_BY_USER;
  // selected admin view
  selectedMemberId: string | null;
  // ── Addition 1: Compulsory monitoring gate ──
  usageAccessGranted: boolean;

  // pub/sub
  _listeners: Set<Listener>;

  // actions
  setSection: (s: SectionKey) => void;
  setMode: (m: Mode) => void;
  // ── Realtime hydration setters ──
  setTeamMembers: (members: TeamMember[]) => void;
  setTasks: (tasks: Task[]) => void;
  setNotifications: (notifications: AppNotification[]) => void;
  setTeam: (team: Team | null) => void;
  // ── Auth bootstrap setters ──
  setAuthReady: (v: boolean) => void;
  setAuthRequired: (v: boolean) => void;
  setCurrentUser: (u: User) => void;
  setUsage: (u: {
    snapshot: UsageSnapshot | null;
    apps: AppUsageRow[];
    weekly: DailyUsageArchive[];
  }) => void;
  setFocusSessions: (s: FocusSession[]) => void;
  setProductivityScore: (p: ProductivityScore | null) => void;
  setSettings: (s: UserSettings) => void;
  setModeDirect: (m: Mode) => void;  // used by bootstrap, no logging
  setDuoConnection: (c: Connection | null) => void;
  setActivities: (a: Activity[]) => void;
  // ── Mutations (dual-path: live + demo) ──
  createTask: (input: {
    title: string;
    due_date: string | null;
    type: "personal" | "shared";
    assignment_mode: "assigned" | "open";
    assigned_to?: string | null;
  }) => Promise<void>;
  toggleWorkingOnIt: (taskId: string) => Promise<void>;
  completeTask: (taskId: string) => Promise<void>;
  claimTask: (taskId: string) => Promise<boolean>;
  requestHelp: (taskId: string) => Promise<void>;
  setMonitoringConsent: (memberId: string, consent: boolean) => Promise<void>;
  setSelectedMember: (id: string | null) => void;
  createTeam: (input: { name: string; watchlist_apps?: string[] }) => Promise<void>;
  setUsageAccessGranted: (granted: boolean) => void;
  completeMonitoringGate: () => Promise<void>;
  addActivity: (a: Omit<Activity, "id" | "created_at" | "user_id"> & { user_id?: string }) => void;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  recordFocusSession: (s: Omit<FocusSession, "id" | "user_id" | "started_at" | "ended_at"> & { duration_minutes: number; success: boolean; tasks_completed: number }) => Promise<void>;
  signOut: () => Promise<void>;
  subscribe: (fn: Listener) => () => void;
  emit: (type: string, payload?: unknown) => void;
}

function nextId(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

const LIVE = isSupabaseConfigured;

export const useSyncTask = create<SyncTaskState>((set, get) => ({
  liveMode: LIVE,
  authReady: !LIVE,            // demo mode is always "ready"
  authRequired: false,         // demo mode never shows AuthScreen

  // identity & mode
  currentUser: LIVE ? EMPTY_USER : CURRENT_USER,
  mode: LIVE ? "solo" : DEMO_MODE,
  section: "dashboard",
  // team / duo
  team: LIVE ? null : DEMO_TEAM,
  teamMembers: LIVE ? [] : DEMO_TEAM_MEMBERS,
  duoConnection: LIVE ? null : DEMO_DUO_CONNECTION,
  // tasks
  tasks: LIVE ? [] : DEMO_TASKS,
  activities: LIVE ? [] : DEMO_ACTIVITIES,
  notifications: LIVE ? [] : DEMO_NOTIFICATIONS,
  // usage
  usageSnapshot: LIVE ? null : DEMO_USAGE_SNAPSHOT,
  appUsage: LIVE ? [] : DEMO_APP_USAGE,
  weeklyArchive: LIVE ? [] : DEMO_WEEKLY_ARCHIVE,
  focusSessions: LIVE ? [] : DEMO_FOCUS_SESSIONS,
  productivityScore: LIVE ? null : DEMO_PRODUCTIVITY_SCORE,
  settings: LIVE ? EMPTY_SETTINGS : DEMO_USER_SETTINGS,
  presence: LIVE ? {} : DEMO_PRESENCE,
  memberUsage: LIVE ? {} : MEMBER_USAGE_BY_USER,
  selectedMemberId: null,
  usageAccessGranted: !LIVE,    // demo starts past the gate; live starts unverified
  _listeners: new Set(),

  setSection: (s) => set({ section: s }),
  setMode: (m) => set({ mode: m }),

  // ── Realtime hydration setters ──
  setTeamMembers: (members) => set({ teamMembers: members }),
  setTasks: (tasks) => set({ tasks }),
  setNotifications: (notifications) => set({ notifications }),
  setTeam: (team) => set({ team: team ?? null }),

  // ── Auth bootstrap setters ──
  setAuthReady: (v) => set({ authReady: v }),
  setAuthRequired: (v) => set({ authRequired: v }),
  setCurrentUser: (u) => set({ currentUser: u }),
  setUsage: (u) => set({
    usageSnapshot: u.snapshot,
    appUsage: u.apps,
    weeklyArchive: u.weekly,
  }),
  setFocusSessions: (s) => set({ focusSessions: s }),
  setProductivityScore: (p) => set({ productivityScore: p }),
  setSettings: (s) => set({ settings: s }),
  setModeDirect: (m) => set({ mode: m }),
  setDuoConnection: (c) => set({ duoConnection: c }),
  setActivities: (a) => set({ activities: a }),

  emit: (type, payload) => {
    get()._listeners.forEach((fn) => fn({ type, payload }));
  },

  subscribe: (fn) => {
    get()._listeners.add(fn);
    return () => {
      get()._listeners.delete(fn);
    };
  },

  addActivity: (a) => {
    // In LIVE MODE activities are written by DB triggers (trg_log_task_event),
    // so client-side inserts are skipped to avoid duplicates. Realtime brings
    // the trigger-inserted row back into the store.
    if (LIVE) return;
    const activity: Activity = {
      id: nextId("ac"),
      created_at: new Date().toISOString(),
      user_id: a.user_id ?? CURRENT_USER_ID,
      team_id: a.team_id,
      connection_id: a.connection_id,
      task_id: a.task_id,
      action_type: a.action_type,
      meta: a.meta,
    };
    set((st) => ({ activities: [activity, ...st.activities] }));
    get().emit("activity:new", activity);
  },

  createTask: async (input) => {
    const userId = get().currentUser.id;
    const mode = get().mode;
    const team = get().team;
    const duoConnection = get().duoConnection;

    if (LIVE) {
      // Push to Supabase — the trg_log_task_event trigger writes the activity
      // row, and Realtime brings both the task and the activity back into the
      // store. We don't optimistically insert here because the server generates
      // the UUID and we want the canonical row.
      const { task, error } = await api.createTask({
        title: input.title,
        due_date: input.due_date,
        type: input.type,
        assignment_mode: input.assignment_mode,
        assigned_to: input.assignment_mode === "assigned" ? (input.assigned_to ?? null) : null,
        team_id: mode === "team" ? team?.id ?? null : null,
        connection_id: mode === "duo" ? duoConnection?.id ?? null : null,
        created_by: userId,
      });
      if (error) {
        console.error("[createTask] remote failed", error);
        get().emit("action:error", { action: "createTask", error });
      }
      // task row will arrive via Realtime — no local mutation needed.
      return;
    }

    // ── DEMO MODE — optimistic local mutation ──
    const t: Task = {
      id: nextId("tk"),
      team_id: mode === "team" ? team?.id ?? null : null,
      connection_id: mode === "duo" ? duoConnection?.id ?? null : null,
      created_by: CURRENT_USER_ID,
      assigned_to: input.assignment_mode === "assigned" ? (input.assigned_to ?? CURRENT_USER_ID) : null,
      type: input.type,
      assignment_mode: input.assignment_mode,
      title: input.title,
      due_date: input.due_date,
      working_on_it: false,
      status: "pending",
      claimed_at: null,
      completed_by: null,
      completed_at: null,
      created_at: new Date().toISOString(),
    };
    set((st) => ({ tasks: [t, ...st.tasks] }));
    get().addActivity({
      team_id: t.team_id,
      connection_id: t.connection_id,
      task_id: t.id,
      action_type: input.assignment_mode === "assigned" && input.assigned_to
        ? "task_assigned"
        : "task_created",
      meta: input.assignment_mode === "assigned" && input.assigned_to ? { assignee: input.assigned_to } : {},
    });
    get().emit("task:new", t);
  },

  toggleWorkingOnIt: async (taskId) => {
    const t = get().tasks.find((x) => x.id === taskId);
    if (!t) return;
    const nextWorking = !t.working_on_it;

    // Optimistic update for both modes (instant UI feedback)
    set((st) => ({
      tasks: st.tasks.map((x) =>
        x.id === taskId
          ? { ...x, working_on_it: nextWorking, status: nextWorking ? "in_progress" : "pending" }
          : x
      ),
    }));

    if (LIVE) {
      const { error } = await api.updateTaskStatus(taskId, {
        working_on_it: nextWorking,
        status: nextWorking ? "in_progress" : "pending",
      });
      if (error) {
        // Rollback
        set((st) => ({
          tasks: st.tasks.map((x) =>
            x.id === taskId ? { ...x, working_on_it: t.working_on_it, status: t.status } : x
          ),
        }));
        console.error("[toggleWorkingOnIt] remote failed", error);
      }
      // activity row arrives via Realtime (trigger)
      return;
    }

    if (nextWorking) {
      get().addActivity({ team_id: t.team_id, connection_id: t.connection_id, task_id: t.id, action_type: "working_on_it" });
    }
    get().emit("task:update", { taskId });
  },

  completeTask: async (taskId) => {
    const userId = get().currentUser.id;
    const t = get().tasks.find((x) => x.id === taskId);
    if (!t) return;

    // Optimistic update
    set((st) => ({
      tasks: st.tasks.map((x) =>
        x.id === taskId
          ? { ...x, status: "completed", completed_by: userId, completed_at: new Date().toISOString(), working_on_it: false }
          : x
      ),
    }));

    if (LIVE) {
      const { error } = await api.updateTaskStatus(taskId, {
        status: "completed",
        completed_by: userId,
        completed_at: new Date().toISOString(),
        working_on_it: false,
      });
      if (error) {
        // Rollback
        set((st) => ({
          tasks: st.tasks.map((x) => (x.id === taskId ? t : x)),
        }));
        console.error("[completeTask] remote failed", error);
      }
      return;
    }

    get().addActivity({ team_id: t.team_id, connection_id: t.connection_id, task_id: t.id, action_type: "task_completed" });
    get().emit("task:update", { taskId });
  },

  claimTask: async (taskId) => {
    const userId = get().currentUser.id;

    if (LIVE) {
      // Race-safe server-side claim via the claim_open_task RPC
      const { claimed, error } = await api.claimOpenTask(taskId);
      if (error) console.error("[claimTask] remote failed", error);
      if (claimed) {
        get().emit("task:claimed", { taskId });
      }
      return claimed;
    }

    // ── DEMO MODE — local atomic claim ──
    let claimed = false;
    set((st) => ({
      tasks: st.tasks.map((t) => {
        if (t.id === taskId && t.assigned_to === null && t.assignment_mode === "open") {
          claimed = true;
          return { ...t, assigned_to: CURRENT_USER_ID, claimed_at: new Date().toISOString() };
        }
        return t;
      }),
    }));
    if (claimed) {
      const t = get().tasks.find((x) => x.id === taskId);
      if (t) get().addActivity({ team_id: t.team_id, connection_id: t.connection_id, task_id: t.id, action_type: "task_claimed" });
      get().emit("task:claimed", { taskId });
    }
    return claimed;
  },

  requestHelp: async (taskId) => {
    const t = get().tasks.find((x) => x.id === taskId);
    if (!t) return;
    const userId = get().currentUser.id;

    if (LIVE) {
      // Insert a notification row for the team admin (or task creator)
      // Realtime will push it into the store.
      const recipientId = get().team?.admin_id ?? t.created_by;
      const { browserSupabase } = await import("./supabase/client");
      if (!browserSupabase) return;
      await browserSupabase.from("notifications").insert({
        team_id: t.team_id,
        connection_id: t.connection_id,
        recipient_id: recipientId,
        type: "help_requested",
        payload: { from: get().currentUser.display_name, task: t.title, from_user_id: userId },
      });
      return;
    }

    get().addActivity({ team_id: t.team_id, connection_id: t.connection_id, task_id: t.id, action_type: "help_requested" });
    const n: AppNotification = {
      id: nextId("n"),
      team_id: t.team_id,
      connection_id: t.connection_id,
      recipient_id: CURRENT_USER_ID,
      type: "help_requested",
      payload: { from: CURRENT_USER.display_name, task: t.title },
      read_at: null,
      created_at: new Date().toISOString(),
    };
    set((st) => ({ notifications: [n, ...st.notifications] }));
    get().emit("notification:new", n);
  },

  setMonitoringConsent: async (memberId, consent) => {
    // Optimistic local update for both modes
    set((st) => ({
      teamMembers: st.teamMembers.map((m) =>
        m.id === memberId
          ? { ...m, monitoring_consent: consent, monitoring_consent_at: consent ? new Date().toISOString() : null }
          : m
      ),
    }));

    if (LIVE) {
      const { error } = await api.setMonitoringConsent(memberId, consent);
      if (error) {
        // Rollback
        set((st) => ({
          teamMembers: st.teamMembers.map((m) =>
            m.id === memberId
              ? { ...m, monitoring_consent: !consent, monitoring_consent_at: !consent ? new Date().toISOString() : null }
              : m
          ),
        }));
        console.error("[setMonitoringConsent] remote failed", error);
      }
      // Realtime will confirm; no need to addActivity (DB could have its own trigger)
      return;
    }

    get().addActivity({
      team_id: get().team?.id ?? null,
      connection_id: null,
      task_id: null,
      action_type: consent ? "consent_granted" : "consent_revoked",
    });
    get().emit("consent:change", { memberId, consent });
  },

  setSelectedMember: (id) => set({ selectedMemberId: id }),

  createTeam: async (input) => {
    const userId = get().currentUser.id;

    if (LIVE) {
      const { team, error } = await api.createTeam({
        name: input.name,
        adminUserId: userId,
        watchlist_apps: input.watchlist_apps,
      });
      if (error || !team) {
        console.error("[createTeam] remote failed", error);
        get().emit("action:error", { action: "createTeam", error });
        return;
      }
      // Hydrate the team + admin's own team_members row
      set((st) => ({
        team,
        teamMembers: [{
          id: "pending", // Realtime will replace this with the real row id
          team_id: team.id,
          user_id: userId,
          role: "admin",
          status: "active",
          monitoring_consent: false,
          monitoring_consent_at: null,
          joined_at: team.created_at,
          user: get().currentUser,
        }, ...st.teamMembers],
        mode: "team",
      }));
      get().emit("team:created", team);
      return;
    }

    // ── DEMO MODE ──
    const teamId = nextId("t");
    const memberId = nextId("tm");
    const newTeam: Team = {
      id: teamId,
      admin_id: CURRENT_USER_ID,
      name: input.name.trim(),
      watchlist_apps: input.watchlist_apps ?? ["WhatsApp", "Instagram", "YouTube"],
      created_at: new Date().toISOString(),
    };
    const adminMember: TeamMember = {
      id: memberId,
      team_id: teamId,
      user_id: CURRENT_USER_ID,
      role: "admin",
      status: "active",
      monitoring_consent: false,
      monitoring_consent_at: null,
      joined_at: newTeam.created_at,
      user: CURRENT_USER,
    };
    set((st) => ({
      team: newTeam,
      teamMembers: [adminMember, ...st.teamMembers.filter((m) => m.user_id !== CURRENT_USER_ID)],
      mode: "team",
    }));
    get().addActivity({
      team_id: teamId,
      connection_id: null,
      task_id: null,
      action_type: "task_created",
      meta: { team_name: newTeam.name },
    });
    get().emit("team:created", newTeam);
  },

  setUsageAccessGranted: (granted) => set({ usageAccessGranted: granted }),

  completeMonitoringGate: async () => {
    const userId = get().currentUser.id;
    const member = get().teamMembers.find((m) => m.user_id === userId);

    set((st) => ({
      usageAccessGranted: true,
      teamMembers: st.teamMembers.map((m) =>
        m.user_id === userId
          ? { ...m, monitoring_consent: true, monitoring_consent_at: new Date().toISOString() }
          : m
      ),
      settings: { ...st.settings, usage_tracking_enabled: true },
    }));

    if (LIVE && member) {
      const { error } = await api.setMonitoringConsent(member.id, true);
      if (error) console.error("[completeMonitoringGate] remote consent write failed", error);
    } else if (!LIVE && member) {
      get().addActivity({
        team_id: get().team?.id ?? null,
        connection_id: null,
        task_id: null,
        action_type: "consent_granted",
      });
    }
    get().emit("consent:change", { memberId: member?.id, consent: true });
    get().emit("monitoring:gate_completed", {});
  },

  markNotificationRead: async (id) => {
    set((st) => ({
      notifications: st.notifications.map((n) =>
        n.id === id ? { ...n, read_at: new Date().toISOString() } : n
      ),
    }));
    if (LIVE) {
      await api.markNotificationRead(id, new Date().toISOString());
    }
  },

  markAllNotificationsRead: async () => {
    const now = new Date().toISOString();
    set((st) => ({
      notifications: st.notifications.map((n) => (n.read_at ? n : { ...n, read_at: now })),
    }));
    if (LIVE) {
      // Mark each individually — Supabase doesn't have a bulk update RPC
      // by default; for small lists this is fine.
      await Promise.all(
        get().notifications
          .filter((n) => n.read_at === now)
          .map((n) => api.markNotificationRead(n.id, now))
      );
    }
  },

  updateSettings: async (patch) => {
    set((st) => ({ settings: { ...st.settings, ...patch } }));
    if (LIVE) {
      const userId = get().currentUser.id;
      await api.updateUserSettings(userId, patch);
    }
  },

  recordFocusSession: async (s) => {
    const userId = get().currentUser.id;
    if (LIVE) {
      const { browserSupabase } = await import("./supabase/client");
      if (!browserSupabase) return;
      const startedAt = new Date(Date.now() - s.duration_minutes * 60000).toISOString();
      const endedAt = new Date().toISOString();
      const { error } = await browserSupabase.from("focus_sessions").insert({
        user_id: userId,
        duration_minutes: s.duration_minutes,
        started_at: startedAt,
        ended_at: endedAt,
        tasks_completed: s.tasks_completed,
        success: s.success,
      });
      if (error) console.error("[recordFocusSession] remote failed", error);
      // Realtime doesn't include focus_sessions in the publication (privacy),
      // so refetch manually after insert.
      const sessions = await api.fetchFocusSessions(userId);
      if (sessions.length) set({ focusSessions: sessions });
      return;
    }

    const session: FocusSession = {
      id: nextId("fs"),
      user_id: CURRENT_USER_ID,
      duration_minutes: s.duration_minutes,
      started_at: new Date(Date.now() - s.duration_minutes * 60000).toISOString(),
      ended_at: new Date().toISOString(),
      tasks_completed: s.tasks_completed,
      success: s.success,
    };
    set((st) => ({ focusSessions: [session, ...st.focusSessions] }));
    get().addActivity({ team_id: null, connection_id: null, task_id: null, action_type: "focus_completed" });
  },

  signOut: async () => {
    if (LIVE) {
      await api.signOut();
    }
    // Reset to live-mode initial state
    set({
      authRequired: true,
      authReady: true,
      currentUser: EMPTY_USER,
      mode: "solo",
      section: "dashboard",
      team: null,
      teamMembers: [],
      duoConnection: null,
      tasks: [],
      activities: [],
      notifications: [],
      usageSnapshot: null,
      appUsage: [],
      weeklyArchive: [],
      focusSessions: [],
      productivityScore: null,
      settings: EMPTY_SETTINGS,
      presence: {},
      memberUsage: {},
      selectedMemberId: null,
      usageAccessGranted: false,
    });
    get().emit("auth:signed_out", {});
  },
}));

// Workload helper — exposed for components that want to derive workload
// status without subscribing to the whole store.
export function computeWorkloadFor(
  member: { user_id: string; role: Role },
  tasks: Task[]
): WorkloadStatus {
  if (member.role === "admin") return "free";
  const memberTasks = tasks.filter(
    (t) => t.assigned_to === member.user_id && t.status !== "completed"
  );
  if (memberTasks.length === 0) return "free";
  if (memberTasks.some((t) => t.working_on_it)) return "working";
  return "busy";
}
