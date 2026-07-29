import type { NextConfig } from "next";

// ── Build target switch (web vs mobile) ──
// `output: "standalone"` → server build for Vercel / Node hosting (includes
//   API routes like /api/ai, /api/tasks/[id]/attribution).
// `output: "export"`     → static HTML/JS/CSS bundle for the Capacitor
//   Android WebView. API routes are NOT emitted in this mode — the client
//   must fetch them from a separately-deployed Next.js instance via
//   NEXT_PUBLIC_API_BASE_URL.
//
// Set BUILD_TARGET=mobile when building for the APK, leave unset for web.
const isMobile = process.env.BUILD_TARGET === "mobile";

const nextConfig: NextConfig = {
  output: isMobile ? "export" : "standalone",
  // Static export requires a fixed trailing-slash config so the WebView's
  // file:// loader can resolve every route to a directory index.html.
  trailingSlash: isMobile,
  // Images can't be optimized at runtime in a static export — emit raw URLs.
  images: isMobile ? { unoptimized: true } : undefined,
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  // Hide the Next.js dev overlay (circular "N" launcher + build-error pill)
  // — these position themselves at the bottom-left of the viewport and overlap
  // the first item of our mobile bottom nav, making the nav look broken during
  // development. They never appear in production builds anyway.
  devIndicators: false,
};

export default nextConfig;
