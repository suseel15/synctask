// Server-side AI client.
// Uses z-ai-web-dev-sdk (the available LLM in this sandbox) as a Gemini-equivalent.
// In production, swap the underlying call to @google/generative-ai — the prompt
// contracts (fact vs. hedged suggestion, grounded numbers only) stay identical.

import ZAI from "z-ai-web-dev-sdk";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

let _zai: any = null;

async function getClient() {
  if (_zai) return _zai;
  _zai = await ZAI.create();
  return _zai;
}

export async function aiChat(
  systemPrompt: string,
  userPrompt: string,
  opts: { maxTokens?: number; temperature?: number } = {}
): Promise<string> {
  try {
    const client = await getClient();
    const res = await client.chat.completions.create({
      model: process.env.GEMINI_MODEL || "gemini-3.0-flash",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: opts.temperature ?? 0.6,
      max_tokens: opts.maxTokens ?? 600,
    });
    return res.choices?.[0]?.message?.content ?? "";
  } catch (e) {
    console.error("[aiChat] error", e);
    return "";
  }
}

// Hard guardrail injected into every grounded AI prompt.
export const GROUNDING_SYSTEM_PROMPT = `You are SyncTask AI, an assistant embedded in a task-management and digital-wellbeing app.

ABSOLUTE RULES:
1. Use ONLY the numbers and facts provided in the user message. Never invent, estimate, or round usage minutes, task counts, or dates.
2. STRICTLY SEPARATE:
   - MEASURED FACTS: real numbers from the user's device (screen time, unlocks, app usage, task counts). State them plainly.
   - SUGGESTIONS: hedged language only. Use phrases like "Based on today's recorded device usage...", "It appears...", "This may have contributed...", "You might consider...". NEVER state cause as fact.
3. Never claim a causal relationship between app usage and task non-completion. Always hedge.
4. Be concise: 2-4 sentences for insights, 4-6 bullets for recommendations.
5. If the provided context is empty or insufficient, say so explicitly. Do not fabricate.
6. Do not access or reference any data not given to you in the prompt.`;
