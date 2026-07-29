// POST /api/ai
// SyncTask AI assistant — grounded in the user's accessible data.
// The frontend posts { question, context } where `context` is built from
// the authenticated user's accessible scope (own tasks/usage, plus — for
// admins — team task data). The server wraps the question with the
// grounding system prompt and calls the LLM.

import { NextRequest, NextResponse } from "next/server";
import { aiChat, GROUNDING_SYSTEM_PROMPT } from "@/lib/ai";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { question, context } = body as { question: string; context: unknown };

    if (!question || typeof question !== "string") {
      return NextResponse.json({ error: "Missing question" }, { status: 400 });
    }

    const userPrompt = `You are answering on behalf of the SyncTask AI assistant.

User question:
"""
${question}
"""

Grounded context (use ONLY these facts; do not invent):
"""
${JSON.stringify(context, null, 2)}
"""

Answer in 2–4 sentences. If the answer cannot be derived from the context, say so explicitly. Separate measured facts from hedged suggestions per the system rules.`;

    const answer = await aiChat(GROUNDING_SYSTEM_PROMPT, userPrompt, {
      maxTokens: 400,
      temperature: 0.4,
    });

    if (!answer) {
      return NextResponse.json(
        { error: "AI service unavailable", answer: "I couldn't reach the AI service. Please try again in a moment." },
        { status: 503 }
      );
    }

    return NextResponse.json({ answer });
  } catch (e: any) {
    console.error("[/api/ai] error", e);
    return NextResponse.json(
      { error: e?.message ?? "Internal error", answer: "Sorry, something went wrong." },
      { status: 500 }
    );
  }
}
