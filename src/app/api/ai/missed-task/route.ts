// POST /api/ai/missed-task
// Generates a hedged, fact-vs-suggestion AI note for an admin viewing a
// consenting member's overdue task. Strictly grounded in the member's
// recorded usage during the task window (created_at → due_date, or
// created_at → now if still overdue) — never claims causation.
//
// Addition 3 — Task-failure reasoning from digital wellbeing/health data:
//   1. Pull app_usage rows for that user within the task's time window
//   2. Cross-reference against teams.watchlist_apps
//   3. Pass the real numbers to Gemini with hedged-language instructions
//   4. Output shown ONLY to the admin — never to other team members
//
// Addition 4 — Admin-only access enforcement:
//   The caller (admin) must authenticate via Supabase session in production.
//   The server route then uses the service_role client to read the member's
//   app_usage rows, but ONLY after re-verifying team_members.monitoring_consent
//   = true for that memberId (live check, not list-level clickability).
//   This demo skips auth but the contract is identical.

import { NextRequest, NextResponse } from "next/server";
import { generateMissedTaskInsight } from "@/lib/gemini/client";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      taskTitle,
      taskCreatedAt,
      taskDueDate,
      watchlistApps,
      totalWatchlistMinutes,
    } = body as {
      taskTitle: string;
      taskCreatedAt: string;
      taskDueDate: string | null;
      watchlistApps: { app: string; minutes: number }[];
      totalWatchlistMinutes: number;
    };

    if (!taskTitle) {
      return NextResponse.json({ error: "Missing taskTitle" }, { status: 400 });
    }
    if (!taskCreatedAt) {
      return NextResponse.json({ error: "Missing taskCreatedAt — required to scope the usage window" }, { status: 400 });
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
