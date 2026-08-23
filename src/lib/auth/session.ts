import { createHmac, timingSafeEqual } from "crypto";
import { readCliAuthConfig } from "./cli-config";

export const SESSION_COOKIE = "zrouter_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 8;

const DEV_SECRET = "zrouter-local-development-secret";
const DEV_PASSWORD = "123456";

type SessionPayload = {
  sub: string;
  iat: number;
  exp: number;
};

export function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

export function getAuthConfig(): {
  ready: boolean;
  username: string;
  password: string | null;
  secret: string | null;
  reason?: string;
} {
  const production = isProduction();
  const cliConfig = readCliAuthConfig();
  const username = cliConfig?.adminUsername?.trim() || process.env.ADMIN_USERNAME?.trim() || "admin";
  const configuredPassword = cliConfig?.initialPassword?.trim() || process.env.INITIAL_PASSWORD?.trim() || "";
  const secret = cliConfig?.authSecret?.trim() || process.env.AUTH_SECRET?.trim() || (production ? null : DEV_SECRET);
  const temporaryDefaultAllowed = cliConfig?.firstRunDefaultPassword === true && process.env.ZROUTER_FIRST_RUN_DEFAULT === "true";

  if (!production) {
    return {
      ready: true,
      username,
      password: configuredPassword || DEV_PASSWORD,
      secret,
    };
  }

  if (!secret) {
    return {
      ready: false,
      username,
      password: null,
      secret: null,
      reason: "AUTH_SECRET must be configured in production.",
    };
  }

  if (!configuredPassword || (configuredPassword === DEV_PASSWORD && !temporaryDefaultAllowed)) {
    return {
      ready: false,
      username,
      password: null,
      secret,
      reason: "INITIAL_PASSWORD must be set to a non-default value in production.",
    };
  }

  if (configuredPassword === DEV_PASSWORD && temporaryDefaultAllowed) {
    return { ready: true, username, password: configuredPassword, secret };
  }

  if (configuredPassword.length < 12) {
    return {
      ready: false,
      username,
      password: null,
      secret,
      reason: "INITIAL_PASSWORD must contain at least 12 characters in production.",
    };
  }

  return {
    ready: true,
    username,
    password: configuredPassword,
    secret,
  };
}

function encode(value: string): string {
  return Buffer.from(value, "utf8").toString("base64url");
}

function decode(value: string): string {
  return Buffer.from(value, "base64url").toString("utf8");
}

function sign(value: string, secret: string): string {
  return createHmac("sha256", secret).update(value).digest("base64url");
}

export function createSessionToken(username: string): string | null {
  const config = getAuthConfig();
  if (!config.ready || !config.secret) return null;

  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    sub: username,
    iat: now,
    exp: now + SESSION_MAX_AGE_SECONDS,
  };
  const encoded = encode(JSON.stringify(payload));
  return `${encoded}.${sign(encoded, config.secret)}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const config = getAuthConfig();
  if (!config.secret) return null;

  const [encoded, signature] = token.split(".");
  if (!encoded || !signature) return null;

  const expected = sign(encoded, config.secret);
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (actualBuffer.length !== expectedBuffer.length || !timingSafeEqual(actualBuffer, expectedBuffer)) {
    return null;
  }

  try {
    const payload = JSON.parse(decode(encoded)) as SessionPayload;
    if (payload.sub !== config.username || payload.exp <= Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function getCookieValue(request: Request, name: string): string | undefined {
  const cookieHeader = request.headers.get("cookie") ?? "";
  const prefix = `${name}=`;
  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) return decodeURIComponent(trimmed.slice(prefix.length));
  }
  return undefined;
}

export function getSession(request: Request): SessionPayload | null {
  return verifySessionToken(getCookieValue(request, SESSION_COOKIE));
}
