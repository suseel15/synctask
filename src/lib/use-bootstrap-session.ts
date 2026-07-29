// ============================================================================
// useBootstrapSession — Live-mode auth bootstrap
// ============================================================================
// Called once from AppShell on mount. In DEMO MODE this is a no-op (the store
// is already seeded with mock data). In LIVE MODE it:
//
//   1. Calls supabase.auth.getUser() to check for an existing session
//   2. If no session → sets authRequired=true (AuthScreen mounts)
//   3. If session exists:
//        a. setCurrentUser() with the real Supabase user
//        b. fetchTeamForUser() → setTeam + setMode("team")
//        c. fetchTeamMembers() → setTeamMembers
//        d. fetchTasks() → setTasks
//        e. fetchNotifications() → setNotifications
//        f. fetchMemberUsage(self) → setUsage
//        g. fetchFocusSessions() → setFocusSessions
//        h. fetchProductivityScore(today) → setProductivityScore
//        i. fetchUserSettings() → setSettings
//        j. setAuthReady(true) → AppShell renders normally
//
// Also subscribes to supabase.auth.onAuthStateChange so sign-in / sign-out
// from other tabs (or the AuthScreen) re-runs the bootstrap.
// ============================================================================

"use client";

import { useEffect, useRef } from "react";
import { useSyncTask } from "@/lib/store";
import { browserSupabase, isSupabaseConfigured } from "@/lib/supabase/client";
import * as api from "@/lib/api";

export function useBootstrapSession(): void {
  const ranRef = useRef(false);
  const setCurrentUser = useSyncTask((s) => s.setCurrentUser);
  const setTeam = useSyncTask((s) => s.setTeam);
  const setTeamMembers = useSyncTask((s) => s.setTeamMembers);
  const setTasks = useSyncTask((s) => s.setTasks);
  const setNotifications = useSyncTask((s) => s.setNotifications);
  const setActivities = useSyncTask((s) => s.setActivities);
  const setUsage = useSyncTask((s) => s.setUsage);
  const setFocusSessions = useSyncTask((s) => s.setFocusSessions);
  const setProductivityScore = useSyncTask((s) => s.setProductivityScore);
  const setSettings = useSyncTask((s) => s.setSettings);
  const setModeDirect = useSyncTask((s) => s.setModeDirect);
  const setDuoConnection = useSyncTask((s) => s.setDuoConnection);
  const setAuthReady = useSyncTask((s) => s.setAuthReady);
  const setAuthRequired = useSyncTask((s) => s.setAuthRequired);
  const setUsageAccessGranted = useSyncTask((s) => s.setUsageAccessGranted);
  const completeMonitoringGate = useSyncTask((s) => s.completeMonitoringGate);

  useEffect(() => {
    if (!isSupabaseConfigured || !browserSupabase) {
      // DEMO MODE — store is already seeded.
      return;
    }
    if (ranRef.current) return;
    ranRef.current = true;

    // Local non-null reference — TS can't follow the null-check into nested
    // closures, so we bind to a const here.
    const sb = browserSupabase;
    let cancelled = false;

    const hydrate = async () => {
      const { data } = await sb.auth.getUser();
      if (cancelled) return;
      if (!data.user) {
        setAuthRequired(true);
        setAuthReady(true);
        return;
      }

      // 1. Real user
      const user = {
        id: data.user.id,
        email: data.user.email ?? "",
        display_name: (data.user.user_metadata?.display_name as string) ?? data.user.email?.split("@")[0] ?? "User",
        avatar_url: (data.user.user_metadata?.avatar_url as string) ?? null,
        created_at: data.user.created_at ?? new Date().toISOString(),
      };
      setCurrentUser(user);

      // 2. Team + members
      const team = await api.fetchTeamForUser(user.id);
      setTeam(team);
      if (team) {
        setModeDirect("team");
        const [members, tasks, activities, notifications] = await Promise.all([
          api.fetchTeamMembers(team.id),
          api.fetchTasks({ teamId: team.id }),
          api.fetchActivities({ teamId: team.id, limit: 50 }),
          api.fetchNotifications(user.id),
        ]);
        if (cancelled) return;
        setTeamMembers(members);
        setTasks(tasks);
        setActivities(activities);
        setNotifications(notifications);

        // 3. Monitoring gate status — if this user is a non-admin member with
        // monitoring_consent=true, assume OS-level Usage Access was already
        // granted in a prior session. The ConsentGate re-verifies on mount.
        const myMember = members.find((m) => m.user_id === user.id);
        if (myMember && myMember.role === "member" && myMember.monitoring_consent) {
          setUsageAccessGranted(true);
        } else if (myMember && myMember.role === "admin") {
          // Admins aren't gated
          setUsageAccessGranted(true);
        }
      } else {
        // Check for duo connection
        const connections = await api.fetchConnections(user.id);
        if (cancelled) return;
        if (connections.length > 0) {
          setDuoConnection(connections[0]);
          setModeDirect("duo");
          const [tasks, activities, notifications] = await Promise.all([
            api.fetchTasks({ connectionId: connections[0].id }),
            api.fetchActivities({ connectionId: connections[0].id, limit: 50 }),
            api.fetchNotifications(user.id),
          ]);
          if (cancelled) return;
          setTasks(tasks);
          setActivities(activities);
          setNotifications(notifications);
        } else {
          setModeDirect("solo");
          const [tasks, notifications] = await Promise.all([
            api.fetchTasks({ userId: user.id }),
            api.fetchNotifications(user.id),
          ]);
          if (cancelled) return;
          setTasks(tasks);
          setNotifications(notifications);
        }
      }

      // 4. Own usage / focus / settings / productivity (parallel, best-effort)
      const [usage, focusSessions, settings, productivity] = await Promise.all([
        api.fetchMemberUsage(user.id),
        api.fetchFocusSessions(user.id),
        api.fetchUserSettings(user.id),
        api.fetchProductivityScore(user.id, new Date().toISOString().slice(0, 10)),
      ]);
      if (cancelled) return;
      setUsage(usage);
      if (focusSessions.length) setFocusSessions(focusSessions);
      if (settings) setSettings(settings);
      if (productivity) setProductivityScore(productivity);

      setAuthRequired(false);
      setAuthReady(true);
    };

    hydrate().catch((e) => {
      console.error("[useBootstrapSession] hydration failed", e);
      setAuthReady(true);
      setAuthRequired(true);
    });

    // ── Auth state listener ──
    // Catches sign-in from AuthScreen, sign-out from Profile, and cross-tab
    // session changes. On SIGNED_IN we re-hydrate; on SIGNED_OUT we reset.
    const { data: sub } = sb.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) {
        setAuthRequired(true);
        setAuthReady(true);
        return;
      }
      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
        // Re-run hydration (the ranRef guard is bypassed by force-setting false)
        ranRef.current = false;
        if (!cancelled) hydrate();
      }
    });

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [
    setCurrentUser, setTeam, setTeamMembers, setTasks, setNotifications,
    setActivities, setUsage, setFocusSessions, setProductivityScore,
    setSettings, setModeDirect, setDuoConnection, setAuthReady,
    setAuthRequired, setUsageAccessGranted, completeMonitoringGate,
  ]);
}
