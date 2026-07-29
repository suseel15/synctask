package com.synctask.usage;

import android.Manifest;
import android.app.AppOpsManager;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.drawable.Drawable;
import android.os.Process;
import android.provider.Settings;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONException;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;

/**
 * SyncTask native Android UsageStats plugin (Kotlin-equivalent Java implementation
 * — Capacitor plugin scaffolding is the same in Kotlin; this file is shipped as
 * Java for broader tooling support and can be auto-converted to .kt with
 * Android Studio's "Convert Java File to Kotlin File" action).
 *
 * Responsibilities:
 *   1. Check / request PACKAGE_USAGE_STATS (special app-op permission).
 *   2. Aggregate daily usage via UsageStatsManager.queryUsageStats(INTERVAL_DAILY).
 *   3. Compute unlock count, screen-on duration, and per-app launch counts
 *      via UsageStatsManager.queryEvents() (SYSTEM_UI events).
 *   4. Resolve packageName → human app name via PackageManager.getApplicationLabel().
 *   5. Return a single JSObject payload to the Capacitor JS bridge.
 *
 * Permission is NEVER granted automatically from a dialog — Android requires
 * the user to manually toggle "Usage access" in system Settings. The
 * requestPermission() method launches the user there and our app re-checks
 * on resume.
 */
@CapacitorPlugin(name = "UsageStats")
public class UsageStatsPlugin extends Plugin {

    private static final SimpleDateFormat ISO_FORMAT =
        new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US);
    private static final SimpleDateFormat DATE_FORMAT =
        new SimpleDateFormat("yyyy-MM-dd", Locale.US);

    static {
        ISO_FORMAT.setTimeZone(TimeZone.getTimeZone("UTC"));
        DATE_FORMAT.setTimeZone(TimeZone.getDefault());
    }

    // --- Permission ----------------------------------------------------------

    @PluginMethod
    public void checkPermission(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", hasUsageStatsPermission());
        call.resolve(ret);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        // Launch system Usage Access settings screen — user must toggle manually.
        Intent intent = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception e) {
            JSObject ret = new JSObject();
            ret.put("opened", false);
            ret.put("error", e.getMessage());
            call.resolve(ret);
        }
    }

    private boolean hasUsageStatsPermission() {
        AppOpsManager appOps = (AppOpsManager) getContext()
            .getSystemService(Context.APP_OPS_SERVICE);
        int mode = appOps.checkOpNoThrow(
            AppOpsManager.OPSTR_GET_USAGE_STATS,
            Process.myUid(),
            getContext().getPackageName()
        );
        return mode == AppOpsManager.MODE_ALLOWED;
    }

    // --- Daily usage ---------------------------------------------------------

    @PluginMethod
    public void getDailyUsage(PluginCall call) {
        if (!hasUsageStatsPermission()) {
            call.reject("PACKAGE_USAGE_STATS not granted");
            return;
        }
        String dateArg = call.getString("date");
        if (dateArg == null) dateArg = DATE_FORMAT.format(new Date());

        try {
            JSObject result = buildDailyUsage(dateArg);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Failed to read usage stats: " + e.getMessage());
        }
    }

    @PluginMethod
    public void getWeeklyUsage(PluginCall call) {
        if (!hasUsageStatsPermission()) {
            call.reject("PACKAGE_USAGE_STATS not granted");
            return;
        }
        String startDate = call.getString("startDate");
        String endDate = call.getString("endDate");
        if (startDate == null || endDate == null) {
            call.reject("startDate and endDate required");
            return;
        }
        try {
            JSArray days = new JSArray();
            Calendar cal = Calendar.getInstance();
            SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
            Date start = sdf.parse(startDate);
            Date end = sdf.parse(endDate);
            cal.setTime(start);
            while (!cal.getTime().after(end)) {
                String dayStr = sdf.format(cal.getTime());
                days.put(buildDailyUsage(dayStr));
                cal.add(Calendar.DAY_OF_MONTH, 1);
            }
            JSObject result = new JSObject();
            result.put("startDate", startDate);
            result.put("endDate", endDate);
            result.put("days", days);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Failed to read weekly stats: " + e.getMessage());
        }
    }

    // --- Core aggregation ----------------------------------------------------

    private JSObject buildDailyUsage(String dateStr) throws Exception {
        SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        Date date = sdf.parse(dateStr);

        Calendar startCal = Calendar.getInstance();
        startCal.setTime(date);
        startCal.set(Calendar.HOUR_OF_DAY, 0);
        startCal.set(Calendar.MINUTE, 0);
        startCal.set(Calendar.SECOND, 0);
        startCal.set(Calendar.MILLISECOND, 0);

        Calendar endCal = (Calendar) startCal.clone();
        endCal.add(Calendar.DAY_OF_MONTH, 1);
        if (endCal.getTime().after(new Date())) {
            endCal.setTime(new Date()); // don't query the future
        }

        long startTime = startCal.getTimeInMillis();
        long endTime = endCal.getTimeInMillis();

        UsageStatsManager usm = (UsageStatsManager) getContext()
            .getSystemService(Context.USAGE_STATS_SERVICE);

        // Per-package foreground time
        Map<String, Long> fgMillisByPkg = new HashMap<>();
        Map<String, Long> lastUsedByPkg = new HashMap<>();
        @SuppressWarnings("unchecked")
        List<android.app.usage.UsageStats> stats = usm.queryUsageStats(
            UsageStatsManager.INTERVAL_DAILY, startTime, endTime
        );
        if (stats != null) {
            for (android.app.usage.UsageStats s : stats) {
                String pkg = s.getPackageName();
                long total = s.getTotalTimeInForeground();
                // Multiple intervals can be returned; sum to be safe.
                fgMillisByPkg.merge(pkg, total, Long::sum);
                long last = s.getLastTimeUsed();
                if (last > lastUsedByPkg.getOrDefault(pkg, 0L)) {
                    lastUsedByPkg.put(pkg, last);
                }
            }
        }

        // Fine-grained events for unlocks + launches + screen-on
        UsageEvents events = usm.queryEvents(startTime, endTime);
        int unlockCount = 0;
        long screenOnMillis = 0L;
        Map<String, Integer> launchCountByPkg = new HashMap<>();
        long lastScreenInteractive = 0L;

        if (events != null) {
            UsageEvents.Event ev = new UsageEvents.Event();
            while (events.hasNextEvent()) {
                events.getNextEvent(ev);
                int type = ev.getEventType();
                String pkg = ev.getPackageName();
                long ts = ev.getTimeStamp();
                switch (type) {
                    case UsageEvents.Event.ACTIVITY_RESUMED:
                        launchCountByPkg.merge(pkg, 1, Integer::sum);
                        break;
                    case UsageEvents.Event.SCREEN_INTERACTIVE:
                        lastScreenInteractive = ts;
                        break;
                    case UsageEvents.Event.SCREEN_NON_INTERACTIVE:
                        if (lastScreenInteractive > 0) {
                            screenOnMillis += (ts - lastScreenInteractive);
                            lastScreenInteractive = 0;
                        }
                        break;
                    case UsageEvents.Event.KEYGUARD_HIDDEN:
                        // approximate unlock event
                        unlockCount++;
                        break;
                }
            }
            // Close dangling screen-on
            if (lastScreenInteractive > 0) {
                screenOnMillis += (System.currentTimeMillis() - lastScreenInteractive);
            }
        }

        long totalScreenMillis = 0L;
        PackageManager pm = getContext().getPackageManager();
        JSArray apps = new JSArray();
        for (Map.Entry<String, Long> e : fgMillisByPkg.entrySet()) {
            String pkg = e.getKey();
            long fgMillis = e.getValue();
            if (fgMillis <= 0) continue;
            totalScreenMillis += fgMillis;
            String appName = pkg;
            try {
                ApplicationInfo info = pm.getApplicationInfo(pkg, 0);
                CharSequence label = pm.getApplicationLabel(info);
                if (label != null) appName = label.toString();
            } catch (PackageManager.NameNotFoundException ignored) { }

            JSObject app = new JSObject();
            app.put("appName", appName);
            app.put("packageId", pkg);
            app.put("timeUsedMinutes", fgMillis / 60000.0);
            app.put("launchCount", launchCountByPkg.getOrDefault(pkg, 0));
            Long last = lastUsedByPkg.get(pkg);
            app.put("lastOpenedAt", last == null ? null : ISO_FORMAT.format(new Date(last)));
            apps.put(app);
        }

        JSObject result = new JSObject();
        result.put("date", dateStr);
        result.put("totalScreenTimeMinutes", totalScreenMillis / 60000.0);
        result.put("unlockCount", unlockCount);
        result.put("screenOnMinutes", screenOnMillis / 60000.0);
        result.put("apps", apps);
        return result;
    }
}
