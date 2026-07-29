// GET /api/health
// End-to-end wiring check for the SyncTask backend.
//
// Returns the status of every integration point:
//   • Supabase URL + anon key configured?
//   • Supabase service_role key configured?
//   • Gemini API key configured?
//   • Supabase project reachable (GET /rest/v1/ with anon key)?
//   • Gemini LLM reachable (simple test prompt)?
//
// Useful for the user to verify their .env.local is correctly wired up
// before deploying. Does NOT expose any secrets — only booleans + masked
// URL fragments.

import { NextResponse } from "next/server";
import { aiChat } from "@/lib/ai";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PLACEHOLDER_TOKENS = [
  "your-project-ref",
  "your-anon-public-key",
  "your-service-role-key",
  "your-gemini-api-key",
  "example.supabase.co",
];

function isRealValue(v?: string): boolean {
  if (!v) return false;
  const trimmed = v.trim();
  if (!trimmed) return false;
  return !PLACEHOLDER_TOKENS.some((p) => trimmed.toLowerCase().includes(p.toLowerCase()));
}

function maskUrl(u?: string): string {
  if (!u) return "(unset)";
  try {
    const parsed = new URL(u);
    const host = parsed.hostname;
    const parts = host.split(".");
    if (parts.length > 0 && parts[0].length > 12) {
      return `${parts[0].slice(0, 8)}…${parts[0].slice(-4)}.supabase.co`;
    }
    return host;
  } catch {
    return "(invalid url)";
  }
}

export async function GET() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const supabaseService = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;

  const supabaseUrlConfigured = isRealValue(supabaseUrl);
  const supabaseAnonConfigured = isRealValue(supabaseAnon);
  const supabaseServiceConfigured = isRealValue(supabaseService);
  const geminiConfigured = isRealValue(geminiKey);

  // ── Supabase reachability test ──
  let supabaseReachable: "ok" | "fail" | "skipped" = "skipped";
  if (supabaseUrlConfigured && supabaseAnonConfigured) {
    try {
      const res = await fetch(`${supabaseUrl}/rest/v1/`, {
        headers: { apikey: supabaseAnon as string },
        signal: AbortSignal.timeout(5000),
      });
      supabaseReachable = res.ok || res.status === 401 ? "ok" : "fail";
    } catch {
      supabaseReachable = "fail";
    }
  }

  // ── Gemini reachability test ──
  let geminiReachable: "ok" | "fail" | "skipped" = "skipped";
  if (geminiConfigured) {
    try {
      const reply = await aiChat(
        "You are a connectivity test. Reply with the single word: PONG",
        "ping",
        { maxTokens: 8, temperature: 0 }
      );
      geminiReachable = reply && reply.trim().length > 0 ? "ok" : "fail";
    } catch {
      geminiReachable = "fail";
    }
  }

  const mode = supabaseUrlConfigured && supabaseAnonConfigured ? "live" : "demo";

  return NextResponse.json({
    mode,
    integrations: {
      supabase: {
        urlConfigured: supabaseUrlConfigured,
        anonKeyConfigured: supabaseAnonConfigured,
        serviceRoleConfigured: supabaseServiceConfigured,
        url: maskUrl(supabaseUrl),
        reachable: supabaseReachable,
      },
      gemini: {
        apiKeyConfigured: geminiConfigured,
        reachable: geminiReachable,
      },
    },
    realtime: {
      wired: mode === "live",
      channels: ["team_members", "tasks", "notifications"],
    },
    auth: {
      wired: mode === "live",
      provider: "supabase-auth (email/password)",
    },
    rls: {
      migrationFile: "supabase/migrations/0001_initial.sql",
      applied: null,
    },
    timestamp: new Date().toISOString(),
  });
}
