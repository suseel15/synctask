// POST /api/ai/missed-task
// Generates a hedged, fact-vs-suggestion AI note for an admin viewing a
// consenting member's overdue task. Strictly grounded in the member's
// recorded usage during the task window — never claims causation.

import { NextRequest, NextResponse } from "next/server";
import { aiChat, GROUNDING_SYSTEM_PROMPT } from "@/lib/ai";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { taskTitle, dueDate, watchlistApps, totalWatchlistMinutes } = body as {
      taskTitle: string;
      dueDate: string;
      watchlistApps: { app: string; minutes: number }[];
      totalWatchlistMinutes: number;
    };

    if (!taskTitle) {
      return NextResponse.json({ error: "Missing taskTitle" }, { status: 400 });
    }

    const userPrompt = `A team admin is reviewing a member's overdue task. Produce a short, hedged insight that separates MEASURED FACTS from SUGGESTIONS.

Task: "${taskTitle}"
Was due: ${dueDate}

Recorded usage on that member's device (today, all minutes are real UsageStatsManager reads):
- Watchlist apps (admin-editable): ${watchlistApps.map((a) => `${a.app}: ${a.minutes}m`).join(", ") || "none"}
- Total watchlist time today: ${totalWatchlistMinutes} minutes

Write 2–3 sentences. Format example:
"Based on recorded usage during this period, a notable portion of time was spent on Instagram and YouTube. This may have contributed to the task not being completed. Consider checking in with the member."

ABSOLUTE RULES:
- Never state cause as fact — always hedge ("may have", "appears to", "possibly").
- Use ONLY the numbers provided above.
- Do not name apps not in the watchlist.`;

    const note = await aiChat(GROUNDING_SYSTEM_PROMPT, userPrompt, {
      maxTokens: 200,
      temperature: 0.5,
    });

    if (!note) {
      return NextResponse.json({
        note: `Based on recorded usage during this period, ${totalWatchlistMinutes > 60 ? "a notable amount of time" : "limited time"} was spent on watchlist apps. This may have contributed to the task not being completed. Consider checking in with the member.`,
      });
    }

    return NextResponse.json({ note });
  } catch (e: any) {
    console.error("[/api/ai/missed-task] error", e);
    return NextResponse.json(
      { note: "Unable to generate insight at this time." },
      { status: 500 }
    );
  }
}
