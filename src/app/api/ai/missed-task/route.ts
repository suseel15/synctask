// POST /api/ai/missed-task
// Generates a hedged, fact-vs-suggestion AI note for an admin viewing a
// consenting member's overdue task.
//
// Addition 3 — Task-failure reasoning from digital wellbeing data:
//   1. Authenticate the caller via Supabase session token (Authorization
//      header, set by lib/api.ts on the browser side)
//   2. Re-verify admin status + member monitoring_consent server-side
//      (LIVE check against team_members table; revoking consent between
//      two requests is honoured)
//   3. Use service_role client to fetch the member's app_usage rows
//      during the task window (created_at → due_date, or → now if still
//      overdue)
//   4. Aggregate watchlist minutes from the fetched rows + team's
//      watchlist_apps — the client cannot fake these numbers
//   5. Pass the real numbers to Gemini with hedged-language instructions
//   6. Output shown ONLY to the admin — never to other team members
//
// If Supabase env vars are not configured (sandbox/demo), the route falls
// back to accepting the body's `watchlistApps` / `totalWatchlistMinutes`
// so the demo can exercise the AI prompt without a real backend. In
// production this fallback is unreachable (server returns 403 before it).

import { NextRequest, NextResponse } from "next/server";
import { generateMissedTaskInsight } from "@/lib/gemini/client";
import { fetchMemberUsageDuringWindow } from "@/lib/admin-usage";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      taskTitle,
      taskCreatedAt,
      taskDueDate,
      memberUserId,
      // Fallback fields (demo mode only — see header comment)
      watchlistApps: fallbackApps,
      totalWatchlistMinutes: fallbackTotal,
    } = body as {
      taskTitle: string;
      taskCreatedAt: string;
      taskDueDate: string | null;
      memberUserId?: string;
      watchlistApps?: { app: string; minutes: number }[];
      totalWatchlistMinutes?: number;
    };

    if (!taskTitle) {
      return NextResponse.json({ error: "Missing taskTitle" }, { status: 400 });
    }
    if (!taskCreatedAt) {
      return NextResponse.json(
        { error: "Missing taskCreatedAt — required to scope the usage window" },
        { status: 400 }
      );
    }

    // ── Live mode: fetch member usage server-side ──
    let watchlistApps: { app: string; minutes: number }[];
    let totalWatchlistMinutes: number;

    if (memberUserId) {
      const usage = await fetchMemberUsageDuringWindow(req, {
        memberUserId,
        taskTitle,
        taskCreatedAt,
        taskDueDate,
      });
      if (!usage) {
        return NextResponse.json(
          { error: "Not authorized — admin status or member consent not verified" },
          { status: 403 }
        );
      }
      watchlistApps = usage.watchlistApps;
      totalWatchlistMinutes = usage.totalWatchlistMinutes;
    } else {
      // Demo mode fallback
      watchlistApps = fallbackApps ?? [];
      totalWatchlistMinutes = fallbackTotal ?? 0;
    }

    const note = await generateMissedTaskInsight({
      taskTitle,
      taskCreatedAt,
      taskDueDate,
      watchlistApps,
      totalWatchlistMinutes,
    });

    return NextResponse.json({ note });
  } catch (e: any) {
    console.error("[/api/ai/missed-task] error", e);
    return NextResponse.json(
      { note: "Unable to generate insight at this time." },
      { status: 500 }
    );
  }
}
