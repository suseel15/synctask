import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/synctask/theme-provider";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "SyncTask — Real-time collaborative task management",
  description:
    "SyncTask pairs real-time team collaboration with consent-gated Android usage insights. Duo & Team modes, AI productivity analysis, Focus Mode.",
  keywords: ["SyncTask", "task management", "team productivity", "digital wellbeing", "real-time collaboration"],
  authors: [{ name: "SyncTask" }],
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "SyncTask", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#10B981",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
        // Browser extensions (password managers, autofill, grammar checkers)
        // commonly stamp interactive elements with non-deterministic attrs
        // like `fdprocessedid`, `data-lp-treat`, etc. AFTER server render
        // but BEFORE React hydrates. This shows up in the hydration diff
        // as attribute-only mismatches on buttons. `suppressHydrationWarning`
        // on <body> tells React to skip the strict text-content check for
        // the entire subtree — recommended by the React docs for exactly
        // this case. Real content mismatches (the actual hydration error
        // class) are still caught and fixed separately by deferring
        // time-sensitive computations to post-hydrate (see useHydrated).
        suppressHydrationWarning
      >
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          {children}
          <Toaster />
          <Sonner />
        </ThemeProvider>
      </body>
    </html>
  );
}
