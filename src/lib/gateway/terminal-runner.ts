import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type ChildProcess, spawn } from "node:child_process";
import { getWorkspaceInfo } from "./filesystem";

const MAX_SESSIONS = 4;
const MAX_LOG_CHARS = 48_000;
const LABEL_PATTERN = /^[\p{L}\p{N} _.-]{1,32}$/u;
const SCRIPT_PATTERN = /^[A-Za-z0-9:_-]{1,80}$/;

export type TerminalSessionState = "running" | "exited" | "failed" | "stopped";

export interface TerminalSessionStatus {
  id: string;
  label: string;
  command: string;
  workspace: string;
  state: TerminalSessionState;
  pid?: number;
  output: string;
  startedAt: string;
  endedAt?: string;
  exitCode?: number | null;
}

interface PackageManifest {
  scripts?: Record<string, string>;
}

interface TerminalSession {
  child: ChildProcess;
  status: TerminalSessionStatus;
}

const sessions = new Map<string, TerminalSession>();

function appendOutput(status: TerminalSessionStatus, chunk: string) {
  status.output = `${status.output}${chunk}`.slice(-MAX_LOG_CHARS);
}

function managerFor(workspace: string): "npm" | "pnpm" | "yarn" | "bun" {
  if (existsSync(join(workspace, "bun.lock")) || existsSync(join(workspace, "bun.lockb"))) return "bun";
  if (existsSync(join(workspace, "pnpm-lock.yaml"))) return "pnpm";
  if (existsSync(join(workspace, "yarn.lock"))) return "yarn";
  return "npm";
}

function parseApprovedScript(command: string): { manager?: "npm" | "pnpm" | "yarn" | "bun"; script: string } {
  const normalized = command.trim().replace(/\s+/g, " ");
  const match = normalized.match(/^(npm|pnpm|yarn|bun)\s+run\s+([A-Za-z0-9:_-]{1,80})$/);
  if (!match || !SCRIPT_PATTERN.test(match[2])) {
    throw new Error("Only package-manager scripts in the form `npm run <script>`, `pnpm run <script>`, `yarn run <script>`, or `bun run <script>` are allowed.");
  }
  return { manager: match[1] as "npm" | "pnpm" | "yarn" | "bun", script: match[2] };
}

function loadManifest(workspace: string): PackageManifest {
  const path = join(workspace, "package.json");
  if (!existsSync(path)) throw new Error("Virtual Terminal currently supports Node workspaces with package.json scripts.");
  try {
    return JSON.parse(readFileSync(path, "utf8")) as PackageManifest;
  } catch {
    throw new Error("package.json is not valid JSON.");
  }
}

function activeSessions(): TerminalSession[] {
  return [...sessions.values()].filter(({ child }) => child.exitCode === null);
}

function publicStatus(session: TerminalSession): TerminalSessionStatus {
  return { ...session.status };
}

function sessionId(): string {
  return `term_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

async function waitForExit(child: ChildProcess, timeoutMs = 5_000): Promise<void> {
  if (child.exitCode !== null) return;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, timeoutMs);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

function stopProcess(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || !child.pid) return Promise.resolve();
  if (process.platform === "win32") {
    return new Promise((resolve) => {
      const killer = spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore", shell: false });
      killer.once("error", () => resolve());
      killer.once("exit", () => resolve());
    });
  }
  try {
    process.kill(-child.pid, "SIGTERM");
  } catch {
    child.kill("SIGTERM");
  }
  return Promise.resolve();
}

export async function listTerminalSessions(): Promise<TerminalSessionStatus[]> {
  const workspace = await getWorkspaceInfo();
  if (!workspace.workspace) return [];
  return [...sessions.values()]
    .filter((session) => session.status.workspace === workspace.workspace)
    .map(publicStatus)
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt));
}

export async function startTerminalSession(input: { label: string; command: string }): Promise<TerminalSessionStatus> {
  const workspace = await getWorkspaceInfo();
  if (!workspace.workspace || !workspace.workspacePath) throw new Error("Select a locked local workspace before starting a terminal tab.");
  if (!LABEL_PATTERN.test(input.label.trim())) throw new Error("Tab label must be 1–32 letters, numbers, spaces, dots, dashes, or underscores.");

  const parsed = parseApprovedScript(input.command);
  const manifest = loadManifest(workspace.workspacePath);
  if (!manifest.scripts?.[parsed.script]) throw new Error(`The selected workspace does not define a \`${parsed.script}\` script.`);

  const active = activeSessions();
  if (active.some((session) => session.status.workspace !== workspace.workspace)) {
    throw new Error("A terminal is still running for another workspace. Return to that workspace and stop its terminal first.");
  }
  if (active.length >= MAX_SESSIONS) throw new Error(`Virtual Terminal is limited to ${MAX_SESSIONS} running tabs.`);

  const manager = parsed.manager ?? managerFor(workspace.workspacePath);
  const args = ["run", parsed.script];
  const status: TerminalSessionStatus = {
    id: sessionId(),
    label: input.label.trim(),
    command: `${manager} run ${parsed.script}`,
    workspace: workspace.workspace,
    state: "running",
    output: `> ${manager} run ${parsed.script}\n`,
    startedAt: new Date().toISOString(),
  };

  const options = {
    cwd: workspace.workspacePath,
    env: { ...process.env, BROWSER: "none" },
    shell: false,
    windowsHide: true,
    detached: process.platform !== "win32",
    stdio: ["ignore", "pipe", "pipe"] as ["ignore", "pipe", "pipe"],
  };
  // Windows package managers are .cmd wrappers; this is a fixed validated command only.
  const child = process.platform === "win32"
    ? spawn(process.env.ComSpec ?? "cmd.exe", ["/d", "/s", "/c", `${manager} run ${parsed.script}`], options)
    : spawn(manager, args, options);

  status.pid = child.pid;
  const session = { child, status };
  sessions.set(status.id, session);

  child.stdout?.on("data", (chunk) => appendOutput(status, chunk.toString()));
  child.stderr?.on("data", (chunk) => appendOutput(status, chunk.toString()));
  child.on("error", (error) => {
    status.state = "failed";
    status.endedAt = new Date().toISOString();
    appendOutput(status, `\nTerminal error: ${error.message}\n`);
  });
  child.on("exit", (code, signal) => {
    if (status.state === "stopped") return;
    status.exitCode = code;
    status.endedAt = new Date().toISOString();
    status.state = code === 0 ? "exited" : "failed";
    appendOutput(status, `\nProcess exited (${code ?? signal ?? "unknown"}).\n`);
  });

  return publicStatus(session);
}

export async function stopTerminalSession(id: string): Promise<TerminalSessionStatus> {
  const session = sessions.get(id);
  if (!session) throw new Error("Terminal tab was not found.");
  session.status.state = "stopped";
  session.status.endedAt = new Date().toISOString();
  appendOutput(session.status, "\nTerminal stopped by user.\n");
  await stopProcess(session.child);
  await waitForExit(session.child);
  return publicStatus(session);
}
