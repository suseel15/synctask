// ============================================================================
// SyncTask — Supabase Realtime subscriptions
// ============================================================================
// Live-updates the Zustand store when underlying Postgres rows change. This is
// what makes "consent drops propagate live across admin/member devices" — when
// a member toggles their monitoring_consent off, every admin currently viewing
// the Admin Dashboard gets the revocation reflected within ~100ms without
// re-fetching.
//
// Three subscription channels (all gated by RLS — the client only receives
// events for rows the current session can SELECT):
//
//   1. team_members  — INSERT / UPDATE / DELETE
//       → keeps store.teamMembers in sync (consent flips, new joins, removals)
//
//   2. tasks         — INSERT / UPDATE
//       → keeps store.tasks in sync (status, working_on_it, assignment, claims)
//
//   3. notifications — INSERT
//       → pushes new rows into store.notifications so the bell badge live-pings
//
// In demo mode (no Supabase env vars) this hook is a no-op — the Zustand store
// already drives all UI updates directly, so demo behaviour is unchanged.
// ============================================================================

"use client";

import { useEffect, useRef } from "react";
import { useSyncTask } from "@/lib/store";
import { browserSupabase, isSupabaseConfigured } from "@/lib/supabase/client";
import type {
  TeamMember, Task, AppNotification,
} from "@/types";

/**
 * Mount this hook once at the app root (AppShell). It activates the three
 * realtime channels, hydrates the store from live data on first mount, and
 * tears down the subscriptions on unmount.
 *
 * Returns nothing — it mutates the Zustand store directly.
 */
export function useRealtimeSync(opts: {
  teamId?: string | null;
  userId?: string;
}): void {
  const { teamId, userId } = opts;
  const hydratingRef = useRef(false);
  const setTeamMembers = useSyncTask((s) => s.setTeamMembers);
  const setTasks = useSyncTask((s) => s.setTasks);
  const setNotifications = useSyncTask((s) => s.setNotifications);

  useEffect(() => {
    if (!isSupabaseConfigured || !browserSupabase || !teamId || !userId) {
      // Demo mode — store already drives everything. Nothing to do.
      return;
    }

    // Local non-null reference — TS can't follow the null-check into nested
    // closures, so we bind to a const here.
    const sb = browserSupabase;
    let mounted = true;
    const channels: ReturnType<typeof sb.channel>[] = [];

    // ── 1. Initial hydration ─────────────────────────────────────────────
    // Pull the current state once on mount so the store starts in sync with
    // the backend, then let realtime events keep it that way.
    (async () => {
      if (hydratingRef.current) return;
      hydratingRef.current = true;
      try {
        const [membersRes, tasksRes, notifsRes] = await Promise.all([
          sb
            .from("team_members")
            .select("*, user:users(*)")
            .eq("team_id", teamId)
            .eq("status", "active")
            .order("joined_at", { ascending: true }),
          sb
            .from("tasks")
            .select("*, creator:users!created_by(*), assignee:users!assigned_to(*)")
            .eq("team_id", teamId)
            .order("created_at", { ascending: false }),
          sb
            .from("notifications")
            .select("*")
            .eq("recipient_id", userId)
            .order("created_at", { ascending: false })
            .limit(50),
        ]);
        if (!mounted) return;
        if (membersRes.data) setTeamMembers(membersRes.data as unknown as TeamMember[]);
        if (tasksRes.data)   setTasks(tasksRes.data as unknown as Task[]);
        if (notifsRes.data)  setNotifications(notifsRes.data as unknown as AppNotification[]);
      } catch (e) {
        console.error("[useRealtimeSync] hydration failed", e);
      }
    })();

    // ── 2. team_members channel — consent flips & joins/removals ─────────
    const membersChannel = sb
      .channel(`team_members:${teamId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "team_members", filter: `team_id=eq.${teamId}` },
        (payload) => {
          if (!mounted) return;
          const current = useSyncTask.getState().teamMembers;
          if (payload.eventType === "DELETE") {
            const oldRow = payload.old as TeamMember;
            setTeamMembers(current.filter((m) => m.id !== oldRow.id));
            return;
          }
          const row = payload.new as TeamMember;
          // For UPDATE we need to also refetch the joined `user:users(*)` —
          // Supabase Realtime payloads don't include joined rows by default.
          // Rather than do a per-event fetch, we lazy-merge with what we have.
          const existing = current.find((m) => m.id === row.id);
          if (existing) {
            setTeamMembers(current.map((m) => (m.id === row.id ? { ...m, ...row } : m)));
          } else {
            // New row — push a placeholder; the next full hydration (or a
            // re-mount) will fill in the user join. This is rare (only on
            // team-member invite accept) so the brief staleness is acceptable.
            setTeamMembers([...current, { ...row, user: undefined } as TeamMember]);
            // Immediately refetch this single row's joined user data.
            sb
              .from("team_members")
              .select("*, user:users(*)")
              .eq("id", row.id)
              .single()
              .then(({ data }) => {
                if (!mounted || !data) return;
                const next = useSyncTask.getState().teamMembers.map((m) =>
                  m.id === row.id ? (data as unknown as TeamMember) : m
                );
                setTeamMembers(next);
              });
          }
        }
      )
      .subscribe();
    channels.push(membersChannel);

    // ── 3. tasks channel — status / claim / complete ─────────────────────
    const tasksChannel = sb
      .channel(`tasks:${teamId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "tasks", filter: `team_id=eq.${teamId}` },
        (payload) => {
          if (!mounted) return;
          const current = useSyncTask.getState().tasks;
          if (payload.eventType === "DELETE") {
            const oldRow = payload.old as Task;
            setTasks(current.filter((t) => t.id !== oldRow.id));
            return;
          }
          const row = payload.new as Task;
          const existing = current.find((t) => t.id === row.id);
          if (existing) {
            setTasks(current.map((t) => (t.id === row.id ? { ...t, ...row } : t)));
          } else {
            setTasks([{ ...row }, ...current]);
          }
        }
      )
      .subscribe();
    channels.push(tasksChannel);

    // ── 4. notifications channel — new rows for this user ────────────────
    const notifChannel = sb
      .channel(`notifications:${userId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `recipient_id=eq.${userId}` },
        (payload) => {
          if (!mounted) return;
          const row = payload.new as AppNotification;
          const current = useSyncTask.getState().notifications;
          // Dedupe — Realtime can sometimes replay an insert we already pulled.
          if (current.some((n) => n.id === row.id)) return;
          setNotifications([row, ...current].slice(0, 100));
        }
      )
      .subscribe();
    channels.push(notifChannel);

    return () => {
      mounted = false;
      for (const ch of channels) {
        try { sb.removeChannel(ch); } catch { /* ignore */ }
      }
    };
  }, [teamId, userId, setTeamMembers, setTasks, setNotifications]);
}
