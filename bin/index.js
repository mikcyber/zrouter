#!/usr/bin/env node
/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS keeps this global npm bin executable compatible with the current package type. */
/*
 * Z.ROUTER production terminal launcher.
 *
 * `zrouter` is a beginner-facing local launcher. It configures a loopback-only
 * production install, prepares the standalone runtime when running from source,
 * then offers controls for the Web UI and the launcher-managed server.
 */

const crypto = require("node:crypto");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const http = require("node:http");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const readline = require("node:readline");
const { spawn } = require("node:child_process");

const PACKAGE_ROOT = path.resolve(__dirname, "..");
const MIN_NODE = [20, 9, 0];
const DEFAULT_PORT = 20128;
const CONFIG_VERSION = 1;
const DEFAULT_ADMIN_USERNAME = "admin";
const DEFAULT_ADMIN_PASSWORD = "123456";
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);
const GATEWAY_READY_TIMEOUT_MS = 45_000;

let launcherServer = null;

function fail(message, code = 1) {
  console.error(`\nZ.ROUTER: ${message}`);
  process.exitCode = code;
}

function parseVersion(version) {
  return version.replace(/^v/, "").split(".").map((part) => Number.parseInt(part, 10) || 0);
}

function ensureNodeVersion() {
  const current = parseVersion(process.versions.node);
  for (let index = 0; index < MIN_NODE.length; index += 1) {
    if (current[index] > MIN_NODE[index]) return;
    if (current[index] < MIN_NODE[index]) throw new Error(`Node.js >= ${MIN_NODE.join(".")} is required; found ${process.versions.node}.`);
  }
}

function pathsForCurrentUser() {
  if (process.platform === "win32") {
    const configDir = path.join(process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"), "ZROUTER");
    const dataDir = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "ZROUTER");
    return { configDir, dataDir, configFile: path.join(configDir, "config.json"), logFile: path.join(dataDir, "zrouter.log") };
  }
  const configDir = path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), "zrouter");
  const dataDir = path.join(process.env.XDG_STATE_HOME || path.join(os.homedir(), ".local", "state"), "zrouter");
  return { configDir, dataDir, configFile: path.join(configDir, "config.json"), logFile: path.join(dataDir, "zrouter.log") };
}

function fileDatabaseUrl(filePath) {
  return `file:${filePath.replaceAll("\\", "/")}`;
}

function parseArgs(values) {
  const flags = new Map();
  const positionals = [];
  for (let index = 0; index < values.length; index += 1) {
    const token = values[index];
    if (!token.startsWith("--")) {
      positionals.push(token);
      continue;
    }
    const equals = token.indexOf("=");
    if (equals > 2) {
      flags.set(token.slice(2, equals), token.slice(equals + 1));
      continue;
    }
    const name = token.slice(2);
    const next = values[index + 1];
    if (next && !next.startsWith("--")) {
      flags.set(name, next);
      index += 1;
    } else {
      flags.set(name, true);
    }
  }
  return { flags, positionals };
}

function flagText(flags, name, fallback = "") {
  const value = flags.get(name);
  if (typeof value === "string" && value.trim()) return value.trim();
  return fallback;
}

function parsePort(value) {
  const port = Number.parseInt(String(value), 10);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Port must be an integer between 1 and 65535.");
  return port;
}

async function ensurePrivateDirectory(directory) {
  await fsp.mkdir(directory, { recursive: true, mode: 0o700 });
  if (process.platform !== "win32") await fsp.chmod(directory, 0o700);
}

async function writePrivateJson(filePath, value) {
  const temporary = `${filePath}.${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp`;
  await fsp.writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  if (process.platform !== "win32") await fsp.chmod(temporary, 0o600);
  await fsp.rename(temporary, filePath);
  if (process.platform !== "win32") await fsp.chmod(filePath, 0o600);
}

async function readConfig() {
  const locations = pathsForCurrentUser();
  let config;
  try {
    config = JSON.parse(await fsp.readFile(locations.configFile, "utf8"));
  } catch (error) {
    if (error && error.code === "ENOENT") throw new Error("Z.ROUTER has not been configured. Run `zrouter setup` first.");
    throw new Error(`Cannot read configuration: ${error.message}`);
  }
  if (!config || config.version !== CONFIG_VERSION || typeof config.databaseUrl !== "string" || typeof config.authSecret !== "string" || typeof config.initialPassword !== "string") {
    throw new Error("Z.ROUTER configuration is invalid. Run `zrouter setup --force` to recreate it.");
  }
  return { ...locations, config };
}

function secureRandomText(bytes = 32) {
  return crypto.randomBytes(bytes).toString("base64url");
}

function ask(question) {
  const interface_ = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => interface_.question(question, (answer) => { interface_.close(); resolve(answer.trim()); }));
}

function validateUsername(username) {
  if (!/^[A-Za-z0-9_.-]{3,64}$/.test(username)) throw new Error("Admin username must be 3-64 letters, numbers, dots, dashes, or underscores.");
  return username;
}

function validatePassword(password, { allowDefault = false } = {}) {
  if (allowDefault && password === DEFAULT_ADMIN_PASSWORD) return password;
  if (password.length < 12 || password === DEFAULT_ADMIN_PASSWORD) throw new Error("Admin password must contain at least 12 characters and must not use the default password.");
  return password;
}

function executable(relative) {
  const target = path.join(PACKAGE_ROOT, relative);
  if (!fs.existsSync(target)) throw new Error(`Required application runtime is missing: ${target}. Run \`npm ci\` from the Z.ROUTER folder, then run the launcher again.`);
  return target;
}

async function portIsAvailable(host, port) {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", (error) => error.code === "EADDRINUSE" ? resolve(false) : reject(error));
    server.once("listening", () => server.close((error) => error ? reject(error) : resolve(true)));
    server.listen({ host, port, exclusive: true });
  });
}

function runNode(arguments_, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, arguments_, { cwd: PACKAGE_ROOT, env: options.env || process.env, stdio: options.stdio || "inherit", windowsHide: false, shell: false });
    child.once("error", reject);
    child.once("exit", (code, signal) => resolve({ code: code ?? 1, signal }));
  });
}

function appEnvironment(config, locations, overrides = {}) {
  return {
    ...process.env,
    NODE_ENV: "production",
    DATABASE_URL: config.databaseUrl,
    PORT: String(overrides.port ?? config.port),
    HOSTNAME: overrides.host ?? config.host,
    ADMIN_USERNAME: config.adminUsername,
    INITIAL_PASSWORD: config.initialPassword,
    AUTH_SECRET: config.authSecret,
    ZROUTER_FIRST_RUN_DEFAULT: config.firstRunDefaultPassword ? "true" : "false",
    ZROUTER_CONFIG_DIR: locations.configDir,
    ZROUTER_DATA_DIR: locations.dataDir,
  };
}

function localUrl(host, port) {
  const renderedHost = host === "::1" ? "[::1]" : host === "localhost" ? "localhost" : host;
  return `http://${renderedHost}:${port}`;
}

function gatewayHealthUrl(host, port) {
  return `${localUrl(host, port)}/api/v1/models`;
}

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function isGatewayReady(host, port) {
  return new Promise((resolve) => {
    let settled = false;
    const complete = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const request = http.get(gatewayHealthUrl(host, port), (response) => {
      response.resume();
      complete((response.statusCode ?? 500) >= 200 && (response.statusCode ?? 500) < 400);
    });
    request.once("error", () => complete(false));
    request.setTimeout(2_000, () => {
      request.destroy();
      complete(false);
    });
  });
}

async function waitForGateway(host, port, timeout = GATEWAY_READY_TIMEOUT_MS) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await isGatewayReady(host, port)) return true;
    await sleep(500);
  }
  return false;
}

function openBrowser(url) {
  if (process.env.ZROUTER_DISABLE_BROWSER === "true") {
    console.log(`\nBrowser opening is disabled. Open this address manually: ${url}`);
    return;
  }
  const command = process.platform === "win32"
    ? { file: "cmd", args: ["/c", "start", "", url] }
    : process.platform === "darwin"
      ? { file: "open", args: [url] }
      : { file: "xdg-open", args: [url] };
  const child = spawn(command.file, command.args, { detached: true, stdio: "ignore", windowsHide: true, shell: false });
  child.on("error", () => {
    console.log(`\nOpen this address in a browser: ${url}`);
  });
  child.unref();
}

function restorePackedPrismaExternals(packedRuntime) {
  const externalRoot = path.join(packedRuntime, ".next", "node_modules", "@prisma");
  if (!fs.existsSync(externalRoot)) return;

  const destinationRoot = path.join(PACKAGE_ROOT, "node_modules", "@prisma");
  for (const name of fs.readdirSync(externalRoot)) {
    if (!name.startsWith("client-")) continue;
    const source = path.join(externalRoot, name);
    const destination = path.join(destinationRoot, name);
    if (!fs.existsSync(source) || fs.existsSync(destination)) continue;
    fs.mkdirSync(destinationRoot, { recursive: true });
    fs.cpSync(source, destination, { recursive: true, force: true });
  }
}

async function ensureStandaloneRuntime() {
  const packedRuntime = path.join(PACKAGE_ROOT, ".next", "npm-runtime", "server.js");
  if (fs.existsSync(packedRuntime)) {
    restorePackedPrismaExternals(path.dirname(packedRuntime));
    return packedRuntime;
  }

  const standaloneServer = path.join(PACKAGE_ROOT, ".next", "standalone", "server.js");
  if (fs.existsSync(standaloneServer)) return standaloneServer;

  const prismaCli = executable(path.join("node_modules", "prisma", "build", "index.js"));
  const nextCli = executable(path.join("node_modules", "next", "dist", "bin", "next"));
  const copyStandalone = executable(path.join("scripts", "copy-standalone.mjs"));

  console.log("\nPreparing the Z.ROUTER production runtime. This can take a few minutes on the first launch...");
  const generated = await runNode([prismaCli, "generate"]);
  if (generated.code !== 0) throw new Error("Prisma client generation failed. Fix the reported error, then run the launcher again.");
  const built = await runNode([nextCli, "build"]);
  if (built.code !== 0) throw new Error("Production build failed. Fix the reported error, then run the launcher again.");
  const copied = await runNode([copyStandalone]);
  if (copied.code !== 0) throw new Error("Production runtime preparation failed while copying standalone files.");
  return executable(path.join(".next", "standalone", "server.js"));
}

async function setup(flags) {
  ensureNodeVersion();
  const locations = pathsForCurrentUser();
  const force = flags.get("force") === true;
  if (fs.existsSync(locations.configFile) && !force) throw new Error(`Configuration already exists at ${locations.configFile}. Run \`zrouter\` or \`zrouter start\`.`);

  const username = validateUsername(flagText(flags, "username", DEFAULT_ADMIN_USERNAME));
  const passwordEnv = flagText(flags, "password-env");
  const password = passwordEnv ? (process.env[passwordEnv] || "") : DEFAULT_ADMIN_PASSWORD;
  const firstRunDefaultPassword = password === DEFAULT_ADMIN_PASSWORD;
  validatePassword(password, { allowDefault: firstRunDefaultPassword });

  const port = parsePort(flagText(flags, "port", String(DEFAULT_PORT)));
  const host = flagText(flags, "host", "127.0.0.1");
  if (!LOOPBACK_HOSTS.has(host) && firstRunDefaultPassword) {
    throw new Error("The default admin password may only be used on loopback. Change it from Settings before enabling network access.");
  }
  if (!LOOPBACK_HOSTS.has(host) && flags.get("allow-network") !== true) {
    throw new Error("Refusing a non-loopback host by default. Add --allow-network only after configuring production credentials and a firewall/reverse proxy.");
  }
  if (!await portIsAvailable(host, port)) throw new Error(`Port ${port} is already in use on ${host}. Choose another port with --port.`);

  await ensurePrivateDirectory(locations.configDir);
  await ensurePrivateDirectory(locations.dataDir);
  const databasePath = path.join(locations.dataDir, "zrouter.db");
  const config = {
    version: CONFIG_VERSION,
    installedAt: new Date().toISOString(),
    adminUsername: username,
    initialPassword: password,
    firstRunDefaultPassword,
    authSecret: secureRandomText(48),
    databaseUrl: fileDatabaseUrl(databasePath),
    port,
    host,
  };
  await writePrivateJson(locations.configFile, config);

  const prismaCli = executable(path.join("node_modules", "prisma", "build", "index.js"));
  const environment = appEnvironment(config, locations);
  console.log("\nPreparing local database...");
  const generated = await runNode([prismaCli, "generate"], { env: environment });
  if (generated.code !== 0) throw new Error("Prisma client generation failed. Configuration was retained for troubleshooting.");
  const pushed = await runNode([prismaCli, "db", "push"], { env: environment });
  if (pushed.code !== 0) throw new Error("Database setup failed. Configuration was retained for troubleshooting.");

  console.log("\nZ.ROUTER local production setup completed.");
  console.log(`Config: ${locations.configFile}`);
  console.log(`Data:   ${locations.dataDir}`);
  if (firstRunDefaultPassword) console.log("First login: admin / 123456. Change the password in Settings before enabling any network access.");
  if (process.platform === "win32") console.log("Protect your Windows user account; the local configuration and SQLite database contain sensitive credentials.");
}

async function startForeground(flags) {
  ensureNodeVersion();
  const { config, ...locations } = await readConfig();
  const port = parsePort(flagText(flags, "port", String(config.port)));
  const host = flagText(flags, "host", config.host);
  if (!LOOPBACK_HOSTS.has(host) && config.firstRunDefaultPassword) {
    throw new Error("Network access is blocked while the default admin password is active. Change it from Settings first.");
  }
  if (!LOOPBACK_HOSTS.has(host) && flags.get("allow-network") !== true) {
    throw new Error("Refusing a non-loopback host by default. Add --allow-network only after configuring production security controls.");
  }
  if (!await portIsAvailable(host, port)) throw new Error(`Port ${port} is already in use on ${host}. Stop the other process or select another port.`);
  const standaloneServer = await ensureStandaloneRuntime();
  console.log(`Starting Z.ROUTER production server at ${localUrl(host, port)}`);
  const result = await runNode([standaloneServer], { env: appEnvironment(config, locations, { host, port }) });
  if (result.signal) process.kill(process.pid, result.signal);
  else if (result.code !== 0) process.exitCode = result.code;
}

async function startManagedServer(runtime) {
  const { config, ...locations } = runtime;
  const { host, port } = config;
  if (await isGatewayReady(host, port)) return { kind: "existing" };
  if (!await portIsAvailable(host, port)) throw new Error(`Port ${port} is already in use, but Z.ROUTER did not answer its health check. Stop the conflicting process or choose a different port.`);

  const standaloneServer = await ensureStandaloneRuntime();
  await ensurePrivateDirectory(locations.dataDir);
  const logHandle = fs.openSync(locations.logFile, "a");
  const child = spawn(process.execPath, [standaloneServer], {
    cwd: PACKAGE_ROOT,
    env: appEnvironment(config, locations),
    stdio: ["ignore", logHandle, logHandle],
    windowsHide: false,
    shell: false,
  });
  fs.closeSync(logHandle);
  child.once("exit", () => {
    if (launcherServer?.child === child) launcherServer = null;
  });
  child.once("error", () => {
    if (launcherServer?.child === child) launcherServer = null;
  });
  launcherServer = { child, runtime };

  if (!await waitForGateway(host, port)) {
    await stopManagedServer();
    throw new Error(`Z.ROUTER did not become ready. Review the log at ${locations.logFile}`);
  }
  return { kind: "started" };
}

async function stopManagedServer() {
  if (!launcherServer?.child || launcherServer.child.exitCode !== null) return false;
  const child = launcherServer.child;
  await new Promise((resolve) => {
    const timeout = setTimeout(resolve, 5_000);
    child.once("exit", () => {
      clearTimeout(timeout);
      resolve();
    });
    child.kill();
  });
  launcherServer = null;
  return true;
}

async function printStatus(runtime) {
  const { config, logFile } = runtime;
  const ready = await isGatewayReady(config.host, config.port);
  const url = localUrl(config.host, config.port);
  console.log(`\nWeb UI:  ${url}`);
  console.log(`Status:  ${ready ? "running" : "stopped"}`);
  console.log(`Runtime: production`);
  console.log(`Log:     ${logFile}`);
  console.log(`Network: ${LOOPBACK_HOSTS.has(config.host) ? "local only" : "network exposure enabled"}`);
}

function printMenuHeader(runtime) {
  const { config } = runtime;
  console.log("\n========================================");
  console.log("          Z.ROUTER Launcher");
  console.log("========================================");
  console.log(`Production Web UI: ${localUrl(config.host, config.port)}`);
  console.log("1. Web UI (open in browser)");
  console.log("2. Server status");
  console.log("3. Show log location");
  console.log("4. Stop launcher-managed server");
  console.log("5. Exit");
}

async function launchMenu() {
  ensureNodeVersion();
  let runtime;
  try {
    runtime = await readConfig();
  } catch (error) {
    if (!String(error.message).includes("has not been configured")) throw error;
    console.log("\nFirst local launch detected. Z.ROUTER will create a loopback-only production configuration.");
    await setup(new Map());
    runtime = await readConfig();
  }

  while (true) {
    printMenuHeader(runtime);
    const choice = await ask("\nChoose an option [1-5]: ");
    if (choice === "1") {
      const result = await startManagedServer(runtime);
      const url = localUrl(runtime.config.host, runtime.config.port);
      console.log(result.kind === "started" ? `\nZ.ROUTER is ready at ${url}. Opening your browser...` : `\nZ.ROUTER is already running at ${url}. Opening your browser...`);
      openBrowser(url);
      continue;
    }
    if (choice === "2") {
      await printStatus(runtime);
      continue;
    }
    if (choice === "3") {
      console.log(`\nZ.ROUTER log: ${runtime.logFile}`);
      continue;
    }
    if (choice === "4") {
      const stopped = await stopManagedServer();
      console.log(stopped ? "\nZ.ROUTER server stopped." : "\nNo server started by this launcher is currently running.");
      continue;
    }
    if (choice === "5" || choice.toLowerCase() === "exit") {
      if (launcherServer) {
        await stopManagedServer();
        console.log("\nZ.ROUTER server stopped. Goodbye.");
      } else {
        console.log("\nGoodbye.");
      }
      return;
    }
    console.log("\nEnter a number from 1 to 5.");
  }
}

function printHelp() {
  console.log(`
Z.ROUTER production launcher

Usage:
  zrouter                         Guided local production launcher
  zrouter menu                    Open the guided launcher menu
  zrouter setup [--username admin] [--port 20128] [--host 127.0.0.1]
                [--password-env VARIABLE] [--force]
  zrouter start [--port 20128] [--host 127.0.0.1] [--allow-network]
  zrouter --version

Notes:
  The guided launcher prepares a standalone production runtime when it is missing.
  It does not use npm run dev.
  First local setup uses admin / 123456 only on loopback; change it in Settings before enabling network access.
  The menu can open the Web UI, show status and logs, and stop a server started by that launcher session.
  Native system-tray/background mode is not included in this terminal launcher.
`);
}

async function main() {
  const { positionals, flags } = parseArgs(process.argv.slice(2));
  if (flags.get("version") === true || flags.get("v") === true) {
    const packageJson = JSON.parse(await fsp.readFile(path.join(PACKAGE_ROOT, "package.json"), "utf8"));
    console.log(packageJson.version);
    return;
  }
  const command = positionals[0] || "menu";
  if (command === "help" || flags.get("help") === true || flags.get("h") === true) return printHelp();
  if (command === "menu") return launchMenu();
  if (command === "setup") return setup(flags);
  if (command === "start") return startForeground(flags);
  throw new Error(`Unknown command: ${command}. Run \`zrouter help\`.`);
}

process.on("SIGINT", async () => {
  await stopManagedServer();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  await stopManagedServer();
  process.exit(0);
});

main().catch((error) => fail(error.message));
