// Z.ROUTER — /api/gateway/vibe
// POST: vibe-coding endpoint. Takes a natural-language description, streams
// generated code back. Uses the active routing profile (ZAI built-in by default).

import { NextRequest, NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/gateway/seed";
import { route, logRequest } from "@/lib/gateway/engine";
import { db } from "@/lib/db";
import { logger } from "@/lib/gateway/logger";

export const runtime = "nodejs";
export const maxDuration = 300;

const VIBE_SYSTEM = `You are Z.ROUTER Vibe Coding — an elite AI pair programmer.
Given a natural-language description, generate clean, production-ready code.

Rules:
- Output ONLY code in a single fenced block with a language tag (e.g. \`\`\`typescript)
- No prose, no explanations, no commentary outside the code block
- Use modern best practices for the detected language
- Include type annotations where the language supports them
- Keep it minimal but complete — no TODOs, no placeholders
- If the description mentions a framework, use its idioms`;

interface VibeInput {
  description: string;
  language?: string; // hint: typescript, python, go, etc.
  modelId?: string; // optional specific model
  projectContext?: string; // detected project info (from useProjectContext hook)
  skillContext?: string; // results from skills (web-search, web-read, vision)
}

export async function POST(req: NextRequest) {
  await ensureSeeded();
  try {
    const body = (await req.json()) as VibeInput;
    if (!body?.description || typeof body.description !== "string" || body.description.trim().length === 0) {
      return NextResponse.json({ error: "description is required" }, { status: 400 });
    }

    const langHint = body.language ? `\n\nTarget language: ${body.language}` : "";
    const projectHint = body.projectContext ? `\n\n${body.projectContext}` : "";
    const skillHint = body.skillContext ? `\n\nREFERENCE MATERIAL (from skills):\n${body.skillContext}` : "";
    const userPrompt = `Generate code for:\n\n${body.description}${langHint}${projectHint}${skillHint}`;

    // Build a chat request — if modelId given, set req.model; else let engine pick active profile.
    const chatReq: {
      messages: { role: "system" | "user"; content: string }[];
      maxTokens: number;
      model?: string;
      __gw: { clientName: string; format: "openai"; profileId?: string };
    } = {
      messages: [
        { role: "system", content: VIBE_SYSTEM },
        { role: "user", content: userPrompt },
      ],
      maxTokens: 4096,
      model: undefined,
      __gw: { clientName: "vibe-coding", format: "openai" },
    };

    // If a specific modelId was provided, resolve its name and set as req.model
    if (body.modelId) {
      const m = await db.modelDef.findUnique({ where: { id: body.modelId } });
      if (m) chatReq.model = m.name;
    }
    const profile = await db.profile.findFirst({ where: { active: true } });
    if (profile) chatReq.__gw!.profileId = profile.id;

    logger.info("System", `Vibe coding: "${body.description.slice(0, 60)}..." → generating`);

    // Use non-streaming route() — more robust than routeStream() for long prompts.
    // We still return via SSE so the client gets a streaming-like experience.
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const send = (obj: any) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
        try {
          const result = await route(chatReq as any);
          if (!result.ok || !result.response) {
            send({ type: "error", message: result.error ?? "Generation failed" });
            controller.close();
            return;
          }
          // Send the full content as one delta (simulates streaming for the client)
          send({ type: "delta", content: result.response.content });
          send({ type: "done", model: result.response.model, tokens: result.response.totalTokens, latencyMs: result.response.latencyMs });

          // log
          const attempt = result.attempts.find((a) => a.ok);
          const modelDef = attempt ? await db.modelDef.findFirst({ where: { name: attempt.modelName } }) : null;
          const cost = modelDef
            ? (result.response.inputTokens / 1_000_000) * modelDef.inputPrice + (result.response.outputTokens / 1_000_000) * modelDef.outputPrice
            : 0;
          await logRequest({
            apiKeyId: null,
            accountId: attempt?.accountId ?? null,
            profileId: chatReq.__gw?.profileId,
            clientName: "vibe-coding",
            taskType: "vibe-coding",
            modelRequested: chatReq.model ?? "",
            modelRouted: result.response.model,
            format: "openai",
            inputTokens: result.response.inputTokens,
            outputTokens: result.response.outputTokens,
            totalTokens: result.response.totalTokens,
            cost,
            status: result.status,
            latencyMs: result.response.latencyMs,
            note: attempt?.accountLabel ? `via ${attempt.accountLabel}` : "",
            systemPrompt: VIBE_SYSTEM.slice(0, 500),
            userPrompt: body.description.slice(0, 500),
          });
        } catch (e: any) {
          send({ type: "error", message: e.message });
          logger.error("System", `Vibe coding failed: ${e.message}`);
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
