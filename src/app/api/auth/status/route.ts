import { NextResponse } from "next/server";
import { getAuthConfig, getSession } from "@/lib/auth/session";

export async function GET(request: Request) {
  const config = getAuthConfig();
  const session = getSession(request);
  return NextResponse.json(
    {
      authenticated: !!session,
      username: session?.sub ?? null,
      authReady: config.ready,
      developmentDefaults: process.env.NODE_ENV !== "production",
      error: config.ready ? null : config.reason,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
