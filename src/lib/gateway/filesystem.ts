// Z.ROUTER — Filesystem helper
// All local-project access is sandboxed in two stages:
// 1. filesystem.root: an administrator-approved browse root.
// 2. filesystem.workspace: the currently selected project folder under that root.
// Reads and writes for Vibe Coding are confined to the workspace, including
// checks against symlink/junction escapes on Windows and Linux.

import { db } from "@/lib/db";
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from "path";
import {
  existsSync,
  type Dirent,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from "fs";

const ROOT_SETTING = "filesystem.root";
const WORKSPACE_SETTING = "filesystem.workspace";
const ROOT_TTL = 5000;
const MAX_READ_BYTES = 100_000;
const MAX_WRITE_BYTES = 1_000_000;

let cachedRoot: { path: string; ts: number } | null = null;

export interface WorkspaceInfo {
  root: string;
  workspace: string | null;
  workspacePath: string | null;
}

function isAbsoluteForAnySupportedPlatform(value: string): boolean {
  return isAbsolute(value) || /^[A-Za-z]:[\\/]/.test(value) || value.startsWith("\\\\");
}

function isInside(base: string, candidate: string): boolean {
  const rel = relative(base, candidate);
  return rel === "" || (!rel.startsWith(`..${sep}`) && rel !== ".." && !isAbsoluteForAnySupportedPlatform(rel));
}

function assertInside(base: string, candidate: string, label: string): void {
  if (!isInside(base, candidate)) {
    throw new Error(`${label} escapes the approved directory`);
  }
}

function realDirectory(path: string, label: string): string {
  if (!existsSync(path)) throw new Error(`${label} does not exist`);
  const stat = statSync(path);
  if (!stat.isDirectory()) throw new Error(`${label} must be a directory`);
  return realpathSync.native(path);
}

function normalizeRelativePath(value: string, label: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.includes("\0") || isAbsoluteForAnySupportedPlatform(trimmed)) {
    throw new Error(`${label} must be a relative path`);
  }
  const normalized = trimmed.replace(/\\/g, "/").replace(/^\.\//, "");
  const candidate = resolve("/sandbox", normalized);
  assertInside("/sandbox", candidate, label);
  return relative("/sandbox", candidate).split(sep).join("/");
}

function realExistingAncestor(path: string): string {
  let cursor = path;
  while (!existsSync(cursor)) {
    const parent = dirname(cursor);
    if (parent === cursor) throw new Error("No existing parent directory found");
    cursor = parent;
  }
  return realpathSync.native(cursor);
}

function assertNoSymlinkEscape(workspace: string, candidate: string, label: string): void {
  const ancestor = realExistingAncestor(candidate);
  assertInside(workspace, ancestor, label);
  if (existsSync(candidate)) {
    const info = lstatSync(candidate);
    if (info.isSymbolicLink()) {
      throw new Error(`${label} cannot be a symbolic link`);
    }
    const realCandidate = realpathSync.native(candidate);
    assertInside(workspace, realCandidate, label);
  }
}

export async function getProjectsRoot(): Promise<string> {
  if (cachedRoot && Date.now() - cachedRoot.ts < ROOT_TTL) return cachedRoot.path;

  const row = await db.setting.findUnique({ where: { key: ROOT_SETTING } });
  const configured = row?.value?.trim();
  const requested = configured || join(process.cwd(), "projects");
  const absolute = resolve(requested);

  if (!existsSync(absolute) && !configured) {
    mkdirSync(absolute, { recursive: true });
  }

  const root = realDirectory(absolute, "Approved projects root");
  cachedRoot = { path: root, ts: Date.now() };
  return root;
}

export async function setProjectsRoot(path: string): Promise<string> {
  const requested = path.trim();
  if (!requested || !isAbsoluteForAnySupportedPlatform(requested)) {
    throw new Error("Projects root must be an absolute local folder path");
  }

  const root = realDirectory(resolve(requested), "Projects root");
  await db.setting.upsert({
    where: { key: ROOT_SETTING },
    update: { value: root },
    create: { key: ROOT_SETTING, value: root },
  });
  await db.setting.deleteMany({ where: { key: WORKSPACE_SETTING } });
  cachedRoot = { path: root, ts: Date.now() };
  return root;
}

/**
 * Resolve a browser path inside the approved browse root. This is only used to
 * navigate/select project folders; code read/write uses safeWorkspacePath.
 */
export async function safePath(userPath: string): Promise<string> {
  const root = await getProjectsRoot();
  const rel = normalizeRelativePath(userPath, "Path");
  const target = resolve(root, rel);
  assertInside(root, target, "Path");
  assertNoSymlinkEscape(root, target, "Path");
  return target;
}

export async function getWorkspaceInfo(): Promise<WorkspaceInfo> {
  const root = await getProjectsRoot();
  const row = await db.setting.findUnique({ where: { key: WORKSPACE_SETTING } });
  const workspace = row?.value?.trim() || null;
  if (!workspace) return { root, workspace: null, workspacePath: null };

  try {
    const workspacePath = await safePath(workspace);
    return { root, workspace, workspacePath };
  } catch {
    return { root, workspace: null, workspacePath: null };
  }
}

export async function setWorkspace(userPath: string): Promise<WorkspaceInfo> {
  const workspace = normalizeRelativePath(userPath, "Workspace path");
  const root = await getProjectsRoot();
  const workspacePath = await safePath(workspace);
  if (!statSync(workspacePath).isDirectory()) {
    throw new Error("Selected workspace must be a directory");
  }

  await db.setting.upsert({
    where: { key: WORKSPACE_SETTING },
    update: { value: workspace },
    create: { key: WORKSPACE_SETTING, value: workspace },
  });
  return { root, workspace, workspacePath };
}

export async function clearWorkspace(): Promise<void> {
  await db.setting.deleteMany({ where: { key: WORKSPACE_SETTING } });
}

/** Resolve a code file path inside the selected target project only. */
export async function safeWorkspacePath(userPath: string): Promise<string> {
  const info = await getWorkspaceInfo();
  if (!info.workspacePath) {
    throw new Error("Select a target project folder before reading or writing code");
  }
  const rel = normalizeRelativePath(userPath, "Workspace path");
  const target = resolve(info.workspacePath, rel);
  assertInside(info.workspacePath, target, "Workspace path");
  assertNoSymlinkEscape(info.workspacePath, target, "Workspace path");
  return target;
}

export interface FsEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  size: number;
  modified: string;
  language?: string;
}

const LANG_BY_EXT: Record<string, string> = {
  ".ts": "typescript", ".tsx": "typescript", ".js": "javascript", ".jsx": "javascript",
  ".py": "python", ".go": "go", ".rs": "rust", ".java": "java", ".kt": "kotlin",
  ".cs": "csharp", ".php": "php", ".rb": "ruby", ".swift": "swift",
  ".c": "c", ".cpp": "cpp", ".h": "c", ".hpp": "cpp",
  ".sql": "sql", ".html": "html", ".css": "css", ".scss": "scss",
  ".yaml": "yaml", ".yml": "yaml", ".json": "json", ".toml": "toml",
  ".md": "markdown", ".sh": "bash",
};

const IGNORE_DIRS = new Set([
  "node_modules", ".git", ".next", "dist", "build", ".cache", "vendor",
  "__pycache__", ".venv", "venv", "env", ".idea", ".vscode", "target",
  "bin", "obj", ".gradle", ".mvn", "coverage", ".nuxt", ".output",
]);

function languageFor(filename: string): string | undefined {
  return LANG_BY_EXT[extname(filename).toLowerCase()];
}

export async function listDir(userPath: string): Promise<FsEntry[]> {
  const root = await getProjectsRoot();
  const abs = await safePath(userPath);
  let entries: Dirent[];
  try {
    entries = readdirSync(abs, { withFileTypes: true });
  } catch (error: any) {
    throw new Error(`Cannot read directory: ${error.message}`);
  }

  const normalizedParent = normalizeRelativePath(userPath, "Path");
  const output: FsEntry[] = [];
  for (const entry of entries) {
    if (entry.isDirectory() && IGNORE_DIRS.has(entry.name)) continue;
    try {
      const child = join(abs, entry.name);
      if (lstatSync(child).isSymbolicLink()) continue;
      const realChild = realpathSync.native(child);
      if (!isInside(root, realChild)) continue;
      const stat = statSync(child);
      const path = normalizedParent ? `${normalizedParent}/${entry.name}` : entry.name;
      output.push({
        name: entry.name,
        path,
        isDirectory: stat.isDirectory(),
        size: stat.size,
        modified: stat.mtime.toISOString(),
        language: stat.isDirectory() ? undefined : languageFor(entry.name),
      });
    } catch {
      // Skip inaccessible, broken, or unsafe entries.
    }
  }

  output.sort((a, b) => (a.isDirectory === b.isDirectory ? a.name.localeCompare(b.name) : a.isDirectory ? -1 : 1));
  return output;
}

export async function readFile(userPath: string, maxBytes = MAX_READ_BYTES): Promise<{ content: string; size: number; language?: string }> {
  const abs = await safeWorkspacePath(userPath);
  const stat = statSync(abs);
  if (!stat.isFile()) throw new Error("Path must be a file");
  if (stat.size > maxBytes) throw new Error(`File too large (${stat.size} bytes, max ${maxBytes})`);
  return { content: readFileSync(abs, "utf-8"), size: stat.size, language: languageFor(abs) };
}

export async function writeFile(userPath: string, content: string): Promise<{ path: string; size: number }> {
  if (Buffer.byteLength(content, "utf8") > MAX_WRITE_BYTES) {
    throw new Error(`Generated file exceeds the ${MAX_WRITE_BYTES} byte safety limit`);
  }

  const abs = await safeWorkspacePath(userPath);
  const parent = dirname(abs);
  const info = await getWorkspaceInfo();
  if (!info.workspacePath) throw new Error("No target project folder selected");
  assertNoSymlinkEscape(info.workspacePath, parent, "Target parent directory");
  if (!existsSync(parent)) mkdirSync(parent, { recursive: true });
  assertNoSymlinkEscape(info.workspacePath, abs, "Target file");
  writeFileSync(abs, content, "utf-8");

  const stat = statSync(abs);
  return { path: userPath, size: stat.size };
}

export interface ServerProjectContext {
  rootName: string;
  rootPath: string;
  language: string;
  framework: string;
  packageManager: string;
  dependencies: string[];
  devDependencies: string[];
  fileCount: number;
  fileTree: string;
  detectedAt: string;
}

export async function detectProject(userPath: string): Promise<ServerProjectContext> {
  const abs = await safePath(userPath);
  if (!statSync(abs).isDirectory()) throw new Error("Selected project must be a directory");
  const rootName = basename(abs) || "project";

  const files: { path: string; name: string; language: string }[] = [];
  const fileContents = new Map<string, string>();
  const IGNORE_EXTS = new Set([".log", ".lock", ".png", ".jpg", ".jpeg", ".gif", ".ico", ".svg", ".woff", ".woff2", ".ttf", ".eot", ".mp4", ".mp3", ".zip", ".tar", ".gz", ".rar", ".pdf", ".exe", ".dll", ".so", ".dylib", ".bin"]);

  const walk = (directory: string, rel: string, depth: number) => {
    if (depth > 4 || files.length > 1000) return;
    let entries: Dirent[];
    try {
      entries = readdirSync(directory, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const entryPath = join(directory, entry.name);
      try {
        if (lstatSync(entryPath).isSymbolicLink()) continue;
        if (entry.isDirectory()) {
          if (!IGNORE_DIRS.has(entry.name)) walk(entryPath, rel ? `${rel}/${entry.name}` : entry.name, depth + 1);
          continue;
        }
        const extension = extname(entry.name).toLowerCase();
        if (IGNORE_EXTS.has(extension)) continue;
        const filePath = rel ? `${rel}/${entry.name}` : entry.name;
        files.push({ path: filePath, name: entry.name, language: languageFor(entry.name) ?? "" });

        const isConfig = [
          "package.json", "go.mod", "requirements.txt", "pyproject.toml", "Cargo.toml", "pom.xml",
          "build.gradle", "build.gradle.kts", "composer.json", "Gemfile", "tsconfig.json", "bun.lockb",
          "bun.lock", "pnpm-lock.yaml", "yarn.lock",
        ].includes(entry.name);
        if (isConfig) {
          const stat = statSync(entryPath);
          if (stat.size < MAX_READ_BYTES) fileContents.set(entry.name, readFileSync(entryPath, "utf-8"));
        }
      } catch {
        // Skip unreadable entries.
      }
    }
  };
  walk(abs, "", 0);

  const counts = new Map<string, number>();
  for (const file of files) if (file.language) counts.set(file.language, (counts.get(file.language) ?? 0) + 1);
  const codeLanguages = ["typescript", "javascript", "python", "go", "rust", "java", "csharp", "php", "ruby", "c", "cpp"];
  let language = "unknown";
  let bestCount = 0;
  for (const [candidate, count] of counts) {
    if (codeLanguages.includes(candidate) && count > bestCount) {
      language = candidate;
      bestCount = count;
    }
  }

  let framework = language;
  let packageManager = "";
  let dependencies: string[] = [];
  let devDependencies: string[] = [];
  const packageJson = fileContents.get("package.json");
  if (packageJson) {
    try {
      const pkg = JSON.parse(packageJson);
      dependencies = Object.keys(pkg.dependencies ?? {});
      devDependencies = Object.keys(pkg.devDependencies ?? {});
      if (dependencies.includes("next") || devDependencies.includes("next")) framework = "Next.js";
      else if (dependencies.includes("react") || devDependencies.includes("react")) framework = "React";
      else if (dependencies.includes("vue")) framework = "Vue";
      else if (dependencies.includes("@nestjs/core")) framework = "NestJS";
      else if (dependencies.includes("express")) framework = "Express";
      else if (dependencies.includes("fastify")) framework = "Fastify";
      else if (dependencies.includes("svelte")) framework = "Svelte";
      else if (dependencies.includes("@angular/core")) framework = "Angular";
      else framework = "Node.js";
      if (fileContents.has("bun.lockb") || fileContents.has("bun.lock")) packageManager = "bun";
      else if (fileContents.has("pnpm-lock.yaml")) packageManager = "pnpm";
      else if (fileContents.has("yarn.lock")) packageManager = "yarn";
      else packageManager = "npm";
    } catch {
      // Invalid package manifest: retain detected language.
    }
  } else if (fileContents.has("go.mod")) {
    framework = "Go";
    packageManager = "go mod";
  } else if (fileContents.has("requirements.txt") || fileContents.has("pyproject.toml")) {
    const requirements = fileContents.get("requirements.txt") ?? "";
    framework = requirements.includes("django") ? "Django" : requirements.includes("fastapi") ? "FastAPI" : requirements.includes("flask") ? "Flask" : "Python";
    packageManager = "pip";
  } else if (fileContents.has("Cargo.toml")) {
    framework = "Rust";
    packageManager = "cargo";
  } else if (fileContents.has("pom.xml")) {
    framework = "Java/Maven";
    packageManager = "maven";
  } else if (fileContents.has("build.gradle") || fileContents.has("build.gradle.kts")) {
    framework = "Java/Gradle";
    packageManager = "gradle";
  } else if (fileContents.has("composer.json")) {
    framework = "PHP/Composer";
    packageManager = "composer";
  } else if (fileContents.has("Gemfile")) {
    framework = "Ruby/Bundler";
    packageManager = "bundler";
  }

  const lines = [`${rootName}/`, ...files.slice(0, 200).sort((a, b) => a.path.localeCompare(b.path)).map((file) => `  ${file.path}`)];
  if (files.length > 200) lines.push(`... and ${files.length - 200} more files`);

  return {
    rootName,
    rootPath: userPath,
    language,
    framework,
    packageManager,
    dependencies,
    devDependencies,
    fileCount: files.length,
    fileTree: lines.join("\n"),
    detectedAt: new Date().toISOString(),
  };
}

export interface WorkspaceNote {
  path: string;
  content: string;
}

/** Read a small, bounded set of Markdown/text notes inside the selected workspace. */
export async function readWorkspaceNotes(query = ""): Promise<WorkspaceNote[]> {
  const info = await getWorkspaceInfo();
  if (!info.workspacePath) throw new Error("Select a target project folder before using local notes");

  const matches: WorkspaceNote[] = [];
  const normalizedQuery = query.trim().toLowerCase();
  const noteExtensions = new Set([".md", ".mdx", ".txt"]);
  let totalBytes = 0;

  const walk = (directory: string, rel: string, depth: number) => {
    if (depth > 4 || matches.length >= 12 || totalBytes >= 60_000) return;
    let entries: Dirent[];
    try {
      entries = readdirSync(directory, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (matches.length >= 12 || totalBytes >= 60_000) return;
      const absolute = join(directory, entry.name);
      const relativePath = rel ? `${rel}/${entry.name}` : entry.name;
      try {
        if (lstatSync(absolute).isSymbolicLink()) continue;
        if (entry.isDirectory()) {
          if (!IGNORE_DIRS.has(entry.name)) walk(absolute, relativePath, depth + 1);
          continue;
        }
        if (!noteExtensions.has(extname(entry.name).toLowerCase())) continue;
        const stat = statSync(absolute);
        if (!stat.isFile() || stat.size > 20_000) continue;
        const content = readFileSync(absolute, "utf-8");
        if (normalizedQuery && !`${relativePath}\n${content}`.toLowerCase().includes(normalizedQuery)) continue;
        totalBytes += Buffer.byteLength(content, "utf8");
        matches.push({ path: relativePath, content });
      } catch {
        // Skip inaccessible files.
      }
    }
  };

  walk(info.workspacePath, "", 0);
  return matches;
}
