import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";

const TRANSPORTS = new Set(["whatsapp", "telegram"]);

function canonicalPrincipal(transport: string, value: unknown): string {
  if (typeof value !== "string") throw new Error("An administrator identity is required");
  const candidate = value.trim();
  if (transport === "telegram") {
    // Telegram numeric user_id is stable; @username is only optional display metadata.
    if (!/^\d{5,20}$/.test(candidate)) throw new Error("Telegram administrator identity must be a numeric user ID, not a username");
    return candidate;
  }
  // Accept the canonical Baileys JID or an E.164-like number that a future pairing flow will normalize.
  if (!/^\d{5,20}(?:@(s\.whatsapp\.net|lid))?$/.test(candidate)) throw new Error("WhatsApp administrator identity must be a number or canonical JID");
  return candidate.includes("@") ? candidate : `${candidate}@s.whatsapp.net`;
}

export async function GET() {
  try {
    const admins = await db.botAdmin.findMany({
      include: { projectAccess: { include: { project: { select: { id: true, name: true, workspaceRelativePath: true } } } } },
      orderBy: [{ transport: "asc" }, { createdAt: "asc" }],
    });
    return NextResponse.json({ ok: true, admins });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const transport = typeof body?.transport === "string" ? body.transport.trim().toLowerCase() : "";
    if (!TRANSPORTS.has(transport)) throw new Error("Transport must be whatsapp or telegram");
    const principalId = canonicalPrincipal(transport, body?.principalId);
    const username = typeof body?.username === "string" ? body.username.trim().replace(/^@/, "").slice(0, 64) : "";
    const displayName = typeof body?.displayName === "string" ? body.displayName.trim().slice(0, 120) : "";
    const requestedProjects = Array.isArray(body?.projectIds) ? body.projectIds.filter((id: unknown) => typeof id === "string" && id.length <= 64) : [];

    const admin = await db.$transaction(async (tx) => {
      const result = await tx.botAdmin.upsert({
        where: { transport_principalId: { transport, principalId } },
        update: { displayName, username, role: "admin", state: "paired", pairingHash: "", pairingExpiresAt: null },
        create: { transport, principalId, displayName, username, role: "admin", state: "paired" },
      });
      if (requestedProjects.length > 0) {
        const projects = await tx.vibeProject.findMany({ where: { id: { in: requestedProjects } }, select: { id: true } });
        await tx.botAdminProject.deleteMany({ where: { botAdminId: result.id } });
        if (projects.length > 0) await tx.botAdminProject.createMany({ data: projects.map((project) => ({ botAdminId: result.id, projectId: project.id })) });
      }
      return result;
    });
    return NextResponse.json({ ok: true, admin });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const body = await req.json();
    if (typeof body?.id !== "string") throw new Error("Administrator ID is required");
    const admin = await db.botAdmin.update({ where: { id: body.id }, data: { state: "revoked", pairingHash: "", pairingExpiresAt: null } });
    return NextResponse.json({ ok: true, admin });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }
}
