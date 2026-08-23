// Z.ROUTER — /api/gateway/accounts
// GET: list accounts (NEVER echo apiKey). POST: create account.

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
    // apiKey intentionally NOT returned
  };
}

export async function GET() {
  try {
    await ensureSeeded();
    const accounts = await db.account.findMany({
      include: { provider: true },
      orderBy: { createdAt: "asc" },
    });
    return NextResponse.json(accounts.map(accountToJSON));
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
    const label = b.label;
    const apiKey = b.apiKey;
    const quotaLimit = b.quotaLimit;
    const enabled = b.enabled;

    if (typeof providerId !== "string" || !providerId.trim()) {
      return NextResponse.json({ error: "providerId required" }, { status: 400 });
    }
    if (typeof label !== "string" || !label.trim()) {
      return NextResponse.json({ error: "label required" }, { status: 400 });
    }
    if (typeof apiKey !== "string" || !apiKey.trim()) {
      return NextResponse.json({ error: "apiKey required" }, { status: 400 });
    }
    const provider = await db.provider.findUnique({ where: { id: providerId } });
    if (!provider) {
      return NextResponse.json({ error: "Provider not found" }, { status: 404 });
    }

    const created = await db.account.create({
      data: {
        providerId,
        label: label.trim(),
        apiKey: apiKey.trim(),
        quotaLimit:
          typeof quotaLimit === "number" && quotaLimit >= 0
            ? Math.floor(quotaLimit)
            : 0,
        enabled: typeof enabled === "boolean" ? enabled : true,
      },
      include: { provider: true },
    });
    return NextResponse.json(accountToJSON(created), { status: 201 });
  } catch (e) {
    return NextResponse.json(
      { error: "internal", detail: String(e) },
      { status: 500 },
    );
  }
}
