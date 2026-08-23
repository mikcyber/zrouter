// Z.ROUTER — /api/gateway/api-keys/[id]
// PATCH / DELETE a single API key. Hash is never returned or updated via this route.

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/gateway/seed";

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
  };
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await ensureSeeded();
    const { id } = await params;
    const body = (await req.json()) as unknown;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid body" }, { status: 400 });
    }
    const b = body as Record<string, unknown>;
    const existing = await db.apiKey.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const data: Record<string, unknown> = {};
    if (typeof b.label === "string" && b.label.trim()) data.label = b.label.trim();
    if (typeof b.allowedModels === "string" && b.allowedModels.trim()) {
      data.allowedModels = b.allowedModels.trim();
    }
    if (typeof b.dailyCostCap === "number" && b.dailyCostCap >= 0) {
      data.dailyCostCap = b.dailyCostCap;
    }
    if (typeof b.ipAllowlist === "string") data.ipAllowlist = b.ipAllowlist.trim();
    if (typeof b.enabled === "boolean") data.enabled = b.enabled;

    const updated = await db.apiKey.update({ where: { id }, data });
    return NextResponse.json(keyToJSON(updated));
  } catch (e) {
    return NextResponse.json(
      { error: "internal", detail: String(e) },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await ensureSeeded();
    const { id } = await params;
    const existing = await db.apiKey.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    await db.apiKey.delete({ where: { id } });
    return NextResponse.json({ ok: true, id });
  } catch (e) {
    return NextResponse.json(
      { error: "internal", detail: String(e) },
      { status: 500 },
    );
  }
}
