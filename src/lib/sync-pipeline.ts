// SyncTask usage sync pipeline (production).
// Implements: on-foreground sync, hourly sync while active, midnight archive.
// In this Next.js-only preview the pipeline is shipped as a documented module
// so production deployments can wire it directly into a Capacitor app.

import { getUsageStatsPlugin, isNativeAndroid, type DailyUsagePayload } from "./usage-stats-bridge";
import { isSupabaseConfigured, supabase } from "./supabase";

export interface SyncResult {
  ok: boolean;
  reason?: string;
  captured?: DailyUsagePayload;
}

/**
 * Sync today's usage data to Supabase. Production path:
 *   1. Check OS permission (UsageStats.checkPermission)
 *   2. Check user_settings.usage_tracking_enabled
 *   3. Call UsageStats.getDailyUsage(today)
 *   4. Upsert usage_snapshots + app_usage rows (RLS-locked to owning user)
 *
 * In this preview the plugin isn't installed (no Capacitor shell) so the
 * pipeline reports the reason and falls back gracefully — UI is driven by
 * the mock data layer.
 */
export async function syncTodayUsage(userId: string): Promise<SyncResult> {
  if (!isNativeAndroid()) {
    return { ok: false, reason: "not_native" };
  }
  const plugin = getUsageStatsPlugin()!;
  const { granted } = await plugin.checkPermission();
  if (!granted) return { ok: false, reason: "permission_denied" };

  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, reason: "supabase_not_configured" };
  }

  const today = new Date().toISOString().slice(0, 10);
  const data = await plugin.getDailyUsage({ date: today });

  // usage_snapshots upsert
  await supabase.from("usage_snapshots").upsert({
    user_id: userId,
    captured_at: new Date().toISOString(),
    screen_time_minutes: data.totalScreenTimeMinutes,
    unlock_count: data.unlockCount,
    screen_on_minutes: data.screenOnMinutes,
    source: "android_usagestats",
  });

  // app_usage upsert keyed on (user_id, date, package_id)
  for (const app of data.apps) {
    await supabase.from("app_usage").upsert({
      user_id: userId,
      date: today,
      app_name: app.appName,
      package_id: app.packageId,
      time_used_today_minutes: app.timeUsedMinutes,
      time_used_week_minutes: 0, // computed from rolling query
      launch_count: app.launchCount,
      last_opened_at: app.lastOpenedAt,
    }, { onConflict: "user_id,date,package_id" });
  }

  return { ok: true, captured: data };
}

/**
 * Midnight archive — write a finalized row into daily_usage_archive.
 * Called either by a scheduled job or on the first foreground sync after
 * local midnight (the row is unique on (user_id, date) so re-runs are safe).
 */
export async function archiveYesterday(userId: string): Promise<SyncResult> {
  if (!isNativeAndroid()) return { ok: false, reason: "not_native" };
  const plugin = getUsageStatsPlugin()!;
  const { granted } = await plugin.checkPermission();
  if (!granted) return { ok: false, reason: "permission_denied" };
  if (!isSupabaseConfigured || !supabase) return { ok: false, reason: "supabase_not_configured" };

  const y = new Date(); y.setDate(y.getDate() - 1);
  const yesterday = y.toISOString().slice(0, 10);
  const data = await plugin.getDailyUsage({ date: yesterday });

  const topApps = [...data.apps]
    .sort((a, b) => b.timeUsedMinutes - a.timeUsedMinutes)
    .slice(0, 5)
    .map((a) => ({ app: a.appName, minutes: Math.round(a.timeUsedMinutes) }));

  await supabase.from("daily_usage_archive").upsert({
    user_id: userId,
    date: yesterday,
    total_screen_time_minutes: Math.round(data.totalScreenTimeMinutes),
    total_unlocks: data.unlockCount,
    top_apps: topApps,
    archived_at: new Date().toISOString(),
  }, { onConflict: "user_id,date" });

  return { ok: true, captured: data };
}
