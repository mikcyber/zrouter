import { createHash } from "crypto";
import { existsSync, readdirSync, readFileSync } from "fs";
import { spawn, type ChildProcess } from "child_process";
import { join } from "path";
import { db } from "@/lib/db";
import { safePath } from "@/lib/gateway/filesystem";
import { actionsForProfiles, fingerprintProject, getActionDefinition } from "@/lib/gateway/vibe-projects";

const MAX_ACTIVE_RUNS = 4;
const MAX_LOG_CHARS = 48_000;
const active = new Map<string, { child: ChildProcess; output: string; stopped: boolean }>();

type CompiledAction = { command: string; args: string[]; cwd: string; label: string; kind: string; summary: string };

function managerFor(root: string) {
  if (existsSync(join(root, "bun.lock")) || existsSync(join(root, "bun.lockb"))) return "bun";
  if (existsSync(join(root, "pnpm-lock.yaml"))) return "pnpm";
  if (existsSync(join(root, "yarn.lock"))) return "yarn";
  return "npm";
}

function nodeScript(root: string, candidates: string[]) {
  const manifestPath = join(root, "package.json");
  if (!existsSync(manifestPath)) throw new Error("Node action requires package.json.");
  let scripts: Record<string, unknown> = {};
  try { scripts = JSON.parse(readFileSync(manifestPath, "utf8")).scripts ?? {}; } catch { throw new Error("package.json is not valid JSON."); }
  const script = candidates.find((candidate) => typeof scripts[candidate] === "string");
  if (!script) throw new Error(`No approved script is available (${candidates.join(", ")}).`);
  return { manager: managerFor(root), script };
}

function dotnetTarget(root: string) {
  const entries = readdirSync(root).filter((entry) => /\.(sln|csproj)$/i.test(entry)).sort();
  if (!entries[0]) throw new Error(".NET action requires a root .sln or .csproj file.");
  return entries[0];
}

function androidRoot(root: string) {
  return existsSync(join(root, "gradlew")) || existsSync(join(root, "gradlew.bat")) ? root : join(root, "android");
}

function compileAction(actionId: string, root: string): CompiledAction {
  const definition = getActionDefinition(actionId);
  if (!definition) throw new Error("Unknown action ID.");
  if (actionId === "node.test" || actionId === "node.build" || actionId === "node.preview") {
    const choices = actionId === "node.test" ? ["test", "test:unit"] : actionId === "node.build" ? ["build"] : ["dev", "start"];
    const { manager, script } = nodeScript(root, choices);
    return { command: manager, args: ["run", script], cwd: root, label: definition.label, kind: definition.risk, summary: `${manager} run ${script}` };
  }
  if (actionId === "flutter.pub-get") return { command: "flutter", args: ["pub", "get"], cwd: root, label: definition.label, kind: definition.risk, summary: "flutter pub get" };
  if (actionId === "flutter.analyze") return { command: "flutter", args: ["analyze"], cwd: root, label: definition.label, kind: definition.risk, summary: "flutter analyze" };
  if (actionId === "flutter.test") return { command: "flutter", args: ["test"], cwd: root, label: definition.label, kind: definition.risk, summary: "flutter test" };
  if (actionId === "flutter.run-web") return { command: "flutter", args: ["run", "-d", "chrome"], cwd: root, label: definition.label, kind: definition.risk, summary: "flutter run -d chrome" };
  if (actionId.startsWith("android.")) {
    const cwd = androidRoot(root);
    const wrapper = process.platform === "win32" ? "gradlew.bat" : "gradlew";
    if (!existsSync(join(cwd, wrapper))) throw new Error("The approved Gradle wrapper is not present.");
    const task = actionId === "android.tasks" ? "tasks" : actionId === "android.test" ? "test" : "assembleDebug";
    return { command: join(cwd, wrapper), args: [task], cwd, label: definition.label, kind: definition.risk, summary: `${wrapper} ${task}` };
  }
  if (actionId.startsWith("dotnet.")) {
    const target = dotnetTarget(root);
    const subcommand = actionId === "dotnet.restore" ? "restore" : actionId === "dotnet.test" ? "test" : "build";
    return { command: "dotnet", args: [subcommand, target], cwd: root, label: definition.label, kind: definition.risk, summary: `dotnet ${subcommand} ${target}` };
  }
  throw new Error("This catalog item is static-only and cannot be run in Action Console.");
}

function payloadHash(payload: object) { return createHash("sha256").update(JSON.stringify(payload)).digest("hex"); }
function outputFor(id: string, extra: string) {
  const session = active.get(id);
  if (!session) return "";
  session.output = `${session.output}${extra}`.slice(-MAX_LOG_CHARS);
  void db.actionRun.update({ where: { id }, data: { logTail: session.output } }).catch(() => undefined);
  return session.output;
}

export async function requestAction(projectId: string, actionId: string, requestedBy = "dashboard") {
  const project = await db.vibeProject.findUniqueOrThrow({ where: { id: projectId } });
  const root = await safePath(project.workspaceRelativePath);
  const profiles = await fingerprintProject(project.workspaceRelativePath);
  if (!actionsForProfiles(profiles).some((action) => action.id === actionId)) throw new Error("The selected action is not supported by this project fingerprint.");
  const compiled = compileAction(actionId, root);
  const payload = { actionId, command: compiled.summary, workspaceRelativePath: project.workspaceRelativePath };
  const request = await db.approvalRequest.create({ data: { projectId, actionId, riskClass: compiled.kind, payloadJson: JSON.stringify(payload), payloadHash: payloadHash(payload), requestedBy, expiresAt: new Date(Date.now() + 15 * 60 * 1000) } });
  return request;
}

export async function rejectAction(approvalId: string, rejectedBy = "dashboard") {
  const result = await db.approvalRequest.updateMany({ where: { id: approvalId, status: "pending" }, data: { status: "rejected", approvedBy: rejectedBy, resolvedAt: new Date() } });
  if (result.count !== 1) throw new Error("This approval request is no longer pending.");
  return db.approvalRequest.findUniqueOrThrow({ where: { id: approvalId } });
}

export async function approveAndStartAction(approvalId: string, approvedBy = "dashboard") {
  const approval = await db.approvalRequest.findUniqueOrThrow({ where: { id: approvalId }, include: { project: true } });
  if (approval.status !== "pending") throw new Error("This approval request is no longer pending.");
  if (approval.expiresAt && approval.expiresAt < new Date()) {
    await db.approvalRequest.update({ where: { id: approval.id }, data: { status: "expired", resolvedAt: new Date() } });
    throw new Error("This approval request has expired.");
  }
  if (active.size >= MAX_ACTIVE_RUNS) throw new Error(`Action Console is limited to ${MAX_ACTIVE_RUNS} running actions.`);
  const root = await safePath(approval.project.workspaceRelativePath);
  const compiled = compileAction(approval.actionId, root);
  const payload = { actionId: approval.actionId, command: compiled.summary, workspaceRelativePath: approval.project.workspaceRelativePath };
  if (payloadHash(payload) !== approval.payloadHash) throw new Error("Action payload changed after request; create a new approval request.");
  const claimed = await db.approvalRequest.updateMany({ where: { id: approvalId, status: "pending" }, data: { status: "approved", approvedBy, resolvedAt: new Date() } });
  if (claimed.count !== 1) throw new Error("This approval request was already resolved.");
  const run = await db.actionRun.create({ data: { projectId: approval.projectId, approvalRequestId: approval.id, actionId: approval.actionId, label: compiled.label, kind: compiled.kind, state: "running", commandSummary: compiled.summary, logTail: `> ${compiled.summary}\n`, startedAt: new Date() } });
  const options = { cwd: compiled.cwd, env: { ...process.env, BROWSER: "none" }, shell: false, windowsHide: true, detached: process.platform !== "win32", stdio: ["ignore", "pipe", "pipe"] as ["ignore", "pipe", "pipe"] };
  // Windows package managers and Gradle wrappers are invoked only through this fixed, server-compiled command shape.
  const windowsWrapper = /\.bat$/i.test(compiled.command) || ["npm", "pnpm", "yarn", "bun"].includes(compiled.command);
  const windowsCommand = /\.bat$/i.test(compiled.command)
    ? `"${compiled.command}" ${compiled.args.join(" ")}`
    : `${compiled.command} ${compiled.args.join(" ")}`;
  const child = process.platform === "win32" && windowsWrapper
    ? spawn(process.env.ComSpec ?? "cmd.exe", ["/d", "/s", "/c", windowsCommand], options)
    : spawn(compiled.command, compiled.args, options);
  active.set(run.id, { child, output: run.logTail, stopped: false });
  child.stdout?.on("data", (chunk) => outputFor(run.id, chunk.toString()));
  child.stderr?.on("data", (chunk) => outputFor(run.id, chunk.toString()));
  child.on("error", (error) => {
    outputFor(run.id, `\nAction error: ${error.message}\n`);
    active.delete(run.id);
    void db.actionRun.update({ where: { id: run.id }, data: { state: "failed", finishedAt: new Date() } }).catch(() => undefined);
  });
  child.on("exit", (code, signal) => {
    const wasStopped = active.get(run.id)?.stopped ?? false;
    outputFor(run.id, `\nProcess exited (${code ?? signal ?? "unknown"}).\n`);
    active.delete(run.id);
    void db.actionRun.update({ where: { id: run.id }, data: { state: wasStopped ? "stopped" : code === 0 ? "succeeded" : "failed", exitCode: code, finishedAt: new Date() } }).catch(() => undefined);
  });
  return db.actionRun.findUniqueOrThrow({ where: { id: run.id } });
}

export async function stopActionRun(runId: string) {
  const session = active.get(runId);
  if (!session) throw new Error("Action run is not active in this server process.");
  const { child } = session;
  session.stopped = true;
  outputFor(runId, "\nAction stopped by user.\n");
  if (child.pid && process.platform === "win32") spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore", shell: false });
  else if (child.pid) { try { process.kill(-child.pid, "SIGTERM"); } catch { child.kill("SIGTERM"); } }
  return db.actionRun.update({ where: { id: runId }, data: { state: "stopped", finishedAt: new Date() } });
}

export async function listActionConsole(projectId: string) {
  const [approvals, runs] = await Promise.all([
    db.approvalRequest.findMany({ where: { projectId }, orderBy: { createdAt: "desc" }, take: 30 }),
    db.actionRun.findMany({ where: { projectId }, orderBy: { createdAt: "desc" }, take: 30 }),
  ]);
  return { approvals, runs };
}
