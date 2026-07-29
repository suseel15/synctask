"use client";

import { useSyncTask } from "@/lib/store";
import { SectionHeader } from "@/components/synctask/section-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CreateTeamSheet } from "@/components/synctask/create-team-sheet";
import {
  Smartphone, Bell, Mail, ShieldCheck, ShieldOff, LogOut, Moon, Sun,
} from "lucide-react";
import { useTheme } from "next-themes";
import { toast } from "sonner";

function initials(name: string) {
  return name.split(" ").map((w) => w[0]).slice(0, 2).join("");
}

export function ProfileSection() {
  const currentUser = useSyncTask((s) => s.currentUser);
  const settings = useSyncTask((s) => s.settings);
  const updateSettings = useSyncTask((s) => s.updateSettings);
  const mode = useSyncTask((s) => s.mode);
  const setMode = useSyncTask((s) => s.setMode);
  const team = useSyncTask((s) => s.team);
  const teamMembers = useSyncTask((s) => s.teamMembers);
  const liveMode = useSyncTask((s) => s.liveMode);
  const signOut = useSyncTask((s) => s.signOut);
  const myMember = teamMembers.find((m) => m.user_id === currentUser.id);
  const { theme, setTheme } = useTheme();

  const togglePref = (key: keyof typeof settings.notification_prefs) => {
    updateSettings({
      notification_prefs: { ...settings.notification_prefs, [key]: !settings.notification_prefs[key] },
    });
  };

  return (
    <div className="space-y-4">
      <SectionHeader title="Profile & Settings" />

      {/* User card */}
      <Card className="p-4">
        <div className="flex items-center gap-3">
          <Avatar className="size-14">
            <AvatarFallback className="bg-primary/15 text-primary text-lg">
              {initials(currentUser.display_name)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <div className="font-semibold">{currentUser.display_name}</div>
            <div className="text-sm text-muted-foreground truncate">{currentUser.email}</div>
            <Badge variant="secondary" className="mt-1 capitalize">{myMember?.role ?? "member"}</Badge>
          </div>
        </div>
      </Card>

      {/* Mode switcher */}
      <Card className="p-4">
        <Label className="text-sm font-semibold">Working mode</Label>
        <p className="text-xs text-muted-foreground mb-3">
          Switch between Duo Mode (1:1 partner) and Team Mode (admin + members).
        </p>
        <ToggleGroup
          type="single"
          value={mode}
          onValueChange={(v) => v && setMode(v as "duo" | "team" | "solo")}
          className="justify-start"
        >
          <ToggleGroupItem value="duo" aria-label="Duo">Duo</ToggleGroupItem>
          <ToggleGroupItem value="team" aria-label="Team">Team</ToggleGroupItem>
          <ToggleGroupItem value="solo" aria-label="Solo">Solo</ToggleGroupItem>
        </ToggleGroup>
        {/* If user just switched to Team mode but has no team yet, show a
            Create Team CTA inline so they don't end up on an empty Team tab
            with no obvious next step. */}
        {mode === "team" && !team && (
          <div className="mt-3 rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-2">
            <div className="text-xs font-semibold text-primary">
              You don&apos;t have a team yet
            </div>
            <p className="text-xs text-foreground/80 leading-relaxed">
              Create one to start assigning tasks to members and monitoring wellbeing (with consent).
            </p>
            <CreateTeamSheet
              triggerLabel="Create team"
              triggerVariant="default"
              triggerSize="sm"
              triggerClassName="w-full h-9"
            />
          </div>
        )}
        {mode === "team" && team && (
          <div className="mt-3 text-xs text-muted-foreground flex items-center gap-1.5">
            <ShieldCheck className="size-3.5 text-primary" />
            Current team: <span className="font-medium text-foreground">{team.name}</span>
          </div>
        )}
      </Card>

      {/* Privacy & consent */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <Smartphone className="size-4" />
          <Label className="text-sm font-semibold">Privacy &amp; usage tracking</Label>
        </div>
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm">Device usage tracking</div>
              <div className="text-xs text-muted-foreground">
                Read screen time &amp; app usage from Android UsageStatsManager.
              </div>
            </div>
            <Switch
              checked={settings.usage_tracking_enabled}
              onCheckedChange={(v) => {
                updateSettings({ usage_tracking_enabled: v });
                toast.success(v ? "Usage tracking enabled" : "Usage tracking paused");
              }}
            />
          </div>
          <Separator />
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm flex items-center gap-1.5">
                Team monitoring
                {myMember?.monitoring_consent ? (
                  <Badge variant="secondary" className="text-[10px] gap-1"><ShieldCheck className="size-3" /> Sharing</Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px] gap-1"><ShieldOff className="size-3" /> Off</Badge>
                )}
              </div>
              <div className="text-xs text-muted-foreground">
                Allow {team?.name}&apos;s admin to view your monitoring data.
              </div>
            </div>
            {myMember && (
              <Switch
                checked={myMember.monitoring_consent}
                onCheckedChange={(v) => {
                  useSyncTask.getState().setMonitoringConsent(myMember.id, v);
                  toast.success(v ? "Admin can now view your usage data" : "Admin access revoked");
                }}
              />
            )}
          </div>
          <p className="text-xs text-muted-foreground bg-muted/40 p-2.5 rounded-md">
            You can revoke consent at any time. Revocation is enforced at the database
            level (RLS) — admins immediately lose visibility into historical rows too.
          </p>
        </div>
      </Card>

      {/* Notifications */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <Bell className="size-4" />
          <Label className="text-sm font-semibold">Push notifications</Label>
        </div>
        <div className="space-y-2.5">
          {([
            ["push_task_updates", "Task updates (assigned / claimed / completed)"],
            ["push_help_requests", "Help requests"],
            ["push_due_reminders", "Due date reminders"],
            ["push_usage_nudges", "Usage-based AI nudges"],
          ] as const).map(([key, label]) => (
            <div key={key} className="flex items-center justify-between gap-3">
              <span className="text-sm">{label}</span>
              <Switch checked={settings.notification_prefs[key]} onCheckedChange={() => togglePref(key)} />
            </div>
          ))}
        </div>
        <Separator className="my-3" />
        <div className="flex items-center gap-2 mb-3">
          <Mail className="size-4" />
          <Label className="text-sm font-semibold">Email</Label>
        </div>
        <div className="space-y-2.5">
          {([
            ["email_daily_summary", "Daily productivity summary"],
            ["email_weekly_report", "Weekly AI report (Sundays)"],
          ] as const).map(([key, label]) => (
            <div key={key} className="flex items-center justify-between gap-3">
              <span className="text-sm">{label}</span>
              <Switch checked={settings.notification_prefs[key]} onCheckedChange={() => togglePref(key)} />
            </div>
          ))}
        </div>
      </Card>

      {/* Appearance */}
      <Card className="p-4">
        <Label className="text-sm font-semibold">Appearance</Label>
        <div className="flex items-center justify-between mt-2">
          <span className="text-sm text-muted-foreground">Theme</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            className="gap-1.5"
          >
            {theme === "dark" ? <Moon className="size-4" /> : <Sun className="size-4" />}
            {theme === "dark" ? "Dark" : "Light"}
          </Button>
        </div>
      </Card>

      <Button
        variant="ghost"
        className="w-full text-destructive hover:text-destructive"
        onClick={async () => {
          if (!liveMode) {
            toast.info("Signed out (demo)");
            return;
          }
          await signOut();
          toast.success("Signed out");
        }}
      >
        <LogOut className="size-4 mr-2" /> Sign out
      </Button>

      <p className="text-xs text-muted-foreground text-center pt-2">
        SyncTask v1.0 · {liveMode ? "Live Mode" : "Demo Mode"} · Built on Next.js 16, Supabase, Gemini AI, Capacitor.
      </p>
    </div>
  );
}
