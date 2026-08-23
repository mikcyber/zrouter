import { NextResponse } from "next/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const REPOSITORY_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

interface ReleasePayload {
  tag_name?: string;
  html_url?: string;
  name?: string | null;
  body?: string | null;
  published_at?: string | null;
  prerelease?: boolean;
  draft?: boolean;
}

interface UpdateStatus {
  ok: true;
  repository?: string;
  currentVersion: string;
  latestVersion?: string;
  updateAvailable: boolean;
  releaseUrl?: string;
  releaseName?: string;
  publishedAt?: string;
  releaseNotes?: string;
  checkedAt: string;
  error?: string;
}

let cachedStatus: UpdateStatus | null = null;
let cacheExpiresAt = 0;

function getCurrentVersion(): string {
  try {
    const packageJson = JSON.parse(readFileSync(join(process.cwd(), "package.json"), "utf8")) as { version?: unknown };
    return typeof packageJson.version === "string" ? packageJson.version : "0.0.0";
  } catch {
    return process.env.npm_package_version || "0.0.0";
  }
}

function parseVersion(input: string): { numbers: number[]; prerelease: string | null } | null {
  const match = input.trim().replace(/^v/i, "").match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/);
  if (!match) return null;
  return { numbers: [Number(match[1]), Number(match[2]), Number(match[3])], prerelease: match[4] ?? null };
}

/** Returns positive when candidate is newer than current. */
export function compareVersions(current: string, candidate: string): number | null {
  const left = parseVersion(current);
  const right = parseVersion(candidate);
  if (!left || !right) return null;
  for (let index = 0; index < left.numbers.length; index += 1) {
    if (right.numbers[index] !== left.numbers[index]) return right.numbers[index] > left.numbers[index] ? 1 : -1;
  }
  if (left.prerelease === right.prerelease) return 0;
  if (!right.prerelease) return 1;
  if (!left.prerelease) return -1;
  return right.prerelease.localeCompare(left.prerelease);
}

function configuredRepository(): string | null {
  const configured = process.env.UPDATE_REPOSITORY?.trim();
  return configured && REPOSITORY_PATTERN.test(configured) ? configured : null;
}

function githubHeaders(): HeadersInit {
  const headers: HeadersInit = {
    Accept: "application/vnd.github+json",
    "User-Agent": "zrouter-update-checker",
    "X-GitHub-Api-Version": "2026-03-10",
  };
  const token = process.env.GITHUB_TOKEN?.trim();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

async function fetchUpdateStatus(): Promise<UpdateStatus> {
  const repository = configuredRepository();
  const currentVersion = getCurrentVersion();
  const checkedAt = new Date().toISOString();

  if (!repository) {
    return { ok: true, currentVersion, updateAvailable: false, checkedAt, error: "Update checks are not configured. Set UPDATE_REPOSITORY to owner/repository." };
  }

  if (process.env.UPDATE_CHECK_ENABLED?.trim().toLowerCase() === "false") {
    return { ok: true, repository, currentVersion, updateAvailable: false, checkedAt, error: "Update checks are disabled by configuration." };
  }

  try {
    const response = await fetch(`https://api.github.com/repos/${repository}/releases/latest`, {
      headers: githubHeaders(),
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });

    if (response.status === 404) {
      return { ok: true, repository, currentVersion, updateAvailable: false, checkedAt, error: "No published GitHub release was found." };
    }
    if (!response.ok) {
      return { ok: true, repository, currentVersion, updateAvailable: false, checkedAt, error: `GitHub release check failed (${response.status}).` };
    }

    const release = await response.json() as ReleasePayload;
    const latestVersion = release.tag_name?.replace(/^v/i, "");
    if (!latestVersion || release.draft || release.prerelease) {
      return { ok: true, repository, currentVersion, updateAvailable: false, checkedAt, error: "The latest release does not provide a stable semantic version tag." };
    }

    const comparison = compareVersions(currentVersion, latestVersion);
    return {
      ok: true,
      repository,
      currentVersion,
      latestVersion,
      updateAvailable: comparison === 1,
      releaseUrl: release.html_url,
      releaseName: release.name?.slice(0, 160) || `v${latestVersion}`,
      publishedAt: release.published_at || undefined,
      releaseNotes: release.body?.slice(0, 4_000) || undefined,
      checkedAt,
      ...(comparison === null ? { error: "Version comparison was skipped because one version is not semantic." } : {}),
    };
  } catch (error: any) {
    const message = error?.name === "TimeoutError" ? "GitHub release check timed out." : "GitHub release check is unavailable.";
    return { ok: true, repository, currentVersion, updateAvailable: false, checkedAt, error: message };
  }
}

export async function GET(request: Request) {
  const force = new URL(request.url).searchParams.get("force") === "1";
  const now = Date.now();
  if (!force && cachedStatus && now < cacheExpiresAt) return NextResponse.json({ ...cachedStatus, cached: true });
  const status = await fetchUpdateStatus();
  cachedStatus = status;
  cacheExpiresAt = now + CACHE_TTL_MS;
  return NextResponse.json({ ...status, cached: false });
}
