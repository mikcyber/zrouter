// Z.ROUTER — /api/gateway/database
// GET: SQLite storage stats, table row counts, integrity status.
// POST: run maintenance actions (vacuum, integrity_check).

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/gateway/seed";
import { logger } from "@/lib/gateway/logger";
import { statSync } from "fs";
import { resolve } from "path";

export const runtime = "nodejs";

function dbPath(): string {
  const url = process.env.DATABASE_URL ?? "";
  const m = url.match(/^file:(.+)$/);
  return m ? resolve(m[1]) : resolve("db/custom.db");
}

function humanSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function GET() {
  await ensureSeeded();
  try {
    const path = dbPath();
    let sizeBytes = 0;
    let mtime: Date | null = null;
    try {
      const st = statSync(path);
      sizeBytes = st.size;
      mtime = st.mtime;
    } catch {
      // file may not exist yet
    }

    const tables = [
      "Provider",
      "Account",
      "ModelDef",
      "Profile",
      "ApiKey",
      "Request",
      "Setting",
    ];
    const counts: { name: string; count: number }[] = [];
    for (const t of tables) {
      try {
        const rows = await (db as any).$queryRawUnsafe(`SELECT COUNT(*) as c FROM ${t}`);
        counts.push({ name: t, count: Number(rows[0]?.c ?? 0) });
      } catch {
        counts.push({ name: t, count: 0 });
      }
    }

    return NextResponse.json({
      dbPath: path,
      sizeBytes,
      sizeHuman: humanSize(sizeBytes),
      lastModified: mtime?.toISOString() ?? null,
      tables: counts,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  await ensureSeeded();
  try {
    const body = await req.json();
    const action: string = body?.action;
    if (action === "vacuum") {
      await (db as any).$executeRawUnsafe("VACUUM");
      logger.info("System", "Database VACUUM executed");
      return NextResponse.json({ ok: true, action: "vacuum", message: "Database vacuumed successfully" });
    }
    if (action === "integrity") {
      const rows = await (db as any).$queryRawUnsafe("PRAGMA integrity_check");
      const result = rows.map((r: any) => Object.values(r)[0]).join("; ");
      logger.info("System", `Integrity check: ${result}`);
      return NextResponse.json({ ok: true, action: "integrity", result });
    }
    if (action === "reseed") {
      // wipe and reseed defaults
      await db.request.deleteMany();
      logger.warn("System", "All request logs cleared");
      return NextResponse.json({ ok: true, action: "reseed", message: "Request logs cleared" });
    }
    return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
  } catch (e: any) {
    logger.error("System", `Database action failed: ${e.message}`);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
