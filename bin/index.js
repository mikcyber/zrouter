#!/usr/bin/env node
/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS keeps this global npm bin executable compatible with the current package type. */
/*
 * Z.ROUTER CLI bootstrap.
 *
 * This file is intended for a future published npm CLI package. It deliberately
 * does not run from npm postinstall. `setup` is explicit because it creates
 * local credentials and a SQLite database; `start` runs the prebuilt standalone
 * server on loopback by default.
 */

const crypto = require("node:crypto");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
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

function askSecret(question) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error("A TTY is required for an interactive password. Use --password-env in non-interactive environments.");
  return new Promise((resolve, reject) => {
    let value = "";
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdin.removeListener("data", onData);
      process.stdout.write("\n");
      resolve(value);
    };
    const cancel = () => {
      if (done) return;
      done = true;
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdin.removeListener("data", onData);
      process.stdout.write("\n");
      reject(new Error("Password entry cancelled."));
    };
    const onData = (chunk) => {
      for (const character of chunk.toString("utf8")) {
        if (character === "\r" || character === "\n") return finish();
        if (character === "\u0003") return cancel();
        if (character === "\u007f" || character === "\b") {
          if (value) { value = value.slice(0, -1); process.stdout.write("\b \b"); }
          continue;
        }
        if (character >= " ") { value += character; process.stdout.write("*"); }
      }
    };
    process.stdout.write(question);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.on("data", onData);
  });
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
  if (!fs.existsSync(target)) throw new Error(`Required application runtime is missing: ${target}. This CLI requires a package containing a built standalone runtime.`);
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

async function setup(flags) {
  ensureNodeVersion();
  const locations = pathsForCurrentUser();
  const force = flags.get("force") === true;
  if (fs.existsSync(locations.configFile) && !force) throw new Error(`Configuration already exists at ${locations.configFile}. Use \`zrouter start\` or \`zrouter setup --force\`.`);

  const username = validateUsername(flagText(flags, "username", DEFAULT_ADMIN_USERNAME));
  const passwordEnv = flagText(flags, "password-env");
  const password = passwordEnv ? (process.env[passwordEnv] || "") : DEFAULT_ADMIN_PASSWORD;
  const firstRunDefaultPassword = password === DEFAULT_ADMIN_PASSWORD;
  validatePassword(password, { allowDefault: firstRunDefaultPassword });

  const port = parsePort(flagText(flags, "port", String(DEFAULT_PORT)));
  const host = flagText(flags, "host", "127.0.0.1");
  if (!["127.0.0.1", "localhost", "::1"].includes(host) && firstRunDefaultPassword) {
    throw new Error("The default admin password may only be used on loopback. Change it from Settings before enabling network access.");
  }
  if (!["127.0.0.1", "localhost", "::1"].includes(host) && flags.get("allow-network") !== true) {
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
  console.log("\nPreparing local database and Prisma client...");
  const generated = await runNode([prismaCli, "generate"], { env: environment });
  if (generated.code !== 0) throw new Error("Prisma client generation failed. Configuration was retained for troubleshooting.");
  const pushed = await runNode([prismaCli, "db", "push"], { env: environment });
  if (pushed.code !== 0) throw new Error("Database setup failed. Configuration was retained for troubleshooting.");

  console.log("\nZ.ROUTER setup completed.");
  console.log(`Config: ${locations.configFile}`);
  console.log(`Data:   ${locations.dataDir}`);
  console.log(`Next:   zrouter start`);
  if (firstRunDefaultPassword) console.log("First login: admin / 123456. Change the password in Settings before enabling any network access.");
  if (process.platform === "win32") console.log("Protect your Windows user account; the local configuration and SQLite database contain sensitive credentials.");
}

async function start(flags) {
  ensureNodeVersion();
  const { config, ...locations } = await readConfig();
  const port = parsePort(flagText(flags, "port", String(config.port)));
  const host = flagText(flags, "host", config.host);
  if (!["127.0.0.1", "localhost", "::1"].includes(host) && config.firstRunDefaultPassword) {
    throw new Error("Network access is blocked while the default admin password is active. Change it from Settings first.");
  }
  if (!["127.0.0.1", "localhost", "::1"].includes(host) && flags.get("allow-network") !== true) {
    throw new Error("Refusing a non-loopback host by default. Add --allow-network only after configuring production security controls.");
  }
  if (!await portIsAvailable(host, port)) throw new Error(`Port ${port} is already in use on ${host}. Stop the other process or select another port.`);
  const standaloneServer = executable(path.join(".next", "standalone", "server.js"));
  console.log(`Starting Z.ROUTER at http://${host === "::1" ? "[::1]" : host}:${port}`);
  const result = await runNode([standaloneServer], { env: appEnvironment(config, locations, { host, port }) });
  if (result.signal) process.kill(process.pid, result.signal);
  else if (result.code !== 0) process.exitCode = result.code;
}

function printHelp() {
  console.log(`
Z.ROUTER CLI

Usage:
  zrouter setup [--username admin] [--port 20128] [--host 127.0.0.1]
                [--password-env VARIABLE] [--force]
  zrouter start [--port 20128] [--host 127.0.0.1] [--allow-network]
  zrouter --version

Notes:
  setup is explicit: npm install never creates credentials or starts Z.ROUTER.
  setup uses admin / 123456 by default for first local login; change it in Settings.
  start binds to loopback by default. Network exposure is blocked while the default password is active.
  --password-env reads a strong custom password from an existing environment variable; do not pass a password as a command-line argument.
`);
}

async function main() {
  const { positionals, flags } = parseArgs(process.argv.slice(2));
  if (flags.get("version") === true || flags.get("v") === true) {
    const packageJson = JSON.parse(await fsp.readFile(path.join(PACKAGE_ROOT, "package.json"), "utf8"));
    console.log(packageJson.version);
    return;
  }
  const command = positionals[0] || "help";
  if (command === "help" || flags.get("help") === true || flags.get("h") === true) return printHelp();
  if (command === "setup") return setup(flags);
  if (command === "start") return start(flags);
  throw new Error(`Unknown command: ${command}. Run \`zrouter help\`.`);
}

main().catch((error) => fail(error.message));
