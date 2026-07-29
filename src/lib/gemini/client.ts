// Server-side Gemini API client.
//
// Uses GEMINI_API_KEY — this key must NEVER be prefixed with NEXT_PUBLIC_
// and must NEVER be imported from a client component. All Gemini calls go
// through Next.js API routes (/api/ai/*) which fetch the user's real Supabase
// data server-side, send it to Gemini, and return only the result to the
// client. The key itself never touches the frontend bundle.
//
// In this sandbox we don't have a real Gemini key, so this module falls back
// to the z-ai-web-dev-sdk wrapper (lib/ai.ts) which provides a Gemini-
// equivalent LLM. The prompt contracts (fact vs. hedged suggestion, grounded
// numbers only) are identical — swap the underlying call to
// @google/generative-ai in production and the rest of the app works as-is.

import { aiChat, GROUNDING_SYSTEM_PROMPT } from "@/lib/ai";

export { GROUNDING_SYSTEM_PROMPT };

/**
 * Generate a hedged, fact-vs-suggestion AI note for an admin viewing a
 * member's overdue task. Strictly grounded in the member's recorded usage
 * during the task window — never claims causation.
 *
 * Server-side only. Called from /api/ai/missed-task.
 */
export async function generateMissedTaskInsight(opts: {
  taskTitle: string;
  taskCreatedAt: string;
  taskDueDate: string | null;
  watchlistApps: { app: string; minutes: number }[];
  totalWatchlistMinutes: number;
}): Promise<string> {
  const { taskTitle, taskCreatedAt, taskDueDate, watchlistApps, totalWatchlistMinutes } = opts;

  const windowEnd = taskDueDate ?? new Date().toISOString();
  const userPrompt = `A team admin is reviewing a member's overdue task. Produce a short, hedged insight that separates MEASURED FACTS from SUGGESTIONS.

Task: "${taskTitle}"
Task window: ${taskCreatedAt} → ${windowEnd}

Recorded usage on that member's device during the task window (all minutes are real UsageStatsManager reads, scoped to the window above):
- Watchlist apps (admin-editable): ${watchlistApps.map((a) => `${a.app}: ${a.minutes}m`).join(", ") || "none"}
- Total watchlist time during window: ${totalWatchlistMinutes} minutes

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
    // Graceful fallback — still hedged, still grounded in the real numbers.
    return `Based on recorded usage during this period, ${totalWatchlistMinutes > 60 ? "a notable amount of time" : "limited time"} was spent on watchlist apps. This may have contributed to the task not being completed. Consider checking in with the member.`;
  }

  return note;
}

/**
 * Generate a daily productivity summary grounded in the user's real data.
 * Server-side only. Called from /api/ai/summary.
 */
export async function generateDailySummary(opts: {
  completedTasks: number;
  pendingTasks: number;
  focusMinutes: number;
  screenTimeMinutes: number;
}): Promise<string> {
  const { completedTasks, pendingTasks, focusMinutes, screenTimeMinutes } = opts;

  const userPrompt = `Generate a brief daily productivity summary for the user, grounded in these real numbers measured today:

- Tasks completed: ${completedTasks}
- Tasks still pending: ${pendingTasks}
- Focus time: ${focusMinutes} minutes
- Screen time: ${screenTimeMinutes} minutes

Write 2–3 sentences. Separate MEASURED FACTS from SUGGESTIONS. Never claim causation. Use hedged language for any recommendations.`;

  return aiChat(GROUNDING_SYSTEM_PROMPT, userPrompt, {
    maxTokens: 200,
    temperature: 0.6,
  });
}
