import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.synctask",
  appName: "SyncTask",
  webDir: "out", // Next.js static export output (`BUILD_TARGET=mobile next build`)
  // NOTE: `bundledWebRuntime` was removed in Capacitor 6+ — do not re-add.
  android: {
    allowMixedContent: false,
    backgroundColor: "#0d1f1a",
  },
  plugins: {
    UsageStats: {
      // No options — plugin reads from UsageStatsManager at runtime.
    },
    PushNotifications: {
      presentationOptions: ["badge", "sound", "alert"],
    },
    LocalNotifications: {
      smallIcon: "ic_stat_synctask",
      iconColor: "#10B981",
      sound: "beep.wav",
    },
  },
  server: {
    // ── Deployment mode switch ──
    // Two ways to ship the Next.js app inside the Android WebView:
    //
    // (A) BUNDLED (default — what `webDir: "out"` above implies):
    //     Run `BUILD_TARGET=mobile next build` to produce a static export in
    //     `out/`, then `npx cap sync android` copies it into the APK. The
    //     app works offline, but API routes (/api/ai, /api/tasks/[id]/attribution)
    //     are NOT available because static export can't bundle server code.
    //     You must deploy the Next.js app separately (Vercel) and point
    //     NEXT_PUBLIC_API_BASE_URL at that deployment so the client fetches
    //     from there.
    //
    // (B) REMOTE (uncomment `url` below): the WebView loads a deployed
    //     Next.js app directly. The APK is a thin shell — no static export
    //     needed, API routes work because they're served by the deployment.
    //     Simpler, but requires internet and a live deployment.
    //
    // url: "https://synctask.vercel.app",
    // cleartext: false,
    androidScheme: "https",
  },
};

export default config;
