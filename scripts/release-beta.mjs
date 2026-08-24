#!/usr/bin/env node
/**
 * Prepares a Z.ROUTER npm beta release.
 *
 * It intentionally never runs `npm publish`. A protected GitHub Actions
 * workflow triggered by the pushed vX.Y.Z-beta.N tag owns publication via npm
 * Trusted Publishing. This script stops before any remote mutation unless the
 * operator explicitly confirms the tag push.
 *
 * Usage:
 *   npm run release:beta -- --version 0.3.0-beta.1 --dry-run
 *   npm run release:beta -- --version 0.3.0-beta.1
 *   npm run release:beta -- --version 0.3.0-beta.1 --yes
 */

import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const packagePath = path.join(root, "package.json");
const licensePath = path.join(root, "LICENSE");
const cliPath = path.join(root, "bin", "index.js");
const workflowPath = path.join(root, ".github", "workflows", "publish-npm.yml");
const betaPattern = /^\d+\.\d+\.\d+-beta\.\d+$/;

function usage() {
  console.log(["", "Z.ROUTER beta release preparation", "", "Usage:", "  npm run release:beta -- --version X.Y.Z-beta.N [--dry-run] [--yes]", "", "Examples:", "  npm run release:beta -- --version 0.3.0-beta.1 --dry-run", "  npm run release:beta -- --version 0.3.0-beta.1", "", "The package.json version must already equal the requested version.", "The actual npm publish happens only in the protected GitHub Actions tag workflow.", ""].join("\n"));
}

function fail(message) {
  throw new Error(message);
}

function command(command, args, { allowFailure = false, capture = false } = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    stdio: capture ? "pipe" : "inherit",
    shell: false,
  });
  if (result.error) fail("Could not run " + command + ": " + result.error.message);
  if (result.status !== 0 && !allowFailure) {
    const detail = capture ? "\n" + (result.stderr || result.stdout || "") : "";
    fail(command + " " + args.join(" ") + " failed with exit code " + result.status + "." + detail);
  }
  return result;
}

function outputOf(commandName, args) {
  const result = command(commandName, args, { capture: true });
  return (result.stdout || "").trim();
}

function parseArguments(argv) {
  const flags = new Map();
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith("--")) fail("Unknown positional argument: " + token);
    if (token === "--help" || token === "--dry-run" || token === "--yes") {
      flags.set(token.slice(2), true);
      continue;
    }
    if (token.startsWith("--version=")) {
      flags.set("version", token.slice("--version=".length));
      continue;
    }
    if (token === "--version") {
      const version = argv[index + 1];
      if (!version || version.startsWith("--")) fail("--version requires a value.");
      flags.set("version", version);
      index += 1;
      continue;
    }
    fail("Unknown flag: " + token);
  }
  return flags;
}

function readPackage() {
  if (!existsSync(packagePath)) fail("package.json is missing.");
  try {
    return JSON.parse(readFileSync(packagePath, "utf8"));
  } catch (error) {
    fail("package.json is invalid: " + error.message);
  }
}

function checkCleanWorktree() {
  const status = outputOf("git", ["status", "--porcelain=v1"]);
  if (status) fail("Git worktree is not clean. Commit or stash all changes before creating a release tag.");
}

function checkGitReleaseState(tag) {
  command("git", ["rev-parse", "--is-inside-work-tree"]);
  const remote = outputOf("git", ["remote", "get-url", "origin"]);
  if (!remote) fail("Git remote 'origin' is not configured.");
  const branch = outputOf("git", ["branch", "--show-current"]);
  if (!branch) fail("Release tags must be created from a named branch, not a detached HEAD.");
  const ref = "refs/tags/" + tag;
  const localTag = command("git", ["rev-parse", "-q", "--verify", ref], { allowFailure: true, capture: true });
  if (localTag.status === 0) fail("Tag " + tag + " already exists locally.");
  const remoteTag = command("git", ["ls-remote", "--exit-code", "--tags", "origin", ref], { allowFailure: true, capture: true });
  if (remoteTag.status === 0) fail("Tag " + tag + " already exists on origin.");
  return { remote, branch };
}

function checkPackageMetadata(pkg, requestedVersion) {
  if (pkg.private === true) fail("package.json still has private:true. Do not remove this until LICENSE, files allowlist, and tarball tests are ready.");
  if (typeof pkg.name !== "string" || !pkg.name.startsWith("@")) fail("Use an owner-controlled scoped npm package name, for example @owner/zrouter. The unscoped zrouter name is unavailable.");
  if (pkg.version !== requestedVersion) fail("package.json version (" + pkg.version + ") does not match --version (" + requestedVersion + ").");
  if (typeof pkg.license !== "string" || !pkg.license || pkg.license === "UNLICENSED") fail("A valid SPDX license field is required before publishing.");
  if (!existsSync(licensePath)) fail("LICENSE file is required before publishing.");
  if (!pkg.bin || !pkg.bin.zrouter) fail("package.json must expose the zrouter bin command.");
  if (!existsSync(cliPath)) fail("bin/index.js is missing.");
  if (!Array.isArray(pkg.files) || pkg.files.length === 0) fail("A package files allowlist is required before publishing.");
  if (!pkg.repository?.url || !pkg.bugs?.url || !pkg.homepage) fail("repository, bugs, and homepage metadata must be configured before publishing.");
  if (!existsSync(workflowPath)) fail("Expected protected publish workflow at " + path.relative(root, workflowPath) + ".");
}

function checkNode() {
  const [major, minor] = process.versions.node.split(".").map(Number);
  if (major < 20 || (major === 20 && minor < 9)) fail("Node.js >=20.9.0 is required; found " + process.versions.node + ".");
}

function runQualityGate() {
  console.log("\nRunning release quality gate...");
  command("npm", ["ci"]);
  command("npm", ["run", "db:generate"]);
  command("npm", ["run", "lint"]);
  command("npx", ["tsc", "--noEmit"]);
  command("npm", ["run", "package:prepare"]);
  command("npm", ["pack", "--prefix", "dist/npm", "--dry-run", "--ignore-scripts"]);
}

async function confirmPush({ tag, remote, branch }) {
  if (!input.isTTY || !output.isTTY) fail("Interactive confirmation requires a terminal. Use --yes only after reviewing the exact tag and remote.");
  const readline = createInterface({ input, output });
  try {
    const response = await readline.question("\nReady to create and push " + tag + " from " + branch + " to " + remote + ". Type the exact tag to continue: ");
    return response.trim() === tag;
  } finally {
    readline.close();
  }
}

async function main() {
  const flags = parseArguments(process.argv.slice(2));
  if (flags.get("help")) return usage();
  const version = flags.get("version");
  if (typeof version !== "string" || !betaPattern.test(version)) {
    usage();
    fail("--version must use exactly X.Y.Z-beta.N, for example 0.3.0-beta.1.");
  }

  const dryRun = flags.get("dry-run") === true;
  const yes = flags.get("yes") === true;
  const tag = "v" + version;
  checkNode();
  const pkg = readPackage();
  checkPackageMetadata(pkg, version);
  checkCleanWorktree();
  const release = checkGitReleaseState(tag);
  runQualityGate();

  console.log("\nPreflight passed for " + pkg.name + "@" + version + ".");
  console.log("Tag to create: " + tag);
  console.log("Remote:        " + release.remote);
  console.log("Branch:        " + release.branch);
  console.log("npm publication is delegated to .github/workflows/publish-npm.yml after this tag is pushed.");

  if (dryRun) {
    console.log("\nDry run complete. No Git tag, push, or npm publication was performed.");
    return;
  }

  const confirmed = yes || await confirmPush({ tag, ...release });
  if (!confirmed) fail("Release cancelled. No Git tag or remote change was made.");

  command("git", ["tag", "-a", tag, "-m", "Z.ROUTER " + version + " beta release"]);
  try {
    command("git", ["push", "origin", tag]);
  } catch (error) {
    console.error("\nTag " + tag + " was created locally but could not be pushed. Inspect the remote error, then run: git push origin " + tag);
    throw error;
  }

  console.log("\nTag " + tag + " pushed. Monitor the protected GitHub Actions publish workflow and approve the npm-production environment when prompted.");
}

main().catch((error) => {
  console.error("\nRelease aborted: " + error.message);
  process.exitCode = 1;
});
