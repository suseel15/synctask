// SyncTask Zustand store — single source of truth for the demo.
// In production, swap the action bodies with supabase mutations + realtime
// subscriptions; the public API (state shape + action signatures) is
// designed to map cleanly onto Supabase Realtime broadcasts.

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

type Listener = (event: { type: string; payload?: unknown }) => void;

interface SyncTaskState {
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
  // True when the member has granted Android Usage Access to SyncTask AND
  // monitoring_consent is true. While this is false (for a team-mode member),
  // the ConsentGate component intercepts the entire app and the dashboard is
  // unreachable. Duo / solo users are unaffected.
  usageAccessGranted: boolean;

  // pub/sub
  _listeners: Set<Listener>;

  // actions
  setSection: (s: SectionKey) => void;
  setMode: (m: Mode) => void;
  // ── Realtime hydration setters ──
  // Used by useRealtimeSync() to push live Supabase row updates into the
  // store. In demo mode these are never called (the store already drives
  // everything internally), but they exist so the realtime hook has a
  // uniform write-path regardless of mode.
  setTeamMembers: (members: TeamMember[]) => void;
  setTasks: (tasks: Task[]) => void;
  setNotifications: (notifications: AppNotification[]) => void;
  setTeam: (team: Team | null) => void;
  createTask: (input: {
    title: string;
    due_date: string | null;
    type: "personal" | "shared";
    assignment_mode: "assigned" | "open";
    assigned_to?: string | null;
  }) => void;
  toggleWorkingOnIt: (taskId: string) => void;
  completeTask: (taskId: string) => void;
  claimTask: (taskId: string) => void;
  requestHelp: (taskId: string) => void;
  setMonitoringConsent: (memberId: string, consent: boolean) => void;
  setSelectedMember: (id: string | null) => void;
  // ── Create team (used when no team exists for the current admin) ──
  // In demo mode this just seeds the store with a new Team + the admin's
  // own team_members row. In production, lib/api.ts → createTeam() does
  // the Supabase insert; this store action mirrors the result locally so
  // the UI flips immediately.
  createTeam: (input: { name: string; watchlist_apps?: string[] }) => void;
  // Addition 1 — gate actions
  setUsageAccessGranted: (granted: boolean) => void;
  // Convenience: completes the full gate flow in one call — marks the OS-level
  // Usage Access as granted AND flips monitoring_consent=true on the current
  // user's team_members row. Used by ConsentGate after the member returns
  // from Android Settings with permission granted.
  completeMonitoringGate: () => void;
  addActivity: (a: Omit<Activity, "id" | "created_at" | "user_id"> & { user_id?: string }) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  updateSettings: (patch: Partial<UserSettings>) => void;
  recordFocusSession: (s: Omit<FocusSession, "id" | "user_id" | "started_at" | "ended_at"> & { duration_minutes: number; success: boolean; tasks_completed: number }) => void;
  subscribe: (fn: Listener) => () => void;
  emit: (type: string, payload?: unknown) => void;
}

function nextId(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export const useSyncTask = create<SyncTaskState>((set, get) => ({
  currentUser: CURRENT_USER,
  mode: DEMO_MODE,
  section: "dashboard",
  team: DEMO_TEAM,
  teamMembers: DEMO_TEAM_MEMBERS,
  duoConnection: DEMO_DUO_CONNECTION,
  tasks: DEMO_TASKS,
  activities: DEMO_ACTIVITIES,
  notifications: DEMO_NOTIFICATIONS,
  usageSnapshot: DEMO_USAGE_SNAPSHOT,
  appUsage: DEMO_APP_USAGE,
  weeklyArchive: DEMO_WEEKLY_ARCHIVE,
  focusSessions: DEMO_FOCUS_SESSIONS,
  productivityScore: DEMO_PRODUCTIVITY_SCORE,
  settings: DEMO_USER_SETTINGS,
  presence: DEMO_PRESENCE,
  memberUsage: MEMBER_USAGE_BY_USER,
  selectedMemberId: null,
  // Default true for the demo — the current user (Alex Morgan / admin) is
  // already past the gate. Set to false in real auth flow when a team member
  // logs in without monitoring_consent=true. See completeMonitoringGate().
  usageAccessGranted: true,
  _listeners: new Set(),

  setSection: (s) => set({ section: s }),

  setMode: (m) => set({ mode: m }),

  // ── Realtime hydration setters ──
  // Direct write-paths used by useRealtimeSync() to mirror live Supabase
  // row changes into the store. No-op for demo users (Supabase not
  // configured), but the contract is identical so the UI doesn't care.
  setTeamMembers: (members) => set({ teamMembers: members }),
  setTasks: (tasks) => set({ tasks }),
  setNotifications: (notifications) => set({ notifications }),
  setTeam: (team) => set({ team }),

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

  createTask: (input) => {
    const t: Task = {
      id: nextId("tk"),
      team_id: get().mode === "team" ? get().team?.id ?? null : null,
      connection_id: get().mode === "duo" ? get().duoConnection?.id ?? null : null,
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

  toggleWorkingOnIt: (taskId) => {
    set((st) => ({
      tasks: st.tasks.map((t) =>
        t.id === taskId
          ? { ...t, working_on_it: !t.working_on_it, status: !t.working_on_it ? "in_progress" : "pending" }
          : t
      ),
    }));
    const t = get().tasks.find((x) => x.id === taskId);
    if (t?.working_on_it) {
      get().addActivity({ team_id: t.team_id, connection_id: t.connection_id, task_id: t.id, action_type: "working_on_it" });
    }
    get().emit("task:update", { taskId });
  },

  completeTask: (taskId) => {
    set((st) => ({
      tasks: st.tasks.map((t) =>
        t.id === taskId
          ? { ...t, status: "completed", completed_by: CURRENT_USER_ID, completed_at: new Date().toISOString(), working_on_it: false }
          : t
      ),
    }));
    const t = get().tasks.find((x) => x.id === taskId);
    if (t) {
      get().addActivity({ team_id: t.team_id, connection_id: t.connection_id, task_id: t.id, action_type: "task_completed" });
    }
    get().emit("task:update", { taskId });
  },

  // Atomic claim (race-condition safe via functional state update)
  claimTask: (taskId) => {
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

  requestHelp: (taskId) => {
    const t = get().tasks.find((x) => x.id === taskId);
    if (!t) return;
    get().addActivity({ team_id: t.team_id, connection_id: t.connection_id, task_id: t.id, action_type: "help_requested" });
    const n: AppNotification = {
      id: nextId("n"),
      team_id: t.team_id,
      connection_id: t.connection_id,
      recipient_id: CURRENT_USER_ID, // for demo, surface to admin (self)
      type: "help_requested",
      payload: { from: CURRENT_USER.display_name, task: t.title },
      read_at: null,
      created_at: new Date().toISOString(),
    };
    set((st) => ({ notifications: [n, ...st.notifications] }));
    get().emit("notification:new", n);
  },

  setMonitoringConsent: (memberId, consent) => {
    set((st) => ({
      teamMembers: st.teamMembers.map((m) =>
        m.id === memberId
          ? { ...m, monitoring_consent: consent, monitoring_consent_at: consent ? new Date().toISOString() : null }
          : m
      ),
    }));
    get().addActivity({
      team_id: get().team?.id ?? null,
      connection_id: null,
      task_id: null,
      action_type: consent ? "consent_granted" : "consent_revoked",
    });
    get().emit("consent:change", { memberId, consent });
  },

  setSelectedMember: (id) => set({ selectedMemberId: id }),

  // ── Create team ──
  // Mirrors what lib/api.ts → createTeam() does on the server. Seeds the
  // store with a new Team row + the admin's own team_members row so the UI
  // flips to Team Mode immediately, then emits an event so listeners
  // (realtime, analytics) can react.
  createTeam: (input) => {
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
      action_type: "task_created", // closest existing type; in prod we'd add team_created
      meta: { team_name: newTeam.name },
    });
    get().emit("team:created", newTeam);
  },

  // ── Addition 1: gate actions ──
  setUsageAccessGranted: (granted) => set({ usageAccessGranted: granted }),

  // Called by ConsentGate after the member returns from Android Settings →
  // Usage Access with permission granted. Flips the OS flag AND mirrors it
  // to monitoring_consent on the current user's team_members row (so RLS
  // immediately allows admin SELECTs on their usage rows).
  completeMonitoringGate: () => {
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
    if (member) {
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
  markNotificationRead: (id) =>
    set((st) => ({
      notifications: st.notifications.map((n) =>
        n.id === id ? { ...n, read_at: new Date().toISOString() } : n
      ),
    })),

  markAllNotificationsRead: () =>
    set((st) => ({
      notifications: st.notifications.map((n) =>
        n.read_at ? n : { ...n, read_at: new Date().toISOString() }
      ),
    })),

  updateSettings: (patch) =>
    set((st) => ({ settings: { ...st.settings, ...patch } })),

  recordFocusSession: (s) => {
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
