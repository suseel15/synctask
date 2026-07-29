import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.synctask",
  appName: "SyncTask",
  webDir: "out", // Next.js static export output (`next build && next export`)
  bundledWebRuntime: false,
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
    // For local dev against the Vercel preview:
    // url: "https://synctask.vercel.app",
    // cleartext: false,
    androidScheme: "https",
  },
};

export default config;
