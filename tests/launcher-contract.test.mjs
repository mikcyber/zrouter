import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const launcherPath = path.join(repositoryRoot, "bin", "index.js");

test("production launcher help exposes the guided local-first contract", () => {
  const output = execFileSync(process.execPath, [launcherPath, "--help"], {
    cwd: repositoryRoot,
    encoding: "utf8",
  });

  assert.match(output, /Z\.ROUTER production launcher/);
  assert.match(output, /Guided local production launcher/);
  assert.match(output, /It does not use npm run dev/);
  assert.match(output, /Native system-tray\/background mode is not included/);
});
