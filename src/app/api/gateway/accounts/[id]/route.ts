// Z.ROUTER — /api/gateway/accounts/[id]
// PATCH / DELETE a single account.

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/gateway/seed";

export const runtime = "nodejs";

function accountToJSON(a: {
  id: string;
  providerId: string;
  label: string;
  quotaLimit: number;
  enabled: boolean;
  createdAt: Date;
  updatedAt: Date;
  provider: { name: string };
}) {
  return {
    id: a.id,
    providerId: a.providerId,
    providerName: a.provider.name,
    label: a.label,
    quotaLimit: a.quotaLimit,
    enabled: a.enabled,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
    // apiKey never echoed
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
    const existing = await db.account.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const data: Record<string, unknown> = {};
    if (typeof b.label === "string" && b.label.trim()) data.label = b.label.trim();
    if (typeof b.apiKey === "string" && b.apiKey.trim()) data.apiKey = b.apiKey.trim();
    if (typeof b.quotaLimit === "number" && b.quotaLimit >= 0) {
      data.quotaLimit = Math.floor(b.quotaLimit);
    }
    if (typeof b.enabled === "boolean") data.enabled = b.enabled;

    const updated = await db.account.update({
      where: { id },
      data,
      include: { provider: true },
    });
    return NextResponse.json(accountToJSON(updated));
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
    const existing = await db.account.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    await db.account.delete({ where: { id } });
    return NextResponse.json({ ok: true, id });
  } catch (e) {
    return NextResponse.json(
      { error: "internal", detail: String(e) },
      { status: 500 },
    );
  }
}
