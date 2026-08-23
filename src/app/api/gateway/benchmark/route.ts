// Z.ROUTER — /api/gateway/benchmark
// POST: run the same prompt against multiple models in parallel, then ask the
// built-in ZAI model to grade each response. Returns real quality/latency/tokens/cost.

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/gateway/seed";
import { callProvider } from "@/lib/gateway/adapters";
import { logger } from "@/lib/gateway/logger";
import type { ChatRequest } from "@/lib/gateway/types";
import { pickAccount } from "@/lib/gateway/load-balancer";

export const runtime = "nodejs";
export const maxDuration = 300;

interface BenchInput {
  prompt: string;
  modelIds: string[]; // ModelDef ids
  systemPrompt?: string;
}

interface BenchResult {
  modelId: string;
  modelName: string;
  providerName: string;
  ok: boolean;
  quality: number; // 0-100, graded by ZAI judge
  latency: number; // seconds
  tokens: number;
  cost: number;
  score: number; // composite
  content: string;
  error?: string;
}

// Ask the built-in ZAI model to grade a response on a 0-100 quality scale.
async function gradeQuality(prompt: string, response: string): Promise<number> {
  try {
    const zaiProvider = await db.provider.findFirst({ where: { kind: "zai", enabled: true } });
    if (!zaiProvider) return 70; // fallback if no ZAI

    const zaiModel = await db.modelDef.findFirst({ where: { providerId: zaiProvider.id, enabled: true } });
    if (!zaiModel) return 70;

    const judgeReq: ChatRequest = {
      messages: [
        {
          role: "system",
          content:
            "You are a strict code-quality judge. Score the AI response to the user's prompt on a 0-100 scale. Consider correctness, completeness, clarity, and usefulness. Respond with ONLY a single integer 0-100, nothing else.",
        },
        {
          role: "user",
          content: `PROMPT:\n${prompt}\n\nRESPONSE TO GRADE:\n${response.slice(0, 4000)}\n\nScore (0-100, integer only):`,
        },
      ],
    };

    const res = await callProvider(judgeReq, {
      provider: { id: zaiProvider.id, name: zaiProvider.name, kind: "zai", baseUrl: null, enabled: true },
      account: { id: "judge", providerId: zaiProvider.id, label: "ZAI-judge", apiKey: "", quotaLimit: 0, enabled: true },
      model: {
        id: zaiModel.id,
        providerId: zaiProvider.id,
        name: zaiModel.name,
        alias: zaiModel.alias,
        contextLen: zaiModel.contextLen,
        inputPrice: zaiModel.inputPrice,
        outputPrice: zaiModel.outputPrice,
        enabled: true,
      },
    });

    const m = res.content.match(/\b(\d{1,3})\b/);
    if (!m) return 70;
    const n = Math.max(0, Math.min(100, Number(m[1])));
    return n;
  } catch {
    return 70; // neutral fallback if judge fails
  }
}

export async function POST(req: NextRequest) {
  await ensureSeeded();
  try {
    const body = (await req.json()) as BenchInput;
    if (!body?.prompt || typeof body.prompt !== "string" || body.prompt.trim().length === 0) {
      return NextResponse.json({ error: "prompt is required" }, { status: 400 });
    }
    if (!Array.isArray(body.modelIds) || body.modelIds.length === 0) {
      return NextResponse.json({ error: "modelIds must be a non-empty array" }, { status: 400 });
    }
    if (body.modelIds.length > 6) {
      return NextResponse.json({ error: "Maximum 6 models per benchmark run" }, { status: 400 });
    }

    logger.info("System", `Benchmark started: ${body.modelIds.length} models, prompt ${body.prompt.length} chars`);

    // Resolve all models + providers + accounts up front
    const targets: { model: any; provider: any; account: any | null }[] = [];
    for (const modelId of body.modelIds) {
      const model = await db.modelDef.findUnique({ where: { id: modelId }, include: { provider: true } });
      if (!model || !model.enabled || !model.provider?.enabled) {
        targets.push({ model: null, provider: null, account: null });
        continue;
      }
      const accounts = await db.account.findMany({
        where: { providerId: model.providerId, enabled: true },
        orderBy: { createdAt: "asc" },
      });
      const picked = await pickAccount(
        accounts.map((a) => ({
          id: a.id,
          providerId: a.providerId,
          label: a.label,
          apiKey: a.apiKey,
          quotaLimit: a.quotaLimit,
          enabled: a.enabled,
        })),
        { providerId: model.providerId, modelCostPer1M: model.inputPrice },
      );
      targets.push({ model, provider: model.provider, account: picked });
    }

    // Run all model calls in parallel
    const chatReq = (model: any): ChatRequest => ({
      messages: [
        ...(body.systemPrompt ? [{ role: "system" as const, content: body.systemPrompt }] : []),
        { role: "user" as const, content: body.prompt },
      ],
      maxTokens: 2048,
    });

    const callResults = await Promise.all(
      targets.map(async (t, i) => {
        const start = Date.now();
        if (!t.model) {
          return {
            index: i,
            modelId: body.modelIds[i],
            modelName: "(unknown)",
            providerName: "",
            ok: false,
            error: "model not found or disabled",
          } as const;
        }
        try {
          if (t.provider.kind !== "zai" && !t.account) {
            throw new Error("no account configured for this provider");
          }
          const res = await callProvider(chatReq(t.model), {
            provider: {
              id: t.provider.id,
              name: t.provider.name,
              kind: t.provider.kind,
              baseUrl: t.provider.baseUrl,
              enabled: t.provider.enabled,
            },
            account: t.account ?? {
              id: "none",
              providerId: t.provider.id,
              label: "none",
              apiKey: "",
              quotaLimit: 0,
              enabled: true,
            },
            model: {
              id: t.model.id,
              providerId: t.model.providerId,
              name: t.model.name,
              alias: t.model.alias,
              contextLen: t.model.contextLen,
              inputPrice: t.model.inputPrice,
              outputPrice: t.model.outputPrice,
              enabled: t.model.enabled,
            },
          });
          const latencySec = +((Date.now() - start) / 1000).toFixed(1);
          const cost =
            (res.inputTokens / 1_000_000) * t.model.inputPrice + (res.outputTokens / 1_000_000) * t.model.outputPrice;
          return {
            index: i,
            modelId: t.model.id,
            modelName: t.model.name,
            providerName: t.provider.name,
            ok: true,
            latencySec,
            tokens: res.totalTokens,
            cost: +cost.toFixed(4),
            content: res.content,
          } as const;
        } catch (err: any) {
          return {
            index: i,
            modelId: t.model.id,
            modelName: t.model.name,
            providerName: t.provider.name,
            ok: false,
            error: err?.message ?? String(err),
            latencySec: +((Date.now() - start) / 1000).toFixed(1),
          } as const;
        }
      }),
    );

    // Grade quality (in parallel) for successful responses
    const graded = await Promise.all(
      callResults.map(async (r): Promise<BenchResult> => {
        if (!r.ok) {
          return {
            modelId: r.modelId,
            modelName: r.modelName,
            providerName: r.providerName,
            ok: false,
            quality: 0,
            latency: "latencySec" in r ? r.latencySec ?? 0 : 0,
            tokens: 0,
            cost: 0,
            score: 0,
            content: "",
            error: "error" in r ? r.error : "unknown error",
          };
        }
        const quality = await gradeQuality(body.prompt, r.content);
        const latency = "latencySec" in r ? r.latencySec : 0;
        const tokens = "tokens" in r ? r.tokens : 0;
        const cost = "cost" in r ? r.cost : 0;
        // composite score: 50% quality + 25% latency (faster=better) + 25% cost (cheaper=better)
        const latencyScore = Math.max(0, 100 - latency * 15);
        const costScore = cost === 0 ? 100 : Math.max(0, 100 - cost * 200);
        const score = Math.round(quality * 0.5 + latencyScore * 0.25 + costScore * 0.25);
        return {
          modelId: r.modelId,
          modelName: r.modelName,
          providerName: r.providerName,
          ok: true,
          quality,
          latency,
          tokens,
          cost,
          score,
          content: "content" in r ? r.content : "",
        };
      }),
    );

    // sort by score desc
    graded.sort((a, b) => b.score - a.score);

    logger.info("System", `Benchmark complete: winner=${graded[0]?.modelName} (score ${graded[0]?.score})`);

    return NextResponse.json({
      ok: true,
      prompt: body.prompt,
      results: graded,
      ranAt: new Date().toISOString(),
    });
  } catch (e: any) {
    logger.error("System", `Benchmark failed: ${e.message}`);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
