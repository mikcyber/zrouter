// Z.ROUTER — /api/gateway/settings
// GET: flat key/value object of all settings, merged with defaults.
// PATCH: upsert each provided key/value (flat object body).

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/gateway/seed";

export const runtime = "nodejs";

const DEFAULTS: Record<string, string> = {
  gatewayPort: "20128",
  autopilot: "true",
  defaultProfile: "default",
};

function isScalar(v: unknown): v is string | number | boolean {
  return typeof v === "string" || typeof v === "number" || typeof v === "boolean";
}

async function readAllMerged(): Promise<Record<string, string>> {
  const rows = await db.setting.findMany();
  const out: Record<string, string> = { ...DEFAULTS };
  for (const r of rows) out[r.key] = r.value;
  return out;
}

export async function GET() {
  try {
    await ensureSeeded();
    return NextResponse.json(await readAllMerged());
  } catch (e) {
    return NextResponse.json(
      { error: "internal", detail: String(e) },
      { status: 500 },
    );
  }
}

export async function PATCH(req: Request) {
  try {
    await ensureSeeded();
    const body = (await req.json()) as unknown;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Body must be a flat object of key/value scalars" },
        { status: 400 },
      );
    }

    const entries = Object.entries(body as Record<string, unknown>).filter(
      ([k, v]) => typeof k === "string" && k.length > 0 && isScalar(v),
    );

    if (entries.length === 0) {
      return NextResponse.json(
        { error: "No valid settings provided" },
        { status: 400 },
      );
    }

    await db.$transaction(
      entries.map(([key, value]) =>
        db.setting.upsert({
          where: { key },
          update: { value: String(value) },
          create: { key, value: String(value) },
        }),
      ),
    );

    return NextResponse.json(await readAllMerged());
  } catch (e) {
    return NextResponse.json(
      { error: "internal", detail: String(e) },
      { status: 500 },
    );
  }
}
