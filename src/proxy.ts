import { NextRequest, NextResponse } from "next/server";

const SESSION_COOKIE = "zrouter_session";
const DEV_SECRET = "zrouter-local-development-secret";

function base64UrlToBytes(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  const binary = atob(normalized);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function decodeBase64Url(value: string): string {
  return new TextDecoder().decode(base64UrlToBytes(value));
}

async function hasValidSession(request: NextRequest): Promise<boolean> {
  const secret = process.env.AUTH_SECRET || (process.env.NODE_ENV === "production" ? "" : DEV_SECRET);
  if (!secret) return false;

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return false;

  const [encoded, signature] = token.split(".");
  if (!encoded || !signature) return false;

  try {
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const validSignature = await crypto.subtle.verify(
      "HMAC",
      key,
      base64UrlToBytes(signature) as unknown as BufferSource,
      new TextEncoder().encode(encoded) as unknown as BufferSource,
    );
    if (!validSignature) return false;

    const payload = JSON.parse(decodeBase64Url(encoded)) as { sub?: string; exp?: number };
    const username = process.env.ADMIN_USERNAME?.trim() || "admin";
    return payload.sub === username && typeof payload.exp === "number" && payload.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

export async function proxy(request: NextRequest) {
  if (await hasValidSession(request)) return NextResponse.next();

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("next", `${request.nextUrl.pathname}${request.nextUrl.search}`);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/", "/api/gateway/:path*"],
};
