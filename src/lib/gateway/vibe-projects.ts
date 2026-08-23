import { execFile } from "child_process";
import { existsSync, readFileSync, readdirSync } from "fs";
import { basename, join } from "path";
import { promisify } from "util";
import { db } from "@/lib/db";
import { safePath, setWorkspace } from "@/lib/gateway/filesystem";

const execFileAsync = promisify(execFile);

export type PlatformKind =
  | "node-web"
  | "flutter"
  | "android-gradle"
  | "dotnet"
  | "react-native"
  | "electron"
  | "tauri"
  | "python"
  | "go"
  | "rust";

export type ActionRisk = "static" | "host_probe" | "validation" | "build" | "preview" | "run" | "install" | "deploy";

export interface PlatformFingerprint {
  kind: PlatformKind;
  confidence: number;
  evidence: string[];
  metadata: Record<string, unknown>;
}

export interface ActionDefinition {
  id: string;
  label: string;
  platform: PlatformKind;
  risk: ActionRisk;
  requiresToolchain: string[];
  summary: string;
  // A display-only, system-owned command summary. It is not accepted from the model or bot.
  commandSummary: string;
}

export interface ToolchainProbe {
  toolchain: string;
  status: "ready" | "missing" | "warning" | "error";
  version: string;
  details: string;
}

const ACTIONS: ActionDefinition[] = [
  { id: "node.inspect", label: "Inspect package scripts", platform: "node-web", risk: "static", requiresToolchain: [], summary: "Read declared package scripts without running them.", commandSummary: "static manifest inspection" },
  { id: "node.test", label: "Run selected Node test script", platform: "node-web", risk: "validation", requiresToolchain: ["node"], summary: "Runs an explicitly selected script that exists in package.json.", commandSummary: "<package-manager> run <selected-test-script>" },
  { id: "node.build", label: "Run selected Node build script", platform: "node-web", risk: "build", requiresToolchain: ["node"], summary: "Runs an explicitly selected build script that exists in package.json.", commandSummary: "<package-manager> run <selected-build-script>" },
  { id: "node.preview", label: "Start selected web preview script", platform: "node-web", risk: "preview", requiresToolchain: ["node"], summary: "Starts a selected local browser-preview script after approval.", commandSummary: "<package-manager> run <selected-preview-script>" },
  { id: "flutter.pub-get", label: "Resolve Flutter packages", platform: "flutter", risk: "install", requiresToolchain: ["flutter"], summary: "Resolves dependencies declared by pubspec.yaml.", commandSummary: "flutter pub get" },
  { id: "flutter.analyze", label: "Analyze Flutter project", platform: "flutter", risk: "validation", requiresToolchain: ["flutter"], summary: "Runs Flutter static analysis.", commandSummary: "flutter analyze" },
  { id: "flutter.test", label: "Run Flutter tests", platform: "flutter", risk: "validation", requiresToolchain: ["flutter"], summary: "Runs Flutter tests.", commandSummary: "flutter test" },
  { id: "flutter.run-web", label: "Run Flutter web target", platform: "flutter", risk: "preview", requiresToolchain: ["flutter"], summary: "Runs a Flutter web target only after the target is confirmed available.", commandSummary: "flutter run -d chrome" },
  { id: "android.tasks", label: "List Gradle tasks", platform: "android-gradle", risk: "validation", requiresToolchain: ["gradle-wrapper"], summary: "Lists tasks through the checked-in Gradle wrapper.", commandSummary: "gradlew tasks" },
  { id: "android.test", label: "Run Android unit tests", platform: "android-gradle", risk: "validation", requiresToolchain: ["gradle-wrapper"], summary: "Runs selected unit tests through the checked-in wrapper.", commandSummary: "gradlew test" },
  { id: "android.build-debug", label: "Build Android debug artifact", platform: "android-gradle", risk: "build", requiresToolchain: ["gradle-wrapper", "android-sdk"], summary: "Builds the approved debug target through the wrapper.", commandSummary: "gradlew assembleDebug" },
  { id: "dotnet.restore", label: "Restore .NET packages", platform: "dotnet", risk: "install", requiresToolchain: ["dotnet"], summary: "Restores packages for the selected solution or project.", commandSummary: "dotnet restore <selected-solution-or-project>" },
  { id: "dotnet.test", label: "Run .NET tests", platform: "dotnet", risk: "validation", requiresToolchain: ["dotnet"], summary: "Runs tests for the selected solution or project.", commandSummary: "dotnet test <selected-solution-or-project>" },
  { id: "dotnet.build", label: "Build .NET project", platform: "dotnet", risk: "build", requiresToolchain: ["dotnet"], summary: "Builds the selected solution or project.", commandSummary: "dotnet build <selected-solution-or-project>" },
];

function readTextIfSmall(path: string): string {
  try {
    if (!existsSync(path)) return "";
    const content = readFileSync(path, "utf8");
    return content.length <= 100_000 ? content : "";
  } catch {
    return "";
  }
}

function hasAnyFile(root: string, names: string[]): boolean {
  return names.some((name) => existsSync(join(root, name)));
}

function packageData(root: string): { scripts: string[]; deps: string[] } {
  const raw = readTextIfSmall(join(root, "package.json"));
  if (!raw) return { scripts: [], deps: [] };
  try {
    const pkg = JSON.parse(raw) as { scripts?: Record<string, unknown>; dependencies?: Record<string, unknown>; devDependencies?: Record<string, unknown> };
    return {
      scripts: Object.keys(pkg.scripts ?? {}).filter((name) => /^[A-Za-z0-9:_-]{1,80}$/.test(name)),
      deps: [...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.devDependencies ?? {})],
    };
  } catch {
    return { scripts: [], deps: [] };
  }
}

export async function fingerprintProject(workspaceRelativePath: string): Promise<PlatformFingerprint[]> {
  const root = await safePath(workspaceRelativePath);
  const results: PlatformFingerprint[] = [];
  const pkg = packageData(root);
  const hasFlutter = existsSync(join(root, "pubspec.yaml"));
  const gradleFiles = ["settings.gradle", "settings.gradle.kts", "build.gradle", "build.gradle.kts", "gradlew", "gradlew.bat"];
  const hasGradle = hasAnyFile(root, gradleFiles) || hasAnyFile(join(root, "android"), gradleFiles);
  let rootEntries = "";
  try { rootEntries = readdirSync(root).join(" "); } catch { /* safe static detection falls back to no entries */ }
  const hasDotnet = hasAnyFile(root, ["global.json"]) || /\.(sln|csproj)$/i.test(rootEntries);

  if (pkg.scripts.length > 0) {
    const webDeps = ["next", "react", "vue", "@angular/core", "svelte", "vite"];
    results.push({ kind: "node-web", confidence: pkg.deps.some((dep) => webDeps.includes(dep)) ? 92 : 65, evidence: ["package.json", ...pkg.scripts.slice(0, 8).map((script) => `script:${script}`)], metadata: { scripts: pkg.scripts, dependencies: pkg.deps.slice(0, 100) } });
  }
  if (hasFlutter) {
    const pubspec = readTextIfSmall(join(root, "pubspec.yaml"));
    results.push({ kind: "flutter", confidence: pubspec.includes("flutter:") ? 98 : 82, evidence: ["pubspec.yaml", ...["android", "ios", "web", "windows"].filter((name) => existsSync(join(root, name))).map((name) => `${name}/`)], metadata: { targets: ["android", "ios", "web", "windows", "linux", "macos"].filter((name) => existsSync(join(root, name))) } });
  }
  if (hasGradle) {
    const gradleRoot = hasAnyFile(root, gradleFiles) ? root : join(root, "android");
    results.push({ kind: "android-gradle", confidence: existsSync(join(gradleRoot, "gradlew.bat")) || existsSync(join(gradleRoot, "gradlew")) ? 95 : 72, evidence: ["Gradle manifest or wrapper", ...["gradlew", "gradlew.bat", "settings.gradle", "settings.gradle.kts"].filter((name) => existsSync(join(gradleRoot, name)))], metadata: { root: gradleRoot === root ? "." : "android", wrapper: existsSync(join(gradleRoot, "gradlew.bat")) ? "gradlew.bat" : existsSync(join(gradleRoot, "gradlew")) ? "gradlew" : "" } });
  }
  if (hasDotnet) results.push({ kind: "dotnet", confidence: 90, evidence: [".sln/.csproj/global.json"], metadata: { nativeDesktop: /<UseWPF>|<UseWindowsForms>|WindowsAppSDK|WinUI/i.test(readTextIfSmall(join(root, "Directory.Build.props"))) } });
  if (pkg.deps.includes("react-native") || pkg.deps.includes("expo")) results.push({ kind: "react-native", confidence: 94, evidence: ["React Native or Expo dependency"], metadata: {} });
  if (pkg.deps.includes("electron")) results.push({ kind: "electron", confidence: 94, evidence: ["electron dependency"], metadata: {} });
  if (existsSync(join(root, "src-tauri")) && existsSync(join(root, "src-tauri", "Cargo.toml"))) results.push({ kind: "tauri", confidence: 98, evidence: ["src-tauri/Cargo.toml"], metadata: {} });
  if (hasAnyFile(root, ["pyproject.toml", "requirements.txt"])) results.push({ kind: "python", confidence: 82, evidence: [existsSync(join(root, "pyproject.toml")) ? "pyproject.toml" : "requirements.txt"], metadata: {} });
  if (existsSync(join(root, "go.mod"))) results.push({ kind: "go", confidence: 95, evidence: ["go.mod"], metadata: {} });
  if (existsSync(join(root, "Cargo.toml"))) results.push({ kind: "rust", confidence: 95, evidence: ["Cargo.toml"], metadata: {} });
  return results;
}

export function actionsForProfiles(profiles: PlatformFingerprint[]): ActionDefinition[] {
  const kinds = new Set(profiles.map((profile) => profile.kind));
  return ACTIONS.filter((action) => kinds.has(action.platform));
}

async function probe(command: string, args: string[], toolchain: string): Promise<ToolchainProbe> {
  try {
    const { stdout, stderr } = await execFileAsync(command, args, { windowsHide: true, timeout: 8_000, maxBuffer: 20_000 });
    const version = `${stdout}\n${stderr}`.trim().split(/\r?\n/).find(Boolean) ?? "available";
    return { toolchain, status: "ready", version: version.slice(0, 300), details: "Host executable is available." };
  } catch (error: any) {
    const missing = error?.code === "ENOENT" || error?.code === 1;
    return { toolchain, status: missing ? "missing" : "error", version: "", details: String(error?.message ?? "Toolchain probe failed").slice(0, 500) };
  }
}

export async function runSdkDoctor(profiles: PlatformFingerprint[]): Promise<ToolchainProbe[]> {
  const needed = new Set<string>();
  for (const profile of profiles) {
    if (profile.kind === "node-web" || profile.kind === "react-native" || profile.kind === "electron") needed.add("node");
    if (profile.kind === "flutter") needed.add("flutter");
    if (profile.kind === "android-gradle") { needed.add("android-sdk"); needed.add("gradle-wrapper"); }
    if (profile.kind === "dotnet") needed.add("dotnet");
    if (profile.kind === "tauri") needed.add("cargo");
  }
  const probes: Promise<ToolchainProbe>[] = [];
  if (needed.has("node")) probes.push(probe("node", ["--version"], "node"));
  if (needed.has("flutter")) probes.push(probe("flutter", ["--version"], "flutter"));
  if (needed.has("dotnet")) probes.push(probe("dotnet", ["--version"], "dotnet"));
  if (needed.has("cargo")) probes.push(probe("cargo", ["--version"], "cargo"));
  if (needed.has("android-sdk")) probes.push(probe("adb", ["version"], "android-sdk"));
  if (needed.has("gradle-wrapper")) probes.push(Promise.resolve({ toolchain: "gradle-wrapper", status: "warning", version: "", details: "Validate the checked-in wrapper only when the user approves an Android action." }));
  return Promise.all(probes);
}

export async function registerAndActivateProject(workspaceRelativePath: string) {
  const safe = await safePath(workspaceRelativePath);
  const normalized = workspaceRelativePath.replace(/\\/g, "/").replace(/^\.\//, "");
  const project = await db.$transaction(async (tx) => {
    await tx.vibeProject.updateMany({ data: { active: false } });
    return tx.vibeProject.upsert({
      where: { workspaceRelativePath: normalized },
      update: { active: true, name: basename(safe) || normalized },
      create: { workspaceRelativePath: normalized, name: basename(safe) || normalized, active: true },
    });
  });
  await setWorkspace(normalized);
  return project;
}

export async function refreshProjectIntelligence(projectId: string, runHostProbes = false) {
  const project = await db.vibeProject.findUniqueOrThrow({ where: { id: projectId } });
  const profiles = await fingerprintProject(project.workspaceRelativePath);
  const doctor = runHostProbes ? await runSdkDoctor(profiles) : [];
  await db.$transaction([
    db.platformProfile.deleteMany({ where: { projectId } }),
    ...(runHostProbes ? [db.toolchainStatus.deleteMany({ where: { projectId } })] : []),
    ...profiles.map((profile) => db.platformProfile.create({ data: { projectId, kind: profile.kind, confidence: profile.confidence, metadataJson: JSON.stringify({ evidence: profile.evidence, ...profile.metadata }) } })),
    ...doctor.map((result) => db.toolchainStatus.create({ data: { projectId, toolchain: result.toolchain, status: result.status, version: result.version, details: result.details } })),
  ]);
  return { profiles, doctor, actions: actionsForProfiles(profiles) };
}

export async function getProjectIntelligence(projectId: string) {
  const project = await db.vibeProject.findUniqueOrThrow({ where: { id: projectId }, include: { platformProfiles: true, toolchainStatuses: true } });
  const profiles: PlatformFingerprint[] = project.platformProfiles.map((profile) => ({ kind: profile.kind as PlatformKind, confidence: profile.confidence, evidence: [], metadata: (() => { try { return JSON.parse(profile.metadataJson); } catch { return {}; } })() }));
  return { project, profiles, toolchains: project.toolchainStatuses, actions: actionsForProfiles(profiles) };
}

export function getActionDefinition(actionId: string): ActionDefinition | null {
  return ACTIONS.find((action) => action.id === actionId) ?? null;
}
