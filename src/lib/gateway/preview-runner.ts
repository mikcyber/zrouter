import { createServer } from "node:net";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type ChildProcess, spawn } from "node:child_process";
import { getWorkspaceInfo } from "./filesystem";

const MAX_LOG_CHARS = 24_000;
const START_TIMEOUT_MS = 45_000;

export type PreviewKind = "web" | "native" | "unsupported";
export type PreviewState = "idle" | "starting" | "running" | "failed";

export interface PreviewCapability {
  kind: PreviewKind;
  framework: string;
  supported: boolean;
  reason?: string;
  command?: string;
}

export interface PreviewStatus extends PreviewCapability {
  state: PreviewState;
  workspaceName?: string;
  url?: string;
  port?: number;
  pid?: number;
  output: string;
  startedAt?: string;
}

interface PackageManifest {
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

interface RunningPreview {
  child: ChildProcess;
  status: PreviewStatus;
}

let runningPreview: RunningPreview | null = null;

function appendOutput(status: PreviewStatus, chunk: string) {
  status.output = `${status.output}${chunk}`.slice(-MAX_LOG_CHARS);
}

function dependencies(manifest: PackageManifest): string[] {
  return [...Object.keys(manifest.dependencies ?? {}), ...Object.keys(manifest.devDependencies ?? {})];
}

function packageManager(workspace: string): "npm" | "pnpm" | "yarn" | "bun" {
  if (existsSync(join(workspace, "bun.lock")) || existsSync(join(workspace, "bun.lockb"))) return "bun";
  if (existsSync(join(workspace, "pnpm-lock.yaml"))) return "pnpm";
  if (existsSync(join(workspace, "yarn.lock"))) return "yarn";
  return "npm";
}

export function detectPreviewCapability(workspace: string): PreviewCapability {
  const manifestPath = join(workspace, "package.json");
  if (existsSync(manifestPath)) {
    try {
      const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as PackageManifest;
      const deps = dependencies(manifest);
      const framework = deps.includes("next") ? "Next.js" : deps.includes("vite") ? "Vite" : deps.includes("@angular/core") ? "Angular" : deps.includes("@sveltejs/kit") ? "SvelteKit" : deps.includes("astro") ? "Astro" : deps.includes("react") ? "React web" : "Node web";
      if (manifest.scripts?.dev) {
        return { kind: "web", framework, supported: true, command: `${packageManager(workspace)} run dev` };
      }
      return { kind: "web", framework, supported: false, reason: "No package.json dev script was found." };
    } catch {
      return { kind: "web", framework: "Node web", supported: false, reason: "package.json is not valid JSON." };
    }
  }

  if (existsSync(join(workspace, "pubspec.yaml"))) {
    return { kind: "native", framework: "Flutter", supported: false, reason: "Flutter preview uses a browser target or a selected emulator/device. Configure Flutter SDK and run it through the approved platform workflow." };
  }
  if (existsSync(join(workspace, "settings.gradle")) || existsSync(join(workspace, "settings.gradle.kts"))) {
    return { kind: "native", framework: "Android/Gradle", supported: false, reason: "Android preview requires a configured Android emulator or connected device." };
  }
  if (existsSync(join(workspace, ".sln")) || existsSync(join(workspace, "appsettings.json"))) {
    return { kind: "native", framework: ".NET Windows", supported: false, reason: "Windows desktop preview requires the local .NET/Visual Studio toolchain and a desktop runtime." };
  }

  return { kind: "unsupported", framework: "Unknown", supported: false, reason: "Browser preview currently supports recognized Node web projects with a dev script." };
}

async function freeLocalPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.unref();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : null;
      server.close((error) => error ? reject(error) : port ? resolve(port) : reject(new Error("Unable to reserve a preview port")));
    });
  });
}

async function waitForPreview(url: string, child: ChildProcess, status: PreviewStatus): Promise<void> {
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error("Preview process stopped before becoming ready.");
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1_500) });
      if (response.ok || response.status < 500) return;
    } catch {
      // The development server is still compiling or starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 700));
  }
  throw new Error(`Preview did not become ready within ${Math.round(START_TIMEOUT_MS / 1_000)} seconds.`);
}

function buildPreviewCommand(workspace: string, port: number): { bin: string; args: string[]; display: string } {
  const manager = packageManager(workspace);
  const bin = manager;
  const manifest = JSON.parse(readFileSync(join(workspace, "package.json"), "utf8")) as PackageManifest;
  const deps = dependencies(manifest);
  const extraArgs = deps.includes("next") ? ["--port", String(port), "--hostname", "127.0.0.1"] : ["--port", String(port), "--host", "127.0.0.1"];
  const args = ["run", "dev", "--", ...extraArgs];
  return { bin, args, display: `${manager} ${args.join(" ")}` };
}

export async function getPreviewStatus(): Promise<PreviewStatus> {
  const info = await getWorkspaceInfo();
  if (!info.workspacePath) {
    return { kind: "unsupported", framework: "No workspace", supported: false, reason: "Select a locked local workspace before starting a preview.", state: "idle", output: "" };
  }

  const capability = detectPreviewCapability(info.workspacePath);
  if (!runningPreview) return { ...capability, state: "idle", workspaceName: info.workspace ?? undefined, output: "" };

  const sameWorkspace = runningPreview.status.workspaceName === info.workspace;
  if (!sameWorkspace || runningPreview.child.exitCode !== null) {
    if (runningPreview.child.exitCode !== null) runningPreview.status.state = "failed";
    return sameWorkspace ? runningPreview.status : { ...capability, state: "idle", workspaceName: info.workspace ?? undefined, output: "" };
  }
  return runningPreview.status;
}

export async function startPreview(): Promise<PreviewStatus> {
  const info = await getWorkspaceInfo();
  if (!info.workspacePath || !info.workspace) throw new Error("Select a locked local workspace before starting a preview.");

  const capability = detectPreviewCapability(info.workspacePath);
  if (!capability.supported) throw new Error(capability.reason ?? "This project cannot be previewed in a browser.");

  if (runningPreview && runningPreview.child.exitCode === null) {
    if (runningPreview.status.workspaceName === info.workspace) return runningPreview.status;
    throw new Error("Stop the active workspace preview before starting another one.");
  }

  const port = await freeLocalPort();
  const url = `http://127.0.0.1:${port}`;
  const command = buildPreviewCommand(info.workspacePath, port);
  const status: PreviewStatus = {
    ...capability,
    state: "starting",
    workspaceName: info.workspace,
    url,
    port,
    output: `> ${command.display}\n`,
    startedAt: new Date().toISOString(),
  };

  const spawnOptions = {
    cwd: info.workspacePath,
    env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", BROWSER: "none" },
    shell: false,
    windowsHide: true,
    detached: process.platform !== "win32",
    stdio: ["ignore", "pipe", "pipe"] as ["ignore", "pipe", "pipe"],
  };
  // Windows package managers are .cmd wrappers. Run only this fixed catalog command
  // through cmd.exe; no AI-provided command text or user-provided arguments are interpolated.
  const child = process.platform === "win32"
    ? spawn(process.env.ComSpec ?? "cmd.exe", ["/d", "/s", "/c", [command.bin, ...command.args].join(" ")], spawnOptions)
    : spawn(command.bin, command.args, spawnOptions);
  status.pid = child.pid;
  runningPreview = { child, status };

  child.stdout?.on("data", (chunk) => appendOutput(status, chunk.toString()));
  child.stderr?.on("data", (chunk) => appendOutput(status, chunk.toString()));
  child.on("error", (error) => {
    status.state = "failed";
    appendOutput(status, `\nPreview error: ${error.message}\n`);
  });
  child.on("exit", (code, signal) => {
    if (status.state !== "idle") {
      status.state = "failed";
      appendOutput(status, `\nPreview process exited (${code ?? signal ?? "unknown"}).\n`);
    }
  });

  try {
    await waitForPreview(url, child, status);
    status.state = "running";
  } catch (error: any) {
    status.state = "failed";
    appendOutput(status, `\n${error.message}\n`);
  }
  return status;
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

export async function stopPreview(): Promise<PreviewStatus> {
  if (!runningPreview) return getPreviewStatus();
  const { child, status } = runningPreview;
  status.state = "idle";
  appendOutput(status, "\nPreview stopped by user.\n");

  if (child.exitCode === null && child.pid) {
    if (process.platform === "win32") {
      await new Promise<void>((resolve) => {
        const killer = spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore", shell: false });
        killer.once("error", () => resolve());
        killer.once("exit", () => resolve());
      });
    } else {
      try {
        process.kill(-child.pid, "SIGTERM");
      } catch {
        child.kill("SIGTERM");
      }
    }
    await waitForExit(child);
  }
  return status;
}
