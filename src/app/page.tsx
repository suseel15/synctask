"use client";

import { AppShell } from "@/components/synctask/app-shell";
import { ConsentGate } from "@/components/synctask/consent-gate";
import { AuthScreen } from "@/components/synctask/auth-screen";
import { useSyncTask } from "@/lib/store";
import { DashboardSection } from "@/components/synctask/sections/dashboard";
import { TasksSection } from "@/components/synctask/sections/tasks";
import { CalendarSection } from "@/components/synctask/sections/calendar";
import { HealthSection } from "@/components/synctask/sections/health";
import { FocusSection } from "@/components/synctask/sections/focus";
import { TeamSection } from "@/components/synctask/sections/team";
import { AdminSection } from "@/components/synctask/sections/admin";
import { ProfileSection } from "@/components/synctask/sections/profile";
import { Loader2 } from "lucide-react";

export default function Page() {
  const section = useSyncTask((s) => s.section);
  const mode = useSyncTask((s) => s.mode);
  const team = useSyncTask((s) => s.team);
  const teamMembers = useSyncTask((s) => s.teamMembers);
  const currentUser = useSyncTask((s) => s.currentUser);
  const usageAccessGranted = useSyncTask((s) => s.usageAccessGranted);
  const liveMode = useSyncTask((s) => s.liveMode);
  const authReady = useSyncTask((s) => s.authReady);
  const authRequired = useSyncTask((s) => s.authRequired);

  // ── LIVE MODE bootstrap flow ──
  // 1. authReady=false → show loading splash (useBootstrapSession is running)
  // 2. authReady=true && authRequired=true → show AuthScreen
  // 3. authReady=true && authRequired=false → show normal app
  // In DEMO MODE authReady=true and authRequired=false on first render.
  if (liveMode && !authReady) {
    return (
      <div className="h-[100dvh] flex flex-col items-center justify-center gap-3 bg-background">
        <Loader2 className="size-6 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Loading SyncTask…</p>
      </div>
    );
  }

  if (liveMode && authRequired) {
    return <AuthScreen />;
  }

  // ── Addition 1: Compulsory monitoring gate ──
  // Gate condition: team mode + this user belongs to an active team + their
  // monitoring_consent is still false (or OS-level permission was revoked
  // out-of-band). Duo / solo users skip this entirely.
  const myMember = teamMembers.find((m) => m.user_id === currentUser.id);
  const gateRequired =
    mode === "team" &&
    !!team &&
    !!myMember &&
    myMember.role === "member" &&
    (!myMember.monitoring_consent || !usageAccessGranted);

  if (gateRequired) {
    return <ConsentGate />;
  }

  return (
    <AppShell>
      {section === "dashboard" && <DashboardSection />}
      {section === "tasks"     && <TasksSection />}
      {section === "calendar"  && <CalendarSection />}
      {section === "health"    && <HealthSection />}
      {section === "focus"     && <FocusSection />}
      {section === "team"      && <TeamSection />}
      {section === "admin"     && <AdminSection />}
      {section === "profile"   && <ProfileSection />}
    </AppShell>
  );
}
