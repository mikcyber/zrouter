// Z.ROUTER — /api/gateway/profiles/[id]
// GET / PATCH / DELETE a single profile.
// PATCH/POST setting active=true deactivates all other profiles (transaction).
// DELETE refuses on the last remaining profile (returns 400).

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/gateway/seed";

export const runtime = "nodejs";

const VALID_MODES = [
  "quality",
  "balanced",
  "cheap",
  "fast",
  "privacy",
  "unlimited",
] as const;
type ProfileMode = (typeof VALID_MODES)[number];

function isProfileMode(v: unknown): v is ProfileMode {
  return typeof v === "string" && VALID_MODES.includes(v as ProfileMode);
}

function parseChain(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.every((x) => typeof x === "string")) {
      return parsed as string[];
    }
  } catch {
    // ignore
  }
  return [];
}

async function resolveChainNames(chainIds: string[]) {
  if (chainIds.length === 0) return [];
  const models = await db.modelDef.findMany({
    where: { id: { in: chainIds } },
    include: { provider: true },
  });
  const byId = new Map(models.map((m) => [m.id, m]));
  return chainIds.map((id) => ({
    id,
    name: byId.get(id)?.name ?? "",
    providerName: byId.get(id)?.provider.name ?? null,
  }));
}

type ProfileRow = {
  id: string;
  name: string;
  description: string;
  mode: string;
  chain: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
};

function profileToJSON(
  p: ProfileRow,
  chainModels: { id: string; name: string; providerName: string | null }[],
) {
  return {
    id: p.id,
    name: p.name,
    description: p.description,
    mode: p.mode,
    chain: parseChain(p.chain),
    chainModels,
    active: p.active,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await ensureSeeded();
    const { id } = await params;
    const p = await db.profile.findUnique({ where: { id } });
    if (!p) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const chainModels = await resolveChainNames(parseChain(p.chain));
    return NextResponse.json(profileToJSON(p, chainModels));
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
    const existing = await db.profile.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const name = b.name;
    const description = b.description;
    const mode = b.mode;
    const chain = b.chain;
    const active = b.active;

    if (name !== undefined && (typeof name !== "string" || !name.trim())) {
      return NextResponse.json(
        { error: "name cannot be empty" },
        { status: 400 },
      );
    }
    if (mode !== undefined && !isProfileMode(mode)) {
      return NextResponse.json(
        { error: "mode must be one of: " + VALID_MODES.join(", ") },
        { status: 400 },
      );
    }
    let chainIds: string[] | null = null;
    if (chain !== undefined) {
      if (!Array.isArray(chain) || !chain.every((x) => typeof x === "string")) {
        return NextResponse.json(
          { error: "chain must be array of modelDef ids (strings)" },
          { status: 400 },
        );
      }
      chainIds = chain as string[];
    }

    const wantActive = typeof active === "boolean" ? active : null;

    const updated = await db.$transaction(async (tx) => {
      if (typeof name === "string" && name.trim() && name.trim() !== existing.name) {
        const dupe = await tx.profile.findUnique({ where: { name: name.trim() } });
        if (dupe && dupe.id !== id) {
          throw new Error("DUPE_NAME");
        }
      }
      if (wantActive === true) {
        await tx.profile.updateMany({
          where: { active: true, NOT: { id } },
          data: { active: false },
        });
      }
      const data: Record<string, unknown> = {};
      if (typeof name === "string" && name.trim()) data.name = name.trim();
      if (typeof description === "string") data.description = description;
      if (typeof mode === "string") data.mode = mode;
      if (chainIds) data.chain = JSON.stringify(chainIds);
      if (wantActive !== null) data.active = wantActive;
      return tx.profile.update({ where: { id }, data });
    });

    const chainModels = await resolveChainNames(parseChain(updated.chain));
    return NextResponse.json(profileToJSON(updated, chainModels));
  } catch (e) {
    if (e instanceof Error && e.message === "DUPE_NAME") {
      return NextResponse.json(
        { error: "Profile name already exists" },
        { status: 409 },
      );
    }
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
    const existing = await db.profile.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const total = await db.profile.count();
    if (total <= 1) {
      return NextResponse.json(
        { error: "Cannot delete the last remaining profile" },
        { status: 400 },
      );
    }
    await db.profile.delete({ where: { id } });
    return NextResponse.json({ ok: true, id });
  } catch (e) {
    return NextResponse.json(
      { error: "internal", detail: String(e) },
      { status: 500 },
    );
  }
}
