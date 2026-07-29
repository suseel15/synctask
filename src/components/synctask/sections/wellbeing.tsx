"use client";

import { useSyncTask } from "@/lib/store";
import { SectionHeader } from "@/components/synctask/section-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ConsentBadge } from "@/components/synctask/consent-badge";
import { formatMinutes } from "@/lib/due-date";
import {
  PieChart, Pie, Cell, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid,
} from "recharts";
import { Smartphone, Unlock, Timer, TrendingDown } from "lucide-react";

const PIE_COLORS = ["#10B981", "#06B6D4", "#F59E0B", "#EF4444", "#8B5CF6", "#EC4899", "#14B8A6"];

function StatTile({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <Card className="p-3">
      <div className="flex items-center gap-2 text-muted-foreground">
        <Icon className="size-3.5" />
        <span className="text-xs">{label}</span>
      </div>
      <div className="text-2xl font-semibold mt-1 tracking-tight">{value}</div>
      {hint && <div className="text-xs text-muted-foreground mt-0.5">{hint}</div>}
    </Card>
  );
}

export function WellbeingSection() {
  const usage = useSyncTask((s) => s.usageSnapshot);
  const appUsage = useSyncTask((s) => s.appUsage);
  const weekly = useSyncTask((s) => s.weeklyArchive);
  const settings = useSyncTask((s) => s.settings);
  const team = useSyncTask((s) => s.team);

  if (!usage) {
    return (
      <div className="space-y-4">
        <SectionHeader title="Digital Wellbeing" />
        <Card className="p-6 text-center text-sm text-muted-foreground">
          Usage tracking is off. Enable it in Settings to see your screen time insights.
        </Card>
      </div>
    );
  }

  // Top apps sorted
  const topApps = [...appUsage].sort((a, b) => b.time_used_today_minutes - a.time_used_today_minutes);
  const maxAppMins = topApps[0]?.time_used_today_minutes ?? 1;

  // Pie data (top 6, rest = "Other")
  const top6 = topApps.slice(0, 6);
  const otherMins = topApps.slice(6).reduce((s, a) => s + a.time_used_today_minutes, 0);
  const pieData = [
    ...top6.map((a) => ({ name: a.app_name, value: a.time_used_today_minutes })),
    ...(otherMins > 0 ? [{ name: "Other", value: otherMins }] : []),
  ];

  // Weekly bar data (Mon-Sun)
  const weeklyData = weekly.map((w, i) => ({
    day: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][i],
    minutes: w.total_screen_time_minutes,
  }));

  const avgWeekly = weekly.reduce((s, w) => s + w.total_screen_time_minutes, 0) / weekly.length;
  const balancePct = Math.max(0, Math.min(100, 100 - Math.round((usage.screen_time_minutes / (avgWeekly || 1)) * 100)));

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Digital Wellbeing"
        subtitle="Driven by real Android UsageStatsManager data."
        action={settings.usage_tracking_enabled && <ConsentBadge status="self" />}
      />

      {/* Monitoring badge for team members */}
      {settings.usage_tracking_enabled && team && (
        <Card className="p-3 bg-primary/5 border-primary/20">
          <div className="flex items-center gap-2 text-sm">
            <div className="size-2 rounded-full bg-primary animate-pulse" />
            <span className="font-medium">Monitoring: ON</span>
            <span className="text-muted-foreground">— visible to your team admin (Alex Morgan)</span>
          </div>
        </Card>
      )}

      {/* Top stat row */}
      <div className="grid grid-cols-3 gap-2">
        <StatTile
          icon={Smartphone}
          label="Screen time"
          value={formatMinutes(usage.screen_time_minutes)}
          hint="today"
        />
        <StatTile
          icon={Unlock}
          label="Unlocks"
          value={String(usage.unlock_count)}
          hint="today"
        />
        <StatTile
          icon={Timer}
          label="Screen on"
          value={formatMinutes(usage.screen_on_minutes)}
          hint="today"
        />
      </div>

      {/* Most used apps */}
      <Card className="p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold">Most used applications</h2>
          <Badge variant="secondary">Today</Badge>
        </div>
        <div className="space-y-2.5">
          {topApps.map((a, i) => (
            <div key={a.id}>
              <div className="flex items-center justify-between text-sm mb-1">
                <span className="font-medium flex items-center gap-2">
                  <span
                    className="size-2.5 rounded-sm"
                    style={{ background: PIE_COLORS[i % PIE_COLORS.length] }}
                  />
                  {a.app_name}
                </span>
                <span className="text-muted-foreground tabular-nums">
                  {formatMinutes(a.time_used_today_minutes)} · {a.launch_count} launches
                </span>
              </div>
              <Progress
                value={(a.time_used_today_minutes / maxAppMins) * 100}
                className="h-1.5"
              />
            </div>
          ))}
        </div>
      </Card>

      {/* Pie chart */}
      <Card className="p-4">
        <h2 className="text-sm font-semibold mb-2">App split</h2>
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="h-44 w-44 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={40}
                  outerRadius={70}
                  paddingAngle={2}
                >
                  {pieData.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v: number) => formatMinutes(v)}
                  contentStyle={{ fontSize: "12px", borderRadius: "8px" }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex-1 grid grid-cols-2 gap-1.5 text-xs w-full">
            {pieData.map((p, i) => (
              <div key={p.name} className="flex items-center gap-1.5">
                <span
                  className="size-2.5 rounded-sm"
                  style={{ background: PIE_COLORS[i % PIE_COLORS.length] }}
                />
                <span className="truncate">{p.name}</span>
                <span className="text-muted-foreground ml-auto tabular-nums">
                  {Math.round((p.value / usage.screen_time_minutes) * 100)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      </Card>

      {/* Weekly graph */}
      <Card className="p-4">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-semibold">Weekly screen time</h2>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <TrendingDown className="size-3.5" />
            {balancePct}% vs weekly avg
          </div>
        </div>
        <div className="h-44">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weeklyData} margin={{ top: 5, right: 5, bottom: 0, left: -25 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis dataKey="day" tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
              <YAxis tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
              <Tooltip
                formatter={(v: number) => formatMinutes(v)}
                contentStyle={{ fontSize: "12px", borderRadius: "8px" }}
                cursor={{ fill: "var(--muted)" }}
              />
              <Bar dataKey="minutes" fill="var(--primary)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <p className="text-xs text-muted-foreground text-center pt-2">
        Data source: Android <code className="bg-muted px-1 py-0.5 rounded">UsageStatsManager</code> · Synced hourly while app is open.
      </p>
    </div>
  );
}
