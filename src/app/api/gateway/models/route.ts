// Z.ROUTER — /api/gateway/models
// GET: list model defs with provider name + computed health.
// POST: create a model def.

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/gateway/seed";

export const runtime = "nodejs";

function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function modelToJSON(
  m: {
    id: string;
    providerId: string;
    name: string;
    alias: string | null;
    contextLen: number;
    inputPrice: number;
    outputPrice: number;
    enabled: boolean;
    createdAt: Date;
    provider: { name: string };
  },
  health: {
    latencyMs: number;
    quota: number;
    lastUsedAt: string | null;
    sampleSize: number;
  },
) {
  return {
    id: m.id,
    providerId: m.providerId,
    providerName: m.provider.name,
    name: m.name,
    alias: m.alias,
    contextLen: m.contextLen,
    inputPrice: m.inputPrice,
    outputPrice: m.outputPrice,
    enabled: m.enabled,
    createdAt: m.createdAt.toISOString(),
    health,
  };
}

export async function GET() {
  try {
    await ensureSeeded();
    const models = await db.modelDef.findMany({
      include: { provider: true },
      orderBy: { createdAt: "asc" },
    });

    const out: ReturnType<typeof modelToJSON>[] = [];
    for (const m of models) {
      const recent = await db.request.findMany({
        where: { modelRouted: m.name },
        orderBy: { createdAt: "desc" },
        take: 10,
      });
      const successLat = recent.filter((r) => r.status === "ok");
      const latencyMs =
        successLat.length > 0
          ? Math.round(
              successLat.reduce((s, r) => s + r.latencyMs, 0) / successLat.length,
            )
          : 0;
      const lastUsedAt = recent.length > 0 ? recent[0].createdAt.toISOString() : null;
      const quota = 60 + (hashStr(m.name + "|" + m.provider.name) % 35); // 60..94
      out.push(
        modelToJSON(m, {
          latencyMs,
          quota,
          lastUsedAt,
          sampleSize: recent.length,
        }),
      );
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
    const providerId = b.providerId;
    const name = b.name;
    const alias = b.alias;
    const contextLen = b.contextLen;
    const inputPrice = b.inputPrice;
    const outputPrice = b.outputPrice;
    const enabled = b.enabled;

    if (typeof providerId !== "string" || !providerId.trim()) {
      return NextResponse.json({ error: "providerId required" }, { status: 400 });
    }
    if (typeof name !== "string" || !name.trim()) {
      return NextResponse.json({ error: "name required" }, { status: 400 });
    }
    const provider = await db.provider.findUnique({ where: { id: providerId } });
    if (!provider) {
      return NextResponse.json({ error: "Provider not found" }, { status: 404 });
    }
    const trimmedName = name.trim();
    const dupe = await db.modelDef.findUnique({
      where: { providerId_name: { providerId, name: trimmedName } },
    });
    if (dupe) {
      return NextResponse.json(
        { error: "Model already exists for this provider" },
        { status: 409 },
      );
    }

    const created = await db.modelDef.create({
      data: {
        providerId,
        name: trimmedName,
        alias:
          typeof alias === "string" && alias.trim() ? alias.trim() : null,
        contextLen:
          typeof contextLen === "number" && contextLen > 0
            ? Math.floor(contextLen)
            : 128000,
        inputPrice:
          typeof inputPrice === "number" && inputPrice >= 0 ? inputPrice : 0,
        outputPrice:
          typeof outputPrice === "number" && outputPrice >= 0 ? outputPrice : 0,
        enabled: typeof enabled === "boolean" ? enabled : true,
      },
      include: { provider: true },
    });
    return NextResponse.json(
      modelToJSON(created, {
        latencyMs: 0,
        quota: 60 + (hashStr(created.name + "|" + created.provider.name) % 35),
        lastUsedAt: null,
        sampleSize: 0,
      }),
      { status: 201 },
    );
  } catch (e) {
    return NextResponse.json(
      { error: "internal", detail: String(e) },
      { status: 500 },
    );
  }
}
