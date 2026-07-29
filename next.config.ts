import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  /* config options here */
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
