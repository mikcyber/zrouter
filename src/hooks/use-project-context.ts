"use client";

// Z.ROUTER — Project context hook
// Reads a selected folder via the File System Access API (webkitdirectory),
// detects language/framework/dependencies, and builds a context object
// that Vibe Coding can prepend to generation prompts.

import { useState, useCallback, useRef } from "react";

export interface ProjectFile {
  path: string;
  size: number;
  language: string;
}

export interface ProjectContext {
  rootName: string;
  language: string;
  framework: string;
  packageManager: string;
  dependencies: string[];
  devDependencies: string[];
  files: ProjectFile[];
  fileTree: string;
  totalFiles: number;
  detectedAt: string;
}

// ---------- Language/framework detection ----------

const LANG_BY_EXT: Record<string, string> = {
  ".ts": "typescript", ".tsx": "typescript", ".js": "javascript", ".jsx": "javascript",
  ".py": "python", ".go": "go", ".rs": "rust", ".java": "java", ".kt": "kotlin",
  ".cs": "csharp", ".php": "php", ".rb": "ruby", ".swift": "swift",
  ".c": "c", ".cpp": "cpp", ".h": "c", ".hpp": "cpp",
  ".sql": "sql", ".html": "html", ".css": "css", ".scss": "scss",
  ".yaml": "yaml", ".yml": "yaml", ".json": "json", ".toml": "toml",
  ".md": "markdown", ".sh": "bash", ".dockerfile": "dockerfile",
};

const IGNORE_DIRS = new Set([
  "node_modules", ".git", ".next", "dist", "build", ".cache", "vendor",
  "__pycache__", ".venv", "venv", "env", ".idea", ".vscode", "target",
  "bin", "obj", ".gradle", ".mvn", "coverage", ".nuxt", ".output",
]);

const IGNORE_EXTS = new Set([
  ".log", ".lock", ".png", ".jpg", ".jpeg", ".gif", ".ico", ".svg",
  ".woff", ".woff2", ".ttf", ".eot", ".mp4", ".mp3", ".zip", ".tar",
  ".gz", ".rar", ".pdf", ".exe", ".dll", ".so", ".dylib", ".bin",
]);

function extOf(filename: string): string {
  const m = filename.match(/\.[^.]+$/);
  return m ? m[0].toLowerCase() : "";
}

function detectLanguage(files: ProjectFile[]): string {
  const counts = new Map<string, number>();
  for (const f of files) {
    if (f.language) counts.set(f.language, (counts.get(f.language) ?? 0) + 1);
  }
  // weight code files higher
  const codeLangs = ["typescript", "javascript", "python", "go", "rust", "java", "csharp", "php", "ruby", "c", "cpp"];
  let best = "unknown";
  let bestCount = 0;
  for (const [lang, count] of counts) {
    if (codeLangs.includes(lang) && count > bestCount) {
      best = lang;
      bestCount = count;
    }
  }
  return best;
}

function parsePackageJson(content: string): { deps: string[]; devDeps: string[]; framework: string } {
  try {
    const pkg = JSON.parse(content);
    const deps = Object.keys(pkg.dependencies ?? {});
    const devDeps = Object.keys(pkg.devDependencies ?? {});
    let framework = "Node.js";
    if (deps.includes("next") || devDeps.includes("next")) framework = "Next.js";
    else if (deps.includes("react") || devDeps.includes("react")) framework = "React";
    else if (deps.includes("vue")) framework = "Vue";
    else if (deps.includes("@nestjs/core")) framework = "NestJS";
    else if (deps.includes("express")) framework = "Express";
    else if (deps.includes("fastify")) framework = "Fastify";
    else if (deps.includes("svelte")) framework = "Svelte";
    else if (deps.includes("@angular/core")) framework = "Angular";
    return { deps, devDeps, framework };
  } catch {
    return { deps: [], devDeps: [], framework: "Node.js" };
  }
}

function detectFramework(files: ProjectFile[], fileContents: Map<string, string>): { framework: string; packageManager: string; deps: string[]; devDeps: string[] } {
  const pkgJson = fileContents.get("package.json");
  if (pkgJson) {
    const { deps, devDeps, framework } = parsePackageJson(pkgJson);
    let pm = "npm";
    if (fileContents.has("bun.lockb") || fileContents.has("bun.lock")) pm = "bun";
    else if (fileContents.has("pnpm-lock.yaml")) pm = "pnpm";
    else if (fileContents.has("yarn.lock")) pm = "yarn";
    return { framework, packageManager: pm, deps, devDeps: deps };
  }
  if (fileContents.has("go.mod")) return { framework: "Go", packageManager: "go mod", deps: [], devDeps: [] };
  if (fileContents.has("requirements.txt") || fileContents.has("pyproject.toml")) {
    let fw = "Python";
    const reqs = fileContents.get("requirements.txt") ?? "";
    if (reqs.includes("django")) fw = "Django";
    else if (reqs.includes("fastapi")) fw = "FastAPI";
    else if (reqs.includes("flask")) fw = "Flask";
    return { framework: fw, packageManager: "pip", deps: [], devDeps: [] };
  }
  if (fileContents.has("Cargo.toml")) return { framework: "Rust", packageManager: "cargo", deps: [], devDeps: [] };
  if (fileContents.has("pom.xml")) return { framework: "Java/Maven", packageManager: "maven", deps: [], devDeps: [] };
  if (fileContents.has("build.gradle") || fileContents.has("build.gradle.kts")) return { framework: "Java/Gradle", packageManager: "gradle", deps: [], devDeps: [] };
  if (fileContents.has("composer.json")) return { framework: "PHP/Composer", packageManager: "composer", deps: [], devDeps: [] };
  if (fileContents.has("Gemfile")) return { framework: "Ruby/Bundler", packageManager: "bundler", deps: [], devDeps: [] };
  return { framework: detectLanguage(files), packageManager: "", deps: [], devDeps: [] };
}

function buildFileTree(files: ProjectFile[], rootName: string): string {
  // Build a simple tree string
  const paths = files.map((f) => f.path).sort();
  const lines: string[] = [`${rootName}/`];
  const stack: string[] = [];
  for (const p of paths.slice(0, 200)) {
    const parts = p.split("/");
    let prefix = "";
    let depth = 0;
    while (depth < parts.length - 1 && stack[depth] === parts[depth]) {
      prefix += "  ";
      depth++;
    }
    for (; depth < parts.length - 1; depth++) {
      stack[depth] = parts[depth];
      lines.push(`${prefix}  ${parts[depth]}/`);
      prefix += "  ";
    }
    lines.push(`${prefix}  ${parts[parts.length - 1]}`);
  }
  if (paths.length > 200) lines.push(`... and ${paths.length - 200} more files`);
  return lines.join("\n");
}

// ---------- Hook ----------

export function useProjectContext() {
  const [context, setContext] = useState<ProjectContext | null>(null);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadFolder = useCallback(async (fileList: FileList) => {
    setLoading(true);
    try {
      const files: ProjectFile[] = [];
      const fileContents = new Map<string, string>();
      const rootName = fileList[0]?.webkitRelativePath?.split("/")[0] ?? "project";
      let totalFiles = 0;

      for (const file of Array.from(fileList)) {
        const path = file.webkitRelativePath?.replace(`${rootName}/`, "") ?? file.name;
        if (!path) continue;

        // skip ignored dirs
        const parts = path.split("/");
        if (parts.some((p) => IGNORE_DIRS.has(p))) continue;

        const ext = extOf(file.name);
        if (IGNORE_EXTS.has(ext)) continue;

        totalFiles++;
        const lang = LANG_BY_EXT[ext] ?? "";
        files.push({ path, size: file.size, language: lang });

        // read key config files (small ones)
        const isConfig = [
          "package.json", "go.mod", "requirements.txt", "pyproject.toml",
          "Cargo.toml", "pom.xml", "build.gradle", "build.gradle.kts",
          "composer.json", "Gemfile", "bun.lockb", "bun.lock",
          "pnpm-lock.yaml", "yarn.lock", "tsconfig.json",
        ].includes(file.name);

        if (isConfig && file.size < 100_000) {
          try {
            const text = await file.text();
            fileContents.set(file.name, text);
          } catch {
            // skip binary
          }
        }
      }

      const { framework, packageManager, deps, devDeps } = detectFramework(files, fileContents);
      const language = detectLanguage(files);
      const fileTree = buildFileTree(files, rootName);

      setContext({
        rootName,
        language,
        framework,
        packageManager,
        dependencies: deps,
        devDependencies: devDeps,
        files: files.slice(0, 500),
        fileTree,
        totalFiles,
        detectedAt: new Date().toISOString(),
      });
    } finally {
      setLoading(false);
    }
  }, []);

  const clear = useCallback(() => setContext(null), []);

  // Build a prompt context string for the AI
  const toPromptContext = useCallback((ctx: ProjectContext | null): string => {
    if (!ctx) return "";
    const parts: string[] = [
      `PROJECT CONTEXT:`,
      `- Root: ${ctx.rootName}`,
      `- Language: ${ctx.language}`,
      `- Framework: ${ctx.framework}`,
    ];
    if (ctx.packageManager) parts.push(`- Package manager: ${ctx.packageManager}`);
    if (ctx.dependencies.length > 0) parts.push(`- Dependencies: ${ctx.dependencies.slice(0, 30).join(", ")}`);
    parts.push(`- Total files: ${ctx.totalFiles}`);
    parts.push(``, `FILE STRUCTURE (top 200 files):`, "```", ctx.fileTree, "```");
    return parts.join("\n");
  }, []);

  return { context, loading, loadFolder, clear, toPromptContext, inputRef };
}
