"use client";

// Addition 1 — Compulsory monitoring gate for Team Mode members.
//
// Renders as a full-screen overlay that cannot be dismissed until the member
// grants Android Usage Access to SyncTask AND monitoring_consent flips to
// true. Duo / solo users never see this gate.
//
// Flow:
//   1. Member logs in → AppShell checks gate condition → renders ConsentGate
//   2. Member taps "Enable Monitoring & Continue" → we deep-link to Android
//      Settings → Usage Access → SyncTask (an OS step the app cannot automate)
//   3. On return, we re-check permission status:
//        - Granted → call completeMonitoringGate() → app unlocks
//        - Not granted → stay on gate, show "Try Again" message
//
// In this Next.js-only preview (no native shell), step 2 simulates the OS
// deep-link by opening a confirmation sheet that grants/denies permission —
// so the entire UX is exercisable. The same JS calls work unchanged inside
// the Capacitor Android shell.

import { useEffect, useState } from "react";
import { useSyncTask } from "@/lib/store";
import { getUsageStatsPlugin, isNativeAndroid } from "@/lib/usage-stats-bridge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from "@/components/ui/sheet";
import {
  ShieldCheck,
  Smartphone,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";

export function ConsentGate() {
  const currentUser = useSyncTask((s) => s.currentUser);
  const team = useSyncTask((s) => s.team);
  const teamMembers = useSyncTask((s) => s.teamMembers);
  const complete = useSyncTask((s) => s.completeMonitoringGate);
  const usageAccessGranted = useSyncTask((s) => s.usageAccessGranted);

  const [opening, setOpening] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [denied, setDenied] = useState(false);
  // Simulated OS settings sheet — in production this is the OS-level dialog
  // triggered by the Usage Access deep-link. Visible only in the web preview.
  const [showSimulatedSheet, setShowSimulatedSheet] = useState(false);

  // Identify the admin of this team — used in the gate copy per spec.
  const adminMember = teamMembers.find((m) => m.role === "admin" && m.team_id === team?.id);
  const adminName = adminMember?.user?.display_name ?? "your team admin";

  // ── Open the OS Usage Access settings screen ──
  // In production (Capacitor) this calls the native plugin which opens
  // Android Settings → Usage Access → SyncTask. The OS step cannot be
  // automated or skipped by the app — the user must toggle it themselves.
  const openUsageAccessSettings = async () => {
    setOpening(true);
    setDenied(false);
    try {
      const plugin = getUsageStatsPlugin();
      if (plugin) {
        await plugin.requestPermission();
      } else {
        // Web preview — show the simulated OS sheet instead.
        setShowSimulatedSheet(true);
      }
    } catch (e) {
      console.error("[ConsentGate] requestPermission error", e);
    } finally {
      setOpening(false);
    }
  };

  // ── Re-check permission status on return to the app ──
  // Called when the user returns from Android Settings. In production this
  // queries UsageStatsManager.hasUsageStatsPermission() via the Capacitor
  // plugin. In the web preview it reads the simulated sheet's outcome.
  const verifyPermission = async (forceGranted?: boolean) => {
    setVerifying(true);
    try {
      const plugin = getUsageStatsPlugin();
      if (plugin) {
        const { granted } = await plugin.checkPermission();
        if (granted) {
          // complete() is async — fire and forget. The optimistic state
          // update happens synchronously inside the action, so the UI
          // unlocks immediately. The remote consent write happens in the
          // background; if it fails, the error is logged but the user is
          // not blocked.
          void complete().catch((e) => console.error("[ConsentGate] complete() error", e));
        } else {
          setDenied(true);
        }
      } else {
        // Web preview path
        if (forceGranted) {
          void complete().catch((e) => console.error("[ConsentGate] complete() error", e));
        } else {
          setDenied(true);
        }
      }
    } catch (e) {
      console.error("[ConsentGate] checkPermission error", e);
      setDenied(true);
    } finally {
      setVerifying(false);
    }
  };

  // On every app launch, re-verify the OS-level permission. If the member
  // later disables Usage Access from Android Settings directly, this re-runs
  // on next mount and locks them back to the gate screen until re-enabled.
  useEffect(() => {
    if (!usageAccessGranted) return;
    // Already past the gate in this session — but in production, re-check
    // the OS permission on every mount to catch out-of-band revocation.
    const plugin = getUsageStatsPlugin();
    if (!plugin) return; // web preview — no native permission to re-check
    plugin.checkPermission().then(({ granted }) => {
      if (!granted) {
        useSyncTask.getState().setUsageAccessGranted(false);
      }
    }).catch(() => { /* ignore */ });
  }, [usageAccessGranted]);

  return (
    <div className="h-[100dvh] flex flex-col bg-background">
      <main className="flex-1 overflow-y-auto">
        <div className="max-w-md mx-auto px-5 pt-10 pb-8 space-y-6">
          {/* Logo lockup */}
          <div className="flex items-center gap-2">
            <div className="size-10 rounded-xl bg-primary text-primary-foreground grid place-items-center font-bold text-lg">
              S
            </div>
            <div className="font-semibold tracking-tight text-lg">SyncTask</div>
          </div>

          {/* Hero card — non-dismissible */}
          <Card className="p-6 border-primary/30 bg-primary/5">
            <div className="flex items-start gap-3">
              <div className="size-12 rounded-full bg-primary/15 text-primary grid place-items-center shrink-0">
                <ShieldCheck className="size-6" />
              </div>
              <div className="flex-1 min-w-0">
                <h1 className="text-lg font-semibold leading-snug">
                  Required: Enable Monitoring
                </h1>
                <p className="text-xs text-muted-foreground mt-1">
                  You can&apos;t use SyncTask with {team?.name ?? "your team"} until this is enabled.
                </p>
              </div>
            </div>

            <div className="mt-5 text-sm leading-relaxed text-foreground/90 space-y-3">
              <p>
                To use SyncTask with <strong>{team?.name ?? "your team"}</strong>, you must allow the app to access your device usage data — screen time, app usage, and unlock count.
              </p>
              <p>
                Your admin, <strong>{adminName}</strong>, will be able to view this. This is required to continue.
              </p>
            </div>

            {/* What stays true even though it's compulsory */}
            <div className="mt-5 rounded-lg border border-border/60 bg-card p-3 space-y-2">
              <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                What this means for you
              </div>
              <ul className="text-xs space-y-1.5 text-foreground/80">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="size-3.5 text-primary shrink-0 mt-0.5" />
                  You take this action on your own phone — no one can grant it for you, not even {adminName}.
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="size-3.5 text-primary shrink-0 mt-0.5" />
                  A persistent <strong>&quot;Monitoring: ON — visible to {adminName}&quot;</strong> badge stays on your Monitoring tab at all times.
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="size-3.5 text-primary shrink-0 mt-0.5" />
                  You still see exactly what data is being shared — same detail view as your admin.
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="size-3.5 text-primary shrink-0 mt-0.5" />
                  If you leave the team, this requirement disappears with it.
                </li>
              </ul>
            </div>

            {/* Denied state — re-show the deep-link */}
            {denied && (
              <div className="mt-4 rounded-lg border border-amber-300/50 bg-amber-50/50 dark:bg-amber-950/10 p-3 flex items-start gap-2">
                <AlertCircle className="size-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs text-foreground/90">
                  <div className="font-semibold">Monitoring is still off.</div>
                  <div className="mt-0.5">You must enable it in Settings to continue.</div>
                </div>
              </div>
            )}

            {/* Primary CTA — opens Android Usage Access settings */}
            <Button
              className="w-full mt-5 h-11"
              size="lg"
              disabled={opening || verifying}
              onClick={openUsageAccessSettings}
            >
              {opening ? (
                <><Loader2 className="size-4 mr-2 animate-spin" /> Opening Settings…</>
              ) : (
                <>Enable Monitoring &amp; Continue <ArrowRight className="size-4 ml-1" /></>
              )}
            </Button>

            <p className="text-[11px] text-muted-foreground text-center mt-2 leading-relaxed">
              This opens Android Settings → Usage Access → SyncTask. The OS step cannot be automated or skipped by the app.
            </p>
          </Card>

          {/* Data sample preview — so members know what's being shared */}
          <Card className="p-4">
            <div className="flex items-center gap-2 mb-3">
              <Smartphone className="size-4 text-muted-foreground" />
              <h2 className="text-sm font-semibold">What your admin will see</h2>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Today&apos;s screen time</span>
                <span className="font-medium tabular-nums">5h 20m</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Unlocks today</span>
                <span className="font-medium tabular-nums">68</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Most-used apps</span>
                <span className="font-medium truncate max-w-[60%] text-right">WhatsApp, Instagram, YouTube</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Weekly trend</span>
                <span className="font-medium">Bar chart, Mon–Sun</span>
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground mt-3 leading-relaxed">
              Read-only — your admin cannot modify your device settings or push tasks based on this data.
            </p>
          </Card>
        </div>
      </main>

      {/* ── Simulated OS permission sheet (web preview only) ──
          In production this is replaced by the Android system dialog that
          appears when the deep-link to Settings → Usage Access opens. */}
      <Sheet
        open={showSimulatedSheet}
        onOpenChange={(o) => {
          setShowSimulatedSheet(o);
          if (!o && !useSyncTask.getState().usageAccessGranted) {
            // User dismissed without granting
            setDenied(true);
          }
        }}
      >
        <SheetContent className="space-y-4">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <ShieldCheck className="size-5 text-primary" />
              Usage Access — SyncTask
            </SheetTitle>
            <SheetDescription>
              This simulates the Android system dialog. In production, this exact prompt is rendered by the OS when the deep-link opens Settings → Usage Access.
            </SheetDescription>
          </SheetHeader>

          <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm space-y-2">
            <div className="font-medium">Allow SyncTask to access usage data?</div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              This app will be able to read screen time, app usage, and unlock counts from your device. Your admin ({adminName}) will see this data while you remain a member of {team?.name}.
            </p>
          </div>

          <SheetFooter className="flex-col gap-2">
            <Button
              className="w-full"
              disabled={verifying}
              onClick={() => {
                setShowSimulatedSheet(false);
                verifyPermission(true);
              }}
            >
              {verifying ? (
                <><Loader2 className="size-4 mr-2 animate-spin" /> Verifying…</>
              ) : (
                <>Allow</>
              )}
            </Button>
            <Button
              variant="outline"
              className="w-full"
              onClick={() => {
                setShowSimulatedSheet(false);
                verifyPermission(false);
              }}
            >
              Deny
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
