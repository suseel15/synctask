package com.synctask.usage

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.os.Process
import android.provider.Settings
import com.getcapacitor.*
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.*

/**
 * SyncTask Kotlin UsageStats plugin (preferred over the Java sibling file —
 * pick whichever matches your team's language preference and delete the other).
 *
 * API surface (mirrors the TS interface in src/lib/usage-stats-bridge.ts):
 *   checkPermission()           → { granted: Boolean }
 *   requestPermission()         → { opened: Boolean }   // launches system Settings
 *   getDailyUsage({ date })     → DailyUsagePayload
 *   getWeeklyUsage({ start,end }) → WeeklyUsagePayload
 */
@CapacitorPlugin(name = "UsageStats")
class UsageStatsPlugin : Plugin() {

    private val isoFmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).apply {
        timeZone = TimeZone.getTimeZone("UTC")
    }
    private val dateFmt = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply {
        timeZone = TimeZone.getDefault()
    }

    @PluginMethod
    fun checkPermission(call: PluginCall) {
        val ret = JSObject()
        ret.put("granted", hasUsageStatsPermission())
        call.resolve(ret)
    }

    @PluginMethod
    fun requestPermission(call: PluginCall) {
        val intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        return try {
            context.startActivity(intent)
            val ret = JSObject()
            ret.put("opened", true)
            call.resolve(ret)
        } catch (e: Exception) {
            val ret = JSObject()
            ret.put("opened", false)
            ret.put("error", e.message)
            call.resolve(ret)
        }
    }

    @PluginMethod
    fun getDailyUsage(call: PluginCall) {
        if (!hasUsageStatsPermission()) {
            call.reject("PACKAGE_USAGE_STATS not granted"); return
        }
        val date = call.getString("date") ?: dateFmt.format(Date())
        try { call.resolve(buildDailyUsage(date)) }
        catch (e: Exception) { call.reject("Failed: ${e.message}") }
    }

    @PluginMethod
    fun getWeeklyUsage(call: PluginCall) {
        if (!hasUsageStatsPermission()) {
            call.reject("PACKAGE_USAGE_STATS not granted"); return
        }
        val start = call.getString("startDate")
        val end   = call.getString("endDate")
        if (start == null || end == null) { call.reject("startDate/endDate required"); return }
        try {
            val days = JSONArray()
            val cal = Calendar.getInstance().apply { time = dateFmt.parse(start) }
            val endDate = dateFmt.parse(end)
            while (!cal.time.after(endDate)) {
                days.put(buildDailyUsage(dateFmt.format(cal.time)))
                cal.add(Calendar.DAY_OF_MONTH, 1)
            }
            val ret = JSObject()
            ret.put("startDate", start); ret.put("endDate", end); ret.put("days", days)
            call.resolve(ret)
        } catch (e: Exception) { call.reject("Failed: ${e.message}") }
    }

    private fun hasUsageStatsPermission(): Boolean {
        val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        val mode = appOps.checkOpNoThrow(
            AppOpsManager.OPSTR_GET_USAGE_STATS,
            Process.myUid(),
            context.packageName
        )
        return mode == AppOpsManager.MODE_ALLOWED
    }

    private fun buildDailyUsage(dateStr: String): JSObject {
        val date = dateFmt.parse(dateStr)!!
        val cal = Calendar.getInstance().apply {
            time = date
            set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
        }
        val startMs = cal.timeInMillis
        cal.add(Calendar.DAY_OF_MONTH, 1)
        var endMs = cal.timeInMillis
        if (endMs > System.currentTimeMillis()) endMs = System.currentTimeMillis()

        val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
        val pm = context.packageManager

        // 1) Foreground time per package (daily interval)
        val fgMsByPkg = HashMap<String, Long>()
        val lastByPkg = HashMap<String, Long>()
        usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, startMs, endMs)?.forEach { s ->
            fgMsByPkg.merge(s.packageName, s.totalTimeInForeground) { a, b -> a + b }
            val l = s.lastTimeUsed
            if (l > lastByPkg.getOrDefault(s.packageName, 0L)) lastByPkg[s.packageName] = l
        }

        // 2) Events for unlocks, launches, screen-on
        var unlocks = 0
        var screenOnMs = 0L
        val launchesByPkg = HashMap<String, Int>()
        var lastScreenInteractive = 0L

        val events = usm.queryEvents(startMs, endMs)
        val ev = UsageEvents.Event()
        while (events.hasNextEvent) {
            events.getNextEvent(ev)
            when (ev.eventType) {
                UsageEvents.Event.ACTIVITY_RESUMED ->
                    launchesByPkg.merge(ev.packageName, 1) { a, b -> a + b }
                UsageEvents.Event.SCREEN_INTERACTIVE ->
                    lastScreenInteractive = ev.timeStamp
                UsageEvents.Event.SCREEN_NON_INTERACTIVE -> {
                    if (lastScreenInteractive > 0) {
                        screenOnMs += (ev.timeStamp - lastScreenInteractive)
                        lastScreenInteractive = 0
                    }
                }
                UsageEvents.Event.KEYGUARD_HIDDEN -> unlocks++
            }
        }
        if (lastScreenInteractive > 0) screenOnMs += (System.currentTimeMillis() - lastScreenInteractive)

        var totalScreenMs = 0L
        val apps = JSONArray()
        for ((pkg, fgMs) in fgMsByPkg) {
            if (fgMs <= 0) continue
            totalScreenMs += fgMs
            val appName = try {
                val info: ApplicationInfo = pm.getApplicationInfo(pkg, 0)
                pm.getApplicationLabel(info).toString()
            } catch (_: PackageManager.NameNotFoundException) { pkg }

            val app = JSObject()
            app.put("appName", appName)
            app.put("packageId", pkg)
            app.put("timeUsedMinutes", fgMs / 60000.0)
            app.put("launchCount", launchesByPkg.getOrDefault(pkg, 0))
            val last = lastByPkg[pkg]
            app.put("lastOpenedAt", last?.let { isoFmt.format(Date(it)) })
            apps.put(app)
        }

        val ret = JSObject()
        ret.put("date", dateStr)
        ret.put("totalScreenTimeMinutes", totalScreenMs / 60000.0)
        ret.put("unlockCount", unlocks)
        ret.put("screenOnMinutes", screenOnMs / 60000.0)
        ret.put("apps", apps)
        return ret
    }
}
