// Z.ROUTER — /api/gateway/api-keys
// GET: list API keys (NEVER return the key hash).
// POST: create a key — raw key returned exactly once via generateApiKey().

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded, generateApiKey } from "@/lib/gateway/seed";

export const runtime = "nodejs";

function keyToJSON(k: {
  id: string;
  label: string;
  keyPrefix: string;
  allowedModels: string;
  dailyCostCap: number;
  ipAllowlist: string;
  enabled: boolean;
  lastUsedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: k.id,
    label: k.label,
    keyPrefix: k.keyPrefix,
    allowedModels: k.allowedModels,
    dailyCostCap: k.dailyCostCap,
    ipAllowlist: k.ipAllowlist,
    enabled: k.enabled,
    lastUsedAt: k.lastUsedAt ? k.lastUsedAt.toISOString() : null,
    createdAt: k.createdAt.toISOString(),
    updatedAt: k.updatedAt.toISOString(),
    // keyHash intentionally NOT returned
  };
}

export async function GET() {
  try {
    await ensureSeeded();
    const keys = await db.apiKey.findMany({ orderBy: { createdAt: "desc" } });
    return NextResponse.json(keys.map(keyToJSON));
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
    const label = b.label;
    const allowedModels = b.allowedModels;
    const dailyCostCap = b.dailyCostCap;
    const ipAllowlist = b.ipAllowlist;

    if (typeof label !== "string" || !label.trim()) {
      return NextResponse.json({ error: "label required" }, { status: 400 });
    }

    const { raw, hash, prefix } = generateApiKey();
    const created = await db.apiKey.create({
      data: {
        label: label.trim(),
        keyHash: hash,
        keyPrefix: prefix,
        allowedModels:
          typeof allowedModels === "string" && allowedModels.trim()
            ? allowedModels.trim()
            : "*",
        dailyCostCap:
          typeof dailyCostCap === "number" && dailyCostCap >= 0
            ? dailyCostCap
            : 0,
        ipAllowlist:
          typeof ipAllowlist === "string" ? ipAllowlist.trim() : "",
        enabled: true,
      },
    });
    // raw key returned EXACTLY ONCE — client must store it; it cannot be retrieved again.
    return NextResponse.json(
      {
        ...keyToJSON(created),
        raw,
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
