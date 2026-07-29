"use client";

import { AppShell } from "@/components/synctask/app-shell";
import { useSyncTask } from "@/lib/store";
import { DashboardSection } from "@/components/synctask/sections/dashboard";
import { TasksSection } from "@/components/synctask/sections/tasks";
import { CalendarSection } from "@/components/synctask/sections/calendar";
import { WellbeingSection } from "@/components/synctask/sections/wellbeing";
import { FocusSection } from "@/components/synctask/sections/focus";
import { TeamSection } from "@/components/synctask/sections/team";
import { AdminSection } from "@/components/synctask/sections/admin";
import { ProfileSection } from "@/components/synctask/sections/profile";

export default function Page() {
  const section = useSyncTask((s) => s.section);

  return (
    <AppShell>
      {section === "dashboard" && <DashboardSection />}
      {section === "tasks"     && <TasksSection />}
      {section === "calendar"  && <CalendarSection />}
      {section === "wellbeing" && <WellbeingSection />}
      {section === "focus"     && <FocusSection />}
      {section === "team"      && <TeamSection />}
      {section === "admin"     && <AdminSection />}
      {section === "profile"   && <ProfileSection />}
    </AppShell>
  );
}
