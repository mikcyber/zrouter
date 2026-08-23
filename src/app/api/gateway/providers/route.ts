// Z.ROUTER — /api/gateway/providers
// GET: list providers with models, accounts, computed health
// POST: create a new provider

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/gateway/seed";
import type { ProviderKind } from "@/lib/gateway/types";

export const runtime = "nodejs";

const VALID_KINDS: ProviderKind[] = [
  "zai",
  "openai-compatible",
  "anthropic-compatible",
];

function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function isProviderKind(v: unknown): v is ProviderKind {
  return typeof v === "string" && (VALID_KINDS as string[]).includes(v);
}

export async function GET() {
  try {
    await ensureSeeded();
    const providers = await db.provider.findMany({
      include: { models: true, accounts: true },
      orderBy: { createdAt: "asc" },
    });

    const now = new Date();
    const sixtySecondsAgo = new Date(now.getTime() - 60_000);

    const out: Record<string, unknown>[] = [];
    for (const p of providers) {
      const modelNames = p.models.map((m) => m.name);
      const whereModels = modelNames.length
        ? { modelRouted: { in: modelNames } }
        : { modelRouted: "__none__" };

      const recent = await db.request.findMany({
        where: whereModels,
        orderBy: { createdAt: "desc" },
        take: 50,
      });
      const successCount = recent.filter(
        (r) => r.status === "ok" || r.status === "fallback" || r.status === "cached",
      ).length;
      const errorCount = recent.filter((r) => r.status === "error").length;
      const successRatio = recent.length > 0 ? successCount / recent.length : 1;
      const errorRate = recent.length > 0 ? errorCount / recent.length : 0;

      const successLat = recent.filter((r) => r.status === "ok").slice(0, 10);
      const latencyMs =
        successLat.length > 0
          ? Math.round(
              successLat.reduce((s, r) => s + r.latencyMs, 0) / successLat.length,
            )
          : 0;

      const rpm = await db.request.count({
        where: { ...whereModels, createdAt: { gte: sixtySecondsAgo } },
      });

      const quota = 60 + (hashStr(p.name) % 35); // 60..94

      out.push({
        id: p.id,
        name: p.name,
        kind: p.kind,
        baseUrl: p.baseUrl,
        enabled: p.enabled,
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
        modelCount: p.models.length,
        accountCount: p.accounts.length,
        models: p.models.map((m) => ({
          id: m.id,
          name: m.name,
          alias: m.alias,
          contextLen: m.contextLen,
          inputPrice: m.inputPrice,
          outputPrice: m.outputPrice,
          enabled: m.enabled,
        })),
        health: {
          latencyMs,
          successRatio: Number(successRatio.toFixed(3)),
          errorRate: Number(errorRate.toFixed(3)),
          rpm,
          quota,
          sampleSize: recent.length,
        },
      });
    }
    return NextResponse.json(out);
  } catch (e) {
    return NextResponse.json(
      { error: "internal", detail: String(e) },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  try {
    await ensureSeeded();
    const body = (await req.json()) as unknown;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid body" }, { status: 400 });
    }
    const b = body as Record<string, unknown>;
    const name = b.name;
    const kind = b.kind;
    const baseUrl = b.baseUrl;
    const enabled = b.enabled;

    if (typeof name !== "string" || !name.trim()) {
      return NextResponse.json({ error: "name required" }, { status: 400 });
    }
    if (!isProviderKind(kind)) {
      return NextResponse.json(
        { error: "kind must be one of: " + VALID_KINDS.join(", ") },
        { status: 400 },
      );
    }

    const trimmedName = name.trim();
    const existing = await db.provider.findUnique({ where: { name: trimmedName } });
    if (existing) {
      return NextResponse.json(
        { error: "Provider name already exists" },
        { status: 409 },
      );
    }

    const created = await db.provider.create({
      data: {
        name: trimmedName,
        kind,
        baseUrl:
          typeof baseUrl === "string" && baseUrl.trim() ? baseUrl.trim() : null,
        enabled: typeof enabled === "boolean" ? enabled : true,
      },
    });
    return NextResponse.json(
      {
        id: created.id,
        name: created.name,
        kind: created.kind,
        baseUrl: created.baseUrl,
        enabled: created.enabled,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
      },
      { status: 201 },
    );
  } catch (e) {
    return NextResponse.json(
      { error: "internal", detail: String(e) },
      { status: 500 },
    );
  }
}
