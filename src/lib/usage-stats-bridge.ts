// Capacitor UsageStats plugin bridge (production).
//
// The real plugin lives in android/app/src/main/java/com/synctask/usage/UsageStatsPlugin.kt
// and is registered via Capacitor. In this Next.js-only preview (no native
// shell) the bridge gracefully falls back to mock data so the UI is fully
// exercisable. The same JS calls work unchanged when the app is wrapped in
// the Capacitor Android shell.

export interface DailyUsagePayload {
  date: string; // YYYY-MM-DD
  totalScreenTimeMinutes: number;
  unlockCount: number;
  screenOnMinutes: number;
  apps: {
    appName: string;
    packageId: string;
    timeUsedMinutes: number;
    launchCount: number;
    lastOpenedAt: string;
  }[];
}

export interface WeeklyUsagePayload {
  startDate: string;
  endDate: string;
  days: DailyUsagePayload[];
}

export interface UsageStatsPlugin {
  checkPermission(): Promise<{ granted: boolean }>;
  requestPermission(): Promise<{ opened: boolean }>;
  getDailyUsage(opts: { date: string }): Promise<DailyUsagePayload>;
  getWeeklyUsage(opts: { startDate: string; endDate: string }): Promise<WeeklyUsagePayload>;
}

declare global {
  interface Window {
    Capacitor?: {
      Plugins?: {
        UsageStats?: UsageStatsPlugin;
      };
    };
  }
}

export function getUsageStatsPlugin(): UsageStatsPlugin | null {
  if (typeof window === "undefined") return null;
  return window.Capacitor?.Plugins?.UsageStats ?? null;
}

export function isNativeAndroid(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(window.Capacitor?.Plugins?.UsageStats);
}
