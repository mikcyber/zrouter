// Z.ROUTER — OpenAI-compatible proxy endpoint
// POST /api/v1/chat/completions
// Cursor, Cline, Copilot, and any OpenAI SDK client can point here.
// Supports streaming (SSE) when body.stream === true.

import { NextRequest, NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/gateway/seed";
import { enforce } from "@/lib/gateway/enforcement";
import { route, routeStream, logRequest } from "@/lib/gateway/engine";
import { fromOpenAI, toOpenAI, type ChatRequest } from "@/lib/gateway/types";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(req: NextRequest) {
  await ensureSeeded();

  // Enforcement: auth + IP allowlist + rate limit + cost cap
  const enf = await enforce(req, req.headers.get("authorization"));
  if (!enf.ok) {
    return NextResponse.json(
      { error: { message: enf.error ?? "Unauthorized", type: "auth_error" } },
      { status: enf.status ?? 401 },
    );
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: { message: "Invalid JSON body", type: "invalid_request_error" } }, { status: 400 });
  }

  const chatReq: ChatRequest = fromOpenAI(body);
  chatReq.__gw = {
    clientName: enf.clientName,
    apiKeyId: enf.apiKeyId,
    format: "openai",
  };
  const profile = await db.profile.findFirst({ where: { active: true } });
  if (profile) chatReq.__gw.profileId = profile.id;

  const requestId = `chatcmpl-${Date.now()}`;

  // ---------- Streaming path ----------
  if (body.stream === true) {
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const send = (obj: any) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
        try {
          const result = await routeStream(chatReq, (chunk) => {
            send({
              id: requestId,
              object: "chat.completion.chunk",
              created: Math.floor(Date.now() / 1000),
              model: result.model ?? chatReq.model ?? "z.router",
              choices: [{ index: 0, delta: { content: chunk.delta }, finish_reason: null }],
            });
          });
          // final chunk
          send({
            id: requestId,
            object: "chat.completion.chunk",
            created: Math.floor(Date.now() / 1000),
            model: result.model ?? chatReq.model ?? "z.router",
            choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
          });
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          // log
          const attempt = result.attempts.find((a) => a.ok);
          const modelDef = attempt ? await db.modelDef.findFirst({ where: { name: attempt.modelName } }) : null;
          const cost = modelDef
            ? (result.inputTokens / 1_000_000) * modelDef.inputPrice + (result.outputTokens / 1_000_000) * modelDef.outputPrice
            : 0;
          await logRequest({
            apiKeyId: enf.apiKeyId,
            accountId: attempt?.accountId ?? null,
            profileId: chatReq.__gw?.profileId,
            clientName: enf.clientName ?? "unknown",
            modelRequested: chatReq.model ?? "",
            modelRouted: result.model ?? "",
            format: "openai",
            inputTokens: result.inputTokens,
            outputTokens: result.outputTokens,
            totalTokens: result.inputTokens + result.outputTokens,
            cost,
            status: result.status,
            latencyMs: result.latencyMs,
            note: result.accountLabel ? `via ${result.accountLabel} [stream]` : "[stream]",
            systemPrompt: chatReq.messages.find((m) => m.role === "system")?.content?.slice(0, 500) ?? "",
            userPrompt: chatReq.messages.find((m) => m.role === "user")?.content?.slice(0, 500) ?? "",
          });
        } catch (e: any) {
          send({ error: { message: e.message, type: "upstream_error" } });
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
        "x-9rx-status": "streaming",
      },
    });
  }

  // ---------- Non-streaming path ----------
  const result = await route(chatReq);
  if (!result.ok || !result.response) {
    await logRequest({
      apiKeyId: enf.apiKeyId,
      profileId: chatReq.__gw?.profileId,
      clientName: enf.clientName ?? "unknown",
      modelRequested: chatReq.model ?? "",
      modelRouted: result.attempts.at(-1)?.modelName ?? "",
      format: "openai",
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      cost: 0,
      status: "error",
      latencyMs: result.attempts.reduce((s, a) => s + a.latencyMs, 0),
      errorMessage: result.error ?? "unknown",
      note: result.attempts.map((a) => `${a.modelName}: ${a.error ?? "ok"}`).join(" | "),
    });
    return NextResponse.json(
      { error: { message: result.error ?? "All providers failed", type: "upstream_error" } },
      { status: 502 },
    );
  }

  const res = result.response;
  const attempt = result.attempts.find((a) => a.ok);
  const modelDef = attempt ? await db.modelDef.findFirst({ where: { name: attempt.modelName } }) : null;
  const cost = modelDef
    ? (res.inputTokens / 1_000_000) * modelDef.inputPrice + (res.outputTokens / 1_000_000) * modelDef.outputPrice
    : 0;

  await logRequest({
    apiKeyId: enf.apiKeyId,
    accountId: attempt?.accountId ?? null,
    profileId: chatReq.__gw?.profileId,
    clientName: enf.clientName ?? "unknown",
    taskType: result.taskType ?? "general",
    modelRequested: chatReq.model ?? "",
    modelRouted: res.model,
    format: "openai",
    inputTokens: res.inputTokens,
    outputTokens: res.outputTokens,
    totalTokens: res.totalTokens,
    cost,
    status: result.status,
    latencyMs: res.latencyMs,
    note:
      result.status === "fallback"
        ? `fallback chain: ${result.attempts.map((a) => `${a.modelName}${a.accountLabel ? `(${a.accountLabel})` : ""}(${a.ok ? "ok" : a.error})`).join(" → ")}`
        : attempt?.accountLabel
          ? `via ${attempt.accountLabel} [${result.attempts.length} tried]`
          : "",
    systemPrompt: chatReq.messages.find((m) => m.role === "system")?.content?.slice(0, 500) ?? "",
    userPrompt: chatReq.messages.find((m) => m.role === "user")?.content?.slice(0, 500) ?? "",
  });

  return NextResponse.json(toOpenAI(res, requestId), {
    headers: {
      "x-9rx-model": res.model,
      "x-9rx-provider": res.provider,
      "x-9rx-latency": String(res.latencyMs),
      "x-9rx-status": result.status,
    },
  });
}

export async function GET() {
  return NextResponse.json({ error: "Use POST" }, { status: 405 });
}
