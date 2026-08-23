// Z.ROUTER — /api/gateway/profiles
// GET: list profiles (chain parsed + resolved model names).
// POST: create profile; if active=true, deactivate others in a transaction.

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

export async function GET() {
  try {
    await ensureSeeded();
    const profiles = await db.profile.findMany({ orderBy: { createdAt: "asc" } });
    const out: ReturnType<typeof profileToJSON>[] = [];
    for (const p of profiles) {
      const chainModels = await resolveChainNames(parseChain(p.chain));
      out.push(profileToJSON(p, chainModels));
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
    const description = b.description;
    const mode = b.mode;
    const chain = b.chain;
    const active = b.active;

    if (typeof name !== "string" || !name.trim()) {
      return NextResponse.json({ error: "name required" }, { status: 400 });
    }
    if (mode !== undefined && !isProfileMode(mode)) {
      return NextResponse.json(
        { error: "mode must be one of: " + VALID_MODES.join(", ") },
        { status: 400 },
      );
    }
    let chainIds: string[] = [];
    if (chain !== undefined) {
      if (!Array.isArray(chain) || !chain.every((x) => typeof x === "string")) {
        return NextResponse.json(
          { error: "chain must be array of modelDef ids (strings)" },
          { status: 400 },
        );
      }
      chainIds = chain as string[];
    }

    const trimmedName = name.trim();
    const dupe = await db.profile.findUnique({ where: { name: trimmedName } });
    if (dupe) {
      return NextResponse.json(
        { error: "Profile name already exists" },
        { status: 409 },
      );
    }

    const wantActive = typeof active === "boolean" ? active : false;
    const created = await db.$transaction(async (tx) => {
      if (wantActive) {
        await tx.profile.updateMany({
          where: { active: true },
          data: { active: false },
        });
      }
      return tx.profile.create({
        data: {
          name: trimmedName,
          description: typeof description === "string" ? description : "",
          mode: isProfileMode(mode) ? mode : "balanced",
          chain: JSON.stringify(chainIds),
          active: wantActive,
        },
      });
    });

    const chainModels = await resolveChainNames(chainIds);
    return NextResponse.json(profileToJSON(created, chainModels), { status: 201 });
  } catch (e) {
    return NextResponse.json(
      { error: "internal", detail: String(e) },
      { status: 500 },
    );
  }
}
