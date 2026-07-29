"use client";

// ============================================================================
// AuthScreen — Live-mode sign-in / sign-up gate
// ============================================================================
// Mounts when liveMode && authRequired && authReady. Replaces the entire app
// until the user signs in (or signs up). In DEMO MODE this never renders.
//
// Uses supabase.auth directly (via lib/api.ts) — no Supabase UI library
// dependency, no extra bundle weight.
// ============================================================================

import { useState } from "react";
import { useSyncTask } from "@/lib/store";
import * as api from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Loader2, AlertCircle, Sparkles } from "lucide-react";

export function AuthScreen() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      if (mode === "signin") {
        const res = await api.signInWithEmail(email, password);
        // Demo-mode shape: { error: "Supabase not configured — running in demo mode" }
        // Live-mode shape: { error: AuthError | null, data: ... }
        if (typeof res.error === "string") {
          setError(res.error);
          setSubmitting(false);
          return;
        }
        if (res.error) {
          setError((res.error as any).message ?? "Sign in failed");
          setSubmitting(false);
          return;
        }
        // onAuthStateChange listener in useBootstrapSession will hydrate
      } else {
        if (displayName.trim().length < 2) {
          setError("Please enter your name (at least 2 characters)");
          setSubmitting(false);
          return;
        }
        if (password.length < 6) {
          setError("Password must be at least 6 characters");
          setSubmitting(false);
          return;
        }
        const res = await api.signUpWithEmail(email, password, displayName.trim());
        if (typeof res.error === "string") {
          setError(res.error);
          setSubmitting(false);
          return;
        }
        if (res.error) {
          setError((res.error as any).message ?? "Sign up failed");
          setSubmitting(false);
          return;
        }
        // Live-mode shape: { data: { user, session } }
        const data = (res as any).data;
        if (!data?.session) {
          setError("Check your email for a confirmation link, then sign in.");
          setMode("signin");
          setSubmitting(false);
          return;
        }
      }
    } catch (e: any) {
      setError(e?.message ?? "Network error");
      setSubmitting(false);
    }
  };

  return (
    <div className="h-[100dvh] flex flex-col bg-background">
      <main className="flex-1 overflow-y-auto">
        <div className="max-w-md mx-auto px-5 pt-12 pb-8 space-y-6">
          {/* Logo lockup */}
          <div className="flex items-center gap-2">
            <div className="size-10 rounded-xl bg-primary text-primary-foreground grid place-items-center font-bold text-lg">
              S
            </div>
            <div className="font-semibold tracking-tight text-lg">SyncTask</div>
          </div>

          {/* Hero */}
          <div className="space-y-2">
            <h1 className="text-2xl font-bold tracking-tight">
              {mode === "signin" ? "Welcome back" : "Create your account"}
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {mode === "signin"
                ? "Sign in to continue to your tasks, team, and monitoring dashboard."
                : "Sign up to create or join a SyncTask team. You can switch to demo mode anytime by clearing the env vars."}
            </p>
          </div>

          <Card className="p-5 space-y-4">
            {/* Mode toggle */}
            <div className="flex rounded-lg bg-muted p-1 text-sm">
              <button
                type="button"
                onClick={() => { setMode("signin"); setError(null); }}
                className={`flex-1 py-2 rounded-md font-medium transition-colors ${
                  mode === "signin" ? "bg-background shadow-sm" : "text-muted-foreground"
                }`}
                suppressHydrationWarning
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => { setMode("signup"); setError(null); }}
                className={`flex-1 py-2 rounded-md font-medium transition-colors ${
                  mode === "signup" ? "bg-background shadow-sm" : "text-muted-foreground"
                }`}
                suppressHydrationWarning
              >
                Sign up
              </button>
            </div>

            <form onSubmit={submit} className="space-y-3">
              {mode === "signup" && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-name" className="text-xs font-medium text-muted-foreground">
                    Display name
                  </label>
                  <Input
                    id="auth-name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Alex Morgan"
                    autoComplete="name"
                    required
                    className="h-11"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="auth-email" className="text-xs font-medium text-muted-foreground">
                  Email
                </label>
                <Input
                  id="auth-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  required
                  className="h-11"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="auth-password" className="text-xs font-medium text-muted-foreground">
                  Password
                </label>
                <Input
                  id="auth-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                  required
                  className="h-11"
                />
              </div>

              {error && (
                <div className="rounded-md border border-amber-300/50 bg-amber-50/50 dark:bg-amber-950/10 p-2.5 flex items-start gap-2">
                  <AlertCircle className="size-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="text-xs text-foreground/90">{error}</div>
                </div>
              )}

              <Button type="submit" className="w-full h-11" disabled={submitting}>
                {submitting ? (
                  <><Loader2 className="size-4 mr-2 animate-spin" /> Please wait…</>
                ) : (
                  mode === "signin" ? "Sign in" : "Create account"
                )}
              </Button>
            </form>

            <div className="text-[11px] text-muted-foreground text-center leading-relaxed">
              By continuing you agree that SyncTask may store your tasks, team data, and (if you grant
              Usage Access) your device usage data. You can revoke access at any time.
            </div>
          </Card>

          {/* Demo mode hint */}
          <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 flex items-start gap-2">
            <Sparkles className="size-4 text-primary shrink-0 mt-0.5" />
            <div className="text-xs text-foreground/80 leading-relaxed">
              <strong>Running in Live Mode.</strong> Sign in with a real account. To preview the app
              without a backend, remove the Supabase keys from <code className="px-1 py-0.5 bg-muted rounded">.env.local</code> and restart.
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
