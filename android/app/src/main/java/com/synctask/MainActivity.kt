// MainActivity.kt — Capacitor entry activity that registers the UsageStats plugin.
// Path: android/app/src/main/java/com/synctask/MainActivity.kt

package com.synctask

import android.os.Bundle
import com.getcapacitor.BridgeActivity
import com.synctask.usage.UsageStatsPlugin

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        // Register the native plugin BEFORE super.onCreate initializes the bridge.
        registerPlugin(UsageStatsPlugin::class.java)
        super.onCreate(savedInstanceState)
    }
}
