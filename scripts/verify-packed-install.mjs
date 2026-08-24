import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const packageArchive = process.argv[2] ? path.resolve(process.argv[2]) : "";

if (!packageArchive || !existsSync(packageArchive)) {
  throw new Error("Usage: node scripts/verify-packed-install.mjs <package.tgz>");
}

const windowsNpmCli = path.join(path.dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js");
const npmInvocation = process.platform === "win32" && existsSync(windowsNpmCli)
  ? { command: process.execPath, prefix: [windowsNpmCli] }
  : { command: "npm", prefix: [] };
const sandbox = mkdtempSync(path.join(os.tmpdir(), "zrouter-packed-install-"));
const prefix = path.join(sandbox, "prefix");
const configHome = path.join(sandbox, "config");
const stateHome = path.join(sandbox, "state");

function command(commandName, args, options = {}) {
  return execFileSync(commandName, args, {
    cwd: sandbox,
    encoding: "utf8",
    stdio: "pipe",
    shell: false,
    timeout: 600_000,
    ...options,
  });
}

async function freePort() {
  return new Promise((resolve, reject) => {
    const server = http.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close((error) => error ? reject(error) : resolve(address.port));
    });
  });
}

async function waitForGateway(port, timeout = 45_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const ready = await new Promise((resolve) => {
      let settled = false;
      const complete = (value) => {
        if (settled) return;
        settled = true;
        resolve(value);
      };
      const request = http.get(`http://127.0.0.1:${port}/api/v1/models`, (response) => {
        response.resume();
        complete((response.statusCode ?? 500) >= 200 && (response.statusCode ?? 500) < 400);
      });
      request.once("error", () => complete(false));
      request.setTimeout(2_000, () => {
        request.destroy();
        complete(false);
      });
    });
    if (ready) return;
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error(`Packed launcher did not start a healthy gateway on port ${port}.`);
}

function stop(child) {
  if (!child || child.exitCode !== null) return Promise.resolve();
  return new Promise((resolve) => {
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      resolve();
    };
    const timer = setTimeout(finish, 5_000);
    child.once("exit", () => {
      clearTimeout(timer);
      finish();
    });
    if (process.platform === "win32") {
      const killer = spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { detached: true, stdio: "ignore", windowsHide: true });
      killer.unref();
    } else {
      child.kill("SIGTERM");
    }
    child.unref();
  });
}

let server;

try {
  console.log("Installing packed package into an isolated global prefix...");
  command(npmInvocation.command, [...npmInvocation.prefix, "install", "--global", "--ignore-scripts", "--no-audit", "--fund=false", "--prefer-offline", "--prefix", prefix, packageArchive]);

  const globalModulesRoot = command(npmInvocation.command, [
    ...npmInvocation.prefix,
    "root",
    "--global",
    "--prefix",
    prefix,
  ]).trim();
  const packageRoot = path.join(globalModulesRoot, "@mikcyber", "zrouter");
  const launcher = path.join(packageRoot, "bin", "index.js");
  const runtime = path.join(packageRoot, ".next", "npm-runtime", "server.js");
  const prismaCli = path.join(packageRoot, "node_modules", "prisma", "build", "index.js");
  const installedBin = process.platform === "win32"
    ? path.join(prefix, "zrouter.cmd")
    : path.join(prefix, "bin", "zrouter");

  assert.ok(existsSync(installedBin), "Global npm installation must create the zrouter command.");
  assert.ok(existsSync(launcher), "The packed package must contain the launcher source.");
  assert.ok(existsSync(runtime), "The packed package must contain the minimal production runtime.");
  assert.ok(existsSync(prismaCli), "Global npm installation must provide the Prisma CLI required for first-time setup.");
  assert.equal(existsSync(path.join(packageRoot, ".next", "standalone")), false, "The package must not include the full standalone source tree.");

  const help = command(process.execPath, [launcher, "--help"], { cwd: packageRoot });
  assert.match(help, /Z\.ROUTER production launcher/);

  const port = await freePort();
  const environment = {
    ...process.env,
    APPDATA: configHome,
    LOCALAPPDATA: stateHome,
    XDG_CONFIG_HOME: configHome,
    XDG_STATE_HOME: stateHome,
    ZROUTER_TEST_PASSWORD: "packed-install-test-password",
  };

  console.log("Running first-time production setup from the packed launcher...");
  command(process.execPath, [launcher, "setup", "--password-env", "ZROUTER_TEST_PASSWORD", "--port", String(port)], {
    cwd: packageRoot,
    env: environment,
  });

  console.log("Starting the packed production launcher...");
  server = spawn(process.execPath, [launcher, "start"], {
    cwd: packageRoot,
    env: environment,
    stdio: "inherit",
    windowsHide: true,
  });
  console.log("Waiting for the packed launcher gateway readiness check...");
  await waitForGateway(port);
  console.log("Packed launcher health check passed; stopping the test server...");
  await stop(server);

  console.log("Packed global install and production launcher validation passed.");
} finally {
  await stop(server);
  rmSync(sandbox, { recursive: true, force: true });
}
