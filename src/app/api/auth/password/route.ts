import { NextResponse } from "next/server";
import { changeCliAdminPassword } from "@/lib/auth/cli-config";
import { getAuthConfig, getSession } from "@/lib/auth/session";

const NO_STORE = { "Cache-Control": "no-store" };

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const session = getSession(request);
    const auth = getAuthConfig();
    if (!session || !auth.ready || session.sub !== auth.username) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401, headers: NO_STORE });
    }
    const body = await request.json() as { currentPassword?: unknown; nextPassword?: unknown };
    const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
    const nextPassword = typeof body.nextPassword === "string" ? body.nextPassword : "";
    const result = await changeCliAdminPassword(currentPassword, nextPassword);
    return NextResponse.json({ ok: true, ...result }, { headers: NO_STORE });
  } catch (error: any) {
    const message = error instanceof Error ? error.message : "Password change failed.";
    const status = /Current password|New password/.test(message) ? 400 : 500;
    return NextResponse.json({ error: message }, { status, headers: NO_STORE });
  }
}
