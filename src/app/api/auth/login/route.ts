import { NextResponse } from "next/server";
import { getClientIp, checkLoginLock, recordLoginFailure, recordLoginSuccess } from "@/lib/auth/login-limiter";
import { createSessionToken, getAuthConfig, SESSION_COOKIE, SESSION_MAX_AGE_SECONDS } from "@/lib/auth/session";

const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const lock = checkLoginLock(ip);
  if (lock.locked) {
    return NextResponse.json(
      { error: "Too many failed login attempts. Please try again later.", retryAfter: lock.retryAfter },
      { status: 429, headers: { ...NO_STORE, "Retry-After": String(lock.retryAfter) } },
    );
  }

  const config = getAuthConfig();
  if (!config.ready || !config.password || !config.secret) {
    return NextResponse.json({ error: config.reason ?? "Authentication is not configured." }, { status: 503, headers: NO_STORE });
  }

  let body: { username?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400, headers: NO_STORE });
  }

  const username = typeof body.username === "string" ? body.username.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const valid = username === config.username && password === config.password;

  if (!valid) {
    const result = recordLoginFailure(ip);
    if (result.locked) {
      return NextResponse.json(
        { error: "Too many failed login attempts. Please try again later.", retryAfter: result.retryAfter },
        { status: 429, headers: { ...NO_STORE, "Retry-After": String(result.retryAfter) } },
      );
    }
    return NextResponse.json({ error: "Invalid username or password.", remaining: result.remaining }, { status: 401, headers: NO_STORE });
  }

  const token = createSessionToken(config.username);
  if (!token) return NextResponse.json({ error: "Unable to create a session." }, { status: 503, headers: NO_STORE });

  recordLoginSuccess(ip);
  const response = NextResponse.json({ success: true }, { headers: NO_STORE });
  response.cookies.set({
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  return response;
}
