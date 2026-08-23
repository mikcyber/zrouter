// Z.ROUTER — /api/gateway/models/[id]
// PATCH / DELETE a single model def.

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/gateway/seed";

export const runtime = "nodejs";

function modelToJSON(m: {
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
}) {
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
    const existing = await db.modelDef.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const data: Record<string, unknown> = {};
    if (typeof b.name === "string" && b.name.trim()) {
      const trimmed = b.name.trim();
      if (trimmed !== existing.name) {
        const dupe = await db.modelDef.findUnique({
          where: {
            providerId_name: {
              providerId: existing.providerId,
              name: trimmed,
            },
          },
        });
        if (dupe && dupe.id !== id) {
          return NextResponse.json(
            { error: "Model name already exists for this provider" },
            { status: 409 },
          );
        }
      }
      data.name = trimmed;
    }
    if (typeof b.alias === "string") data.alias = b.alias.trim() || null;
    if (typeof b.contextLen === "number" && b.contextLen > 0) {
      data.contextLen = Math.floor(b.contextLen);
    }
    if (typeof b.inputPrice === "number" && b.inputPrice >= 0) {
      data.inputPrice = b.inputPrice;
    }
    if (typeof b.outputPrice === "number" && b.outputPrice >= 0) {
      data.outputPrice = b.outputPrice;
    }
    if (typeof b.enabled === "boolean") data.enabled = b.enabled;

    const updated = await db.modelDef.update({
      where: { id },
      data,
      include: { provider: true },
    });
    return NextResponse.json(modelToJSON(updated));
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
    const existing = await db.modelDef.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    await db.modelDef.delete({ where: { id } });
    return NextResponse.json({ ok: true, id });
  } catch (e) {
    return NextResponse.json(
      { error: "internal", detail: String(e) },
      { status: 500 },
    );
  }
}
