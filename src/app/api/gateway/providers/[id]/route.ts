// Z.ROUTER — /api/gateway/providers/[id]
// GET / PATCH / DELETE a single provider (cascade handled by schema).

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/gateway/seed";

export const runtime = "nodejs";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await ensureSeeded();
    const { id } = await params;
    const provider = await db.provider.findUnique({
      where: { id },
      include: { models: true, accounts: true },
    });
    if (!provider) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json({
      id: provider.id,
      name: provider.name,
      kind: provider.kind,
      baseUrl: provider.baseUrl,
      enabled: provider.enabled,
      createdAt: provider.createdAt.toISOString(),
      updatedAt: provider.updatedAt.toISOString(),
      models: provider.models.map((m) => ({
        id: m.id,
        name: m.name,
        alias: m.alias,
        contextLen: m.contextLen,
        inputPrice: m.inputPrice,
        outputPrice: m.outputPrice,
        enabled: m.enabled,
      })),
      accounts: provider.accounts.map((a) => ({
        id: a.id,
        label: a.label,
        providerId: a.providerId,
        quotaLimit: a.quotaLimit,
        enabled: a.enabled,
        createdAt: a.createdAt.toISOString(),
        updatedAt: a.updatedAt.toISOString(),
        // NOTE: apiKey never echoed over the API
      })),
    });
  } catch (e) {
    return NextResponse.json(
      { error: "internal", detail: String(e) },
      { status: 500 },
    );
  }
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
    const existing = await db.provider.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const data: Record<string, unknown> = {};
    if (typeof b.name === "string" && b.name.trim()) {
      const trimmed = b.name.trim();
      if (trimmed !== existing.name) {
        const dupe = await db.provider.findUnique({ where: { name: trimmed } });
        if (dupe && dupe.id !== id) {
          return NextResponse.json(
            { error: "Provider name already exists" },
            { status: 409 },
          );
        }
      }
      data.name = trimmed;
    }
    if (b.baseUrl === null) {
      data.baseUrl = null;
    } else if (typeof b.baseUrl === "string" && b.baseUrl.trim()) {
      data.baseUrl = b.baseUrl.trim();
    }
    if (typeof b.enabled === "boolean") data.enabled = b.enabled;

    const updated = await db.provider.update({ where: { id }, data });
    return NextResponse.json({
      id: updated.id,
      name: updated.name,
      kind: updated.kind,
      baseUrl: updated.baseUrl,
      enabled: updated.enabled,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    });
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
    const existing = await db.provider.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    // Schema cascades: deleting the provider deletes its ModelDef + Account rows
    await db.provider.delete({ where: { id } });
    return NextResponse.json({ ok: true, id });
  } catch (e) {
    return NextResponse.json(
      { error: "internal", detail: String(e) },
      { status: 500 },
    );
  }
}
