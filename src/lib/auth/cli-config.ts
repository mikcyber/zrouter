import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { chmod, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

export type CliAuthConfig = {
  version: number;
  adminUsername: string;
  initialPassword: string;
  firstRunDefaultPassword?: boolean;
  authSecret: string;
  [key: string]: unknown;
};

function configPath(): string | null {
  const directory = process.env.ZROUTER_CONFIG_DIR?.trim();
  return directory ? join(directory, "config.json") : null;
}

export function readCliAuthConfig(): CliAuthConfig | null {
  const file = configPath();
  if (!file || !existsSync(file)) return null;
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8")) as CliAuthConfig;
    if (!parsed || typeof parsed.adminUsername !== "string" || typeof parsed.initialPassword !== "string" || typeof parsed.authSecret !== "string") return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function changeCliAdminPassword(currentPassword: string, nextPassword: string) {
  const file = configPath();
  const config = readCliAuthConfig();
  if (!file || !config) throw new Error("Password changes from Settings are available for CLI-managed installations only.");
  if (currentPassword !== config.initialPassword) throw new Error("Current password is incorrect.");
  if (nextPassword.length < 12 || nextPassword === "123456") throw new Error("New password must contain at least 12 characters and cannot be the default password.");

  const updated: CliAuthConfig = { ...config, initialPassword: nextPassword, firstRunDefaultPassword: false, passwordChangedAt: new Date().toISOString() };
  const temporary = `${file}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`;
  await writeFile(temporary, `${JSON.stringify(updated, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  if (process.platform !== "win32") await chmod(temporary, 0o600);
  await rename(temporary, file);
  if (process.platform !== "win32") await chmod(file, 0o600);
  return { username: updated.adminUsername, firstRunDefaultPassword: false };
}
