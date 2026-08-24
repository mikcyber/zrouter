import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function readProjectFile(relativePath) {
  return readFile(path.join(repositoryRoot, relativePath), "utf8");
}

test("public package metadata exposes the intended future CLI distribution", async () => {
  const packageJson = JSON.parse(await readProjectFile("package.json"));

  assert.equal(packageJson.name, "@mikcyber/zrouter");
  assert.equal(packageJson.private, false);
  assert.equal(packageJson.license, "MIT");
  assert.equal(packageJson.bin?.zrouter, "bin/index.js");
  assert.ok(Array.isArray(packageJson.files));
  assert.ok(packageJson.files.includes(".next/npm-runtime/"));
  assert.equal(packageJson.scripts?.["package:prepare"], "npm run build && node scripts/prepare-npm-package.mjs");
  assert.equal(packageJson.scripts?.test, "node --test");

  const packageStaging = await readProjectFile("scripts/prepare-npm-package.mjs");
  const launcher = await readProjectFile("bin/index.js");
  const releaseScript = await readProjectFile("scripts/release-beta.mjs");
  assert.match(packageStaging, /"prisma-runtime"/);
  assert.match(launcher, /path\.join\(PACKAGE_ROOT, "prisma-runtime"\)/);
  assert.match(packageJson.scripts?.["pack:dry-run"] ?? "", /npm pack \.\/dist\/npm/);
  assert.match(releaseScript, /"\.\/dist\/npm"/);
});

test("local secret and runtime-state paths remain ignored", async () => {
  const gitignore = await readProjectFile(".gitignore");

  for (const requiredPattern of [
    ".env.*",
    "!.env.example",
    "prisma/db/",
    "*.key",
    "auth_info_baileys/",
    ".npmrc",
    ".aws/",
    ".ssh/",
  ]) {
    assert.ok(gitignore.includes(requiredPattern), `Expected .gitignore to include ${requiredPattern}`);
  }
});

test("pull requests run audit and automated test gates", async () => {
  const workflow = await readProjectFile(".github/workflows/ci.yml");

  assert.match(workflow, /^\s*pull_request:/m);
  assert.match(workflow, /npm audit --audit-level=high/);
  assert.match(workflow, /npm test/);
  assert.match(workflow, /package:prepare/);
  assert.match(workflow, /npm pack \.\/dist\/npm/);
  assert.match(workflow, /verify-packed-install\.mjs/);
});

test("npm publication is tag-bound, OIDC-based, and protected before registry release", async () => {
  const workflow = await readProjectFile(".github/workflows/publish-npm.yml");
  const ownerGuide = await readProjectFile("docs/npm-release-owner.md");

  assert.match(workflow, /tags:/);
  assert.match(workflow, /- "v\*"/);
  assert.match(workflow, /id-token: write/);
  assert.match(workflow, /runs-on: ubuntu-latest/);
  assert.match(workflow, /environment: npm-production/);
  assert.match(workflow, /node-version: 24\.x/);
  assert.match(workflow, /npm ci --include=dev/);
  assert.match(workflow, /npm run db:generate/);
  assert.match(workflow, /npm run package:prepare/);
  assert.match(workflow, /GITHUB_REF_NAME#v/);
  assert.match(workflow, /npm publish \.\/dist\/npm --access public --provenance/);
  assert.match(ownerGuide, /publish-npm\.yml/);
  assert.match(ownerGuide, /npm-production/);
  assert.match(ownerGuide, /tersedia di registry npm/i);
});

test("README presents the verified global npm package as the beginner installation path", async () => {
  const readme = await readProjectFile("README.md");

  assert.match(readme, /@mikcyber\/zrouter@0\.3\.0/);
  assert.match(readme, /npm install -g @mikcyber\/zrouter/);
  assert.match(readme, /npm update -g @mikcyber\/zrouter/);
  assert.doesNotMatch(readme, /Paket global `@mikcyber\/zrouter` belum dipublikasikan/);
});
