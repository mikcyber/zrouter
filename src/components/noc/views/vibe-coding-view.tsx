"use client";

import { useState, useRef, useCallback, useEffect, forwardRef, type InputHTMLAttributes } from "react";
import {
  Sparkles, Play, Square, Copy, Check, Download, RotateCw, Wand2, Zap,
  FolderOpen, Search, Globe, Image, Eye, Loader2, X, ChevronDown, ChevronRight,
  FileCode, Package, Server, Save, HardDrive, FileText, Github, NotebookText,
  ListChecks, CheckCircle2, Circle, RefreshCw,
} from "lucide-react";
import { ViewHeader } from "./view-header";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { vscDarkPlus } from "react-syntax-highlighter/dist/esm/styles/prism";
import { useProjectContext, type ProjectContext } from "@/hooks/use-project-context";
import { useServerProject } from "@/hooks/use-server-project";
import { ServerBrowser } from "./server-browser";
import { VibePreviewPanel } from "./vibe-preview-panel";
import { VibeActionConsolePanel } from "./vibe-action-console-panel";
import { VibeProjectIntelligencePanel } from "./vibe-project-intelligence-panel";
import { VibeBotAdminPanel } from "./vibe-bot-admin-panel";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";

type DirectoryInputProps = InputHTMLAttributes<HTMLInputElement> & {
  webkitdirectory?: string;
  directory?: string;
};

const DirectoryInput = forwardRef<HTMLInputElement, DirectoryInputProps>((props, ref) => {
  return <input ref={ref} {...props} />;
});
DirectoryInput.displayName = "DirectoryInput";

interface SkillDef {
  id: string;
  name: string;
  description: string;
  icon: string;
  category: string;
  endpoint: string;
  inputs: string[];
}

interface SkillResult {
  skillId: string;
  skillName: string;
  ok: boolean;
  data: any;
  error?: string;
}

interface PlannedTask {
  id: string;
  title: string;
  description: string;
  priority: "high" | "medium" | "low";
  files: string[];
  done?: boolean;
}

const EXAMPLES = [
  { label: "Go REST API", description: "Build a REST API in Go with gin framework, JWT auth middleware, and SQLite storage.", language: "go" },
  { label: "Python CLI", description: "Create a Python CLI tool using click that converts CSV to JSON.", language: "python" },
  { label: "React Hook", description: "Write a React hook useDebounce that debounces a value with configurable delay.", language: "typescript" },
  { label: "Rust struct", description: "Define a Rust struct for a BinaryTreeNode with generics and in-order traversal.", language: "rust" },
  { label: "SQL schema", description: "Design a PostgreSQL schema for a blog with users, posts, comments, tags.", language: "sql" },
  { label: "Docker compose", description: "Write docker-compose.yml for Next.js + PostgreSQL + Redis with healthchecks.", language: "yaml" },
];

const LANGUAGES = ["auto", "typescript", "javascript", "python", "go", "rust", "java", "csharp", "php", "ruby", "sql", "yaml", "bash"];

const SKILL_ICONS: Record<string, typeof Search> = {
  search: Search, globe: Globe, image: Image, eye: Eye, "file-text": FileText, github: Github, notebook: NotebookText,
};

export function VibeCodingView() {
  const { toast } = useToast();
  const [description, setDescription] = useState("");
  const [language, setLanguage] = useState("auto");
  const [streaming, setStreaming] = useState(false);
  const [code, setCode] = useState("");
  const [meta, setMeta] = useState<{ model?: string; tokens?: number; latencyMs?: number } | null>(null);
  const [copied, setCopied] = useState(false);

  // Project context (browser upload — for client-side folders)
  const { context: projectCtx, loading: projectLoading, loadFolder, clear: clearProject, toPromptContext, inputRef } = useProjectContext();

  // Server project context (reads actual VPS/Windows filesystem)
  const serverProj = useServerProject();
  const [browserOpen, setBrowserOpen] = useState(false);
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [savePath, setSavePath] = useState("");

  // Skills
  const [skills, setSkills] = useState<SkillDef[]>([]);
  const [enabledSkills, setEnabledSkills] = useState<Set<string>>(new Set());
  const [skillResults, setSkillResults] = useState<SkillResult[]>([]);
  const [skillSearchQuery, setSkillSearchQuery] = useState("");
  const [skillReadUrl, setSkillReadUrl] = useState("");
  const [skillImagePrompt, setSkillImagePrompt] = useState("");
  const [githubRepository, setGithubRepository] = useState("");
  const [notionPageId, setNotionPageId] = useState("");
  const [tasks, setTasks] = useState<PlannedTask[]>([]);
  const [taskPlanning, setTaskPlanning] = useState(false);
  const [autoTaskList, setAutoTaskList] = useState(true);
  const abortRef = useRef<AbortController | null>(null);

  // Load skills catalog
  useEffect(() => {
    fetch("/api/gateway/skills/list")
      .then((r) => r.json())
      .then((d) => setSkills(d.skills ?? []))
      .catch(() => {});
  }, []);

  const detectLang = (text: string): string => {
    if (language !== "auto") return language;
    const m = text.match(/```(\w+)/);
    return m ? m[1] : projectCtx?.language ?? "typescript";
  };

  const stripFence = (text: string): string => {
    const m = text.match(/```(?:\w+)?\s*\n([\s\S]*?)```/);
    if (m) return m[1];
    return text.replace(/^```(?:\w+)?\s*\n?/, "").replace(/```$/, "");
  };

  // ---------- Skill execution ----------
  const runSkills = useCallback(async (): Promise<string> => {
    if (enabledSkills.size === 0) return "";
    const results: SkillResult[] = [];
    const parts: string[] = [];

    for (const skillId of enabledSkills) {
      const skill = skills.find((s) => s.id === skillId);
      if (!skill) continue;
      try {
        let body: any = {};
        if (skillId === "web-search") {
          body.query = description.slice(0, 200);
        } else if (skillId === "web-read") {
          if (!skillReadUrl) continue;
          body.url = skillReadUrl;
        } else if (skillId === "image-gen") {
          if (!skillImagePrompt) continue;
          body.prompt = skillImagePrompt;
        } else if (skillId === "project-notes") {
          body.query = description.slice(0, 160);
        } else if (skillId === "github") {
          if (!githubRepository.trim()) continue;
          body.repository = githubRepository.trim();
        } else if (skillId === "notion") {
          if (!notionPageId.trim()) continue;
          body.pageId = notionPageId.trim();
        } else if (skillId === "vision") {
          continue; // needs image upload, skip in auto-run
        }

        const resp = await fetch(skill.endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const data = await resp.json();
        results.push({ skillId, skillName: skill.name, ok: data.ok ?? false, data, error: data.error });

        if (data.ok) {
          if (skillId === "web-search" && data.results?.length > 0) {
            parts.push(`WEB SEARCH RESULTS for "${body.query}":`);
            for (const r of data.results.slice(0, 5)) {
              parts.push(`- ${r.title}: ${r.snippet}\n  URL: ${r.url}`);
            }
          } else if (skillId === "web-read") {
            parts.push(`DOCUMENTATION CONTENT from ${body.url}:\n${(data.content ?? "").slice(0, 4000)}`);
          } else if (skillId === "project-notes") {
            parts.push(`LOCAL WORKSPACE NOTES:\n${(data.content ?? "").slice(0, 8000)}`);
          } else if (skillId === "github") {
            parts.push(`GITHUB REPOSITORY CONTEXT:\n${JSON.stringify(data.context ?? {}, null, 2).slice(0, 8000)}`);
          } else if (skillId === "notion") {
            parts.push(`NOTION PAGE CONTEXT:\n${(data.content ?? "").slice(0, 8000)}`);
          }
        }
      } catch (e: any) {
        results.push({ skillId, skillName: skill.name, ok: false, data: null, error: e.message });
      }
    }

    setSkillResults(results);
    return parts.join("\n\n");
  }, [enabledSkills, skills, description, skillReadUrl, skillImagePrompt, githubRepository, notionPageId]);

  const createTaskList = useCallback(async () => {
    if (!description.trim() || taskPlanning) return;
    setTaskPlanning(true);
    try {
      const projectContext = serverProj.context
        ? serverProj.toPromptContext(serverProj.context)
        : toPromptContext(projectCtx);
      const response = await fetch("/api/gateway/vibe/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: description.trim(), projectContext: projectContext || undefined }),
      });
      const data = await response.json();
      if (!data.ok || !Array.isArray(data.tasks)) throw new Error(data.error ?? "Task planning failed");
      setTasks(data.tasks.map((task: PlannedTask) => ({ ...task, done: false })));
    } catch (error: any) {
      toast({ variant: "destructive", title: "Task list unavailable", description: error.message });
    } finally {
      setTaskPlanning(false);
    }
  }, [description, taskPlanning, serverProj, toPromptContext, projectCtx, toast]);

  const toggleTask = (id: string) => setTasks((current) => current.map((task) => task.id === id ? { ...task, done: !task.done } : task));

  // ---------- Main generate ----------
  const run = useCallback(async () => {
    if (!description.trim() || streaming) return;
    setStreaming(true);
    setCode("");
    setMeta(null);
    setSkillResults([]);
    if (autoTaskList) void createTaskList();

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      // 1. Run enabled skills first (web-search, web-read, etc.)
      const skillContext = await runSkills();

      // 2. Build context strings — prefer server project context if set
      const projectContextStr = serverProj.context
        ? serverProj.toPromptContext(serverProj.context)
        : toPromptContext(projectCtx);

      // 3. Call vibe API with all context
      const resp = await fetch("/api/gateway/vibe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: description.trim(),
          language: language === "auto" ? undefined : language,
          projectContext: projectContextStr || undefined,
          skillContext: skillContext || undefined,
        }),
        signal: controller.signal,
      });

      if (!resp.ok || !resp.body) {
        const err = await resp.json().catch(() => ({ error: "Unknown" }));
        throw new Error(err.error ?? `HTTP ${resp.status}`);
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let accumulated = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const obj = JSON.parse(line.slice(6));
            if (obj.type === "delta") {
              accumulated += obj.content;
              setCode(stripFence(accumulated));
            } else if (obj.type === "done") {
              setMeta({ model: obj.model, tokens: obj.tokens, latencyMs: obj.latencyMs });
              toast({ title: "Code generated", description: `${obj.model} · ${obj.tokens} tokens · ${obj.latencyMs}ms` });
            } else if (obj.type === "error") {
              throw new Error(obj.message);
            }
          } catch {
            // partial
          }
        }
      }
    } catch (e: any) {
      if (e.name !== "AbortError") {
        toast({ variant: "destructive", title: "Vibe coding failed", description: e.message });
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  }, [description, language, streaming, toast, runSkills, toPromptContext, projectCtx, serverProj, autoTaskList, createTaskList]);

  const stop = () => { abortRef.current?.abort(); setStreaming(false); };

  const copy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const download = () => {
    const ext: Record<string, string> = {
      typescript: "ts", javascript: "js", python: "py", go: "go", rust: "rs",
      java: "java", csharp: "cs", php: "php", ruby: "rb", sql: "sql", yaml: "yml", bash: "sh",
    };
    const lang = detectLang(code);
    const blob = new Blob([code], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `vibe-output.${ext[lang] ?? "txt"}`; a.click();
    URL.revokeObjectURL(url);
  };

  const reset = () => { setCode(""); setMeta(null); setDescription(""); setSkillResults([]); setTasks([]); };

  const saveToServer = async () => {
    if (!code || !savePath.trim()) return;
    const ok = await serverProj.saveFile(savePath.trim(), code);
    if (ok) {
      toast({ title: "Saved to workspace", description: `${savePath} · ${code.length} bytes` });
      setSaveDialogOpen(false);
      setSavePath("");
    } else {
      toast({ variant: "destructive", title: "Save failed", description: "The file path must stay inside the selected workspace" });
    }
  };

  const selectServerFolder = async (path: string) => {
    const ctx = await serverProj.selectWorkspace(path);
    if (ctx) {
      toast({ title: "Workspace locked", description: `${ctx.framework} · ${ctx.language} · ${ctx.fileCount} files` });
      const ext = ctx.language === "typescript" ? "ts" : ctx.language === "python" ? "py" : ctx.language === "go" ? "go" : "txt";
      setSavePath(`generated.${ext}`);
    } else {
      toast({ variant: "destructive", title: "Cannot select workspace", description: "Choose a folder inside the approved local root" });
    }
  };

  const toggleSkill = (id: string) => {
    setEnabledSkills((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  return (
    <div className="space-y-3">
      <ViewHeader
        icon={Sparkles}
        title="Vibe Coding"
        subtitle="Local-workspace code generation — one selected project folder, automatic tasks, and focused AI skills"
        badge={{ text: "VIBE", tone: "violet" }}
        actions={
          <div className="flex items-center gap-2">
            {projectCtx && (
              <Badge className="border-0 bg-[var(--noc-green)]/15 text-[var(--noc-green)]">
                <FolderOpen className="mr-1 h-3 w-3" /> {projectCtx.rootName} · {projectCtx.framework}
              </Badge>
            )}
            {meta && (
              <div className="flex items-center gap-1.5 text-[10px] text-[var(--muted-foreground)]">
                <span className="font-mono">{meta.model}</span>
                <span>·</span>
                <span className="font-mono">{meta.tokens} tok</span>
              </div>
            )}
          </div>
        }
      />

      {/* Context bar: project + skills */}
      <div className="grid gap-3 lg:grid-cols-2">
        {/* Project context panel */}
        <div className="noc-panel p-3">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FolderOpen className="h-4 w-4 text-[var(--noc-cyan)]" />
              <span className="text-[11px] font-bold uppercase tracking-wide text-white">Project Context</span>
              {serverProj.context && (
                <Badge className="ml-1 border-0 bg-[var(--noc-green)]/15 px-1.5 py-0 text-[9px] text-[var(--noc-green)]">
                  <Server className="mr-0.5 h-2.5 w-2.5" /> SERVER
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-1">
              {serverProj.context ? (
                <Button size="sm" variant="ghost" onClick={() => void serverProj.clear()} className="h-6 px-2 text-[10px] text-[var(--muted-foreground)] hover:text-white">
                  <X className="h-3 w-3" /> Unlock workspace
                </Button>
              ) : (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setBrowserOpen(true)}
                    className="h-6 border-[var(--noc-green)]/30 bg-[var(--noc-green)]/10 px-2 text-[10px] text-[var(--noc-green)] hover:bg-[var(--noc-green)]/20"
                  >
                    <Server className="mr-1 h-3 w-3" /> Select local folder
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => inputRef.current?.click()}
                    disabled={projectLoading}
                    className="h-6 border-[var(--noc-cyan)]/30 bg-[var(--noc-cyan)]/10 px-2 text-[10px] text-[var(--noc-cyan)] hover:bg-[var(--noc-cyan)]/20"
                  >
                    {projectLoading ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <FolderOpen className="mr-1 h-3 w-3" />}
                    Import snapshot
                  </Button>
                </>
              )}
            </div>
            <DirectoryInput
              ref={inputRef}
              type="file"
              webkitdirectory=""
              directory=""
              multiple
              className="hidden"
              onChange={(e) => e.target.files && loadFolder(e.target.files)}
            />
          </div>
          {(() => {
            const ctx = serverProj.context;
            const isServer = !!ctx;
            const display = ctx ?? projectCtx;
            if (!display) {
              return (
                <p className="text-[10px] text-[var(--muted-foreground)]">
                  Select a local project folder on the machine running Z.ROUTER, then Vibe Coding will detect its language, framework, and dependencies.
                  <br />
                  <span className="text-[var(--noc-green)]">Select local folder</span> locks one target workspace; generated files cannot be written outside it. Import snapshot is read-only context from your browser.
                </p>
              );
            }
            const deps = isServer ? (ctx as any).dependencies : (display as any).dependencies ?? [];
            const fileCount = isServer ? (ctx as any).fileCount : (display as any).totalFiles ?? 0;
            const fileTree = isServer ? (ctx as any).fileTree : (display as any).fileTree ?? "";
            const rootName = isServer ? (ctx as any).rootName : (display as any).rootName ?? "";
            return (
              <div className="space-y-1.5 text-[11px]">
                {isServer && (
                  <div className="flex items-center gap-1 text-[9px] text-[var(--noc-green)]">
                    <HardDrive className="h-3 w-3" />
                    <span className="font-mono">Workspace: {(ctx as any).rootPath || "."}</span>
                  </div>
                )}
                <div className="flex flex-wrap gap-1.5">
                  <span className="rounded bg-[var(--noc-panel-2)] px-1.5 py-0.5 text-[var(--noc-cyan)]">{(display as any).framework}</span>
                  <span className="rounded bg-[var(--noc-panel-2)] px-1.5 py-0.5 text-white/70">{(display as any).language}</span>
                  {(display as any).packageManager && (
                    <span className="rounded bg-[var(--noc-panel-2)] px-1.5 py-0.5 text-white/70">{(display as any).packageManager}</span>
                  )}
                  <span className="rounded bg-[var(--noc-panel-2)] px-1.5 py-0.5 text-[var(--muted-foreground)]">{fileCount} files</span>
                </div>
                {deps.length > 0 && (
                  <div>
                    <span className="text-[9px] uppercase text-[var(--muted-foreground)]">Dependencies ({deps.length})</span>
                    <div className="mt-0.5 flex flex-wrap gap-1">
                      {deps.slice(0, 15).map((d: string) => (
                        <span key={d} className="rounded bg-white/5 px-1 py-0.5 font-mono text-[9px] text-white/60">{d}</span>
                      ))}
                      {deps.length > 15 && <span className="text-[9px] text-[var(--muted-foreground)]">+{deps.length - 15} more</span>}
                    </div>
                  </div>
                )}
                <details className="mt-1">
                  <summary className="cursor-pointer text-[10px] text-[var(--noc-cyan)] hover:underline">File structure ({fileCount} files)</summary>
                  <pre className="noc-scroll mt-1 max-h-32 overflow-auto rounded bg-[var(--noc-panel-2)] p-2 font-mono text-[9px] leading-tight text-white/50">{fileTree}</pre>
                </details>
              </div>
            );
          })()}
        </div>

        {/* Skills panel */}
        <div className="noc-panel p-3">
          <div className="mb-2 flex items-center gap-2">
            <Zap className="h-4 w-4 text-[var(--noc-amber)]" />
            <span className="text-[11px] font-bold uppercase tracking-wide text-white">AI Skills</span>
            <span className="ml-auto text-[9px] text-[var(--muted-foreground)]">{enabledSkills.size} enabled</span>
          </div>
          {skills.length === 0 ? (
            <p className="text-[10px] text-[var(--muted-foreground)]">Loading skills...</p>
          ) : (
            <div className="space-y-1">
              {skills.map((skill) => {
                const Icon = SKILL_ICONS[skill.icon] ?? Zap;
                const enabled = enabledSkills.has(skill.id);
                return (
                  <div key={skill.id} className="rounded-md border border-[var(--noc-border-soft)] bg-[var(--noc-panel-2)] p-2">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => toggleSkill(skill.id)}
                        className={`flex items-center gap-2 text-left ${enabled ? "text-[var(--noc-amber)]" : "text-white/70"}`}
                      >
                        <span className={`grid h-5 w-5 place-items-center rounded ${enabled ? "bg-[var(--noc-amber)]/15" : "bg-white/5"}`}>
                          <Icon className="h-3 w-3" />
                        </span>
                        <span className="text-[11px] font-medium">{skill.name}</span>
                      </button>
                      <span className="ml-auto">
                        <span className={`h-3 w-5 rounded-full ${enabled ? "bg-[var(--noc-amber)]" : "bg-white/10"} relative transition-colors`}>
                          <span className={`absolute top-0.5 h-2 w-2 rounded-full bg-white transition-all ${enabled ? "left-2.5" : "left-0.5"}`} />
                        </span>
                      </span>
                    </div>
                    {enabled && (
                      <div className="mt-1.5 pl-7">
                        <p className="text-[9px] text-[var(--muted-foreground)]">{skill.description}</p>
                        {skill.id === "web-read" && (
                          <input
                            type="url"
                            placeholder="https://docs.example.com/api"
                            value={skillReadUrl}
                            onChange={(e) => setSkillReadUrl(e.target.value)}
                            className="mt-1 w-full rounded border border-[var(--noc-border)] bg-[var(--noc-bg)] px-2 py-1 text-[10px] text-white placeholder:text-[var(--muted-foreground)]/50 focus:border-[var(--noc-amber)]/40 focus:outline-none"
                          />
                        )}
                        {skill.id === "image-gen" && (
                          <input
                            type="text"
                            placeholder="UI mockup of a dashboard..."
                            value={skillImagePrompt}
                            onChange={(e) => setSkillImagePrompt(e.target.value)}
                            className="mt-1 w-full rounded border border-[var(--noc-border)] bg-[var(--noc-bg)] px-2 py-1 text-[10px] text-white placeholder:text-[var(--muted-foreground)]/50 focus:border-[var(--noc-amber)]/40 focus:outline-none"
                          />
                        )}
                        {skill.id === "project-notes" && (
                          <p className="mt-1 text-[9px] text-[var(--noc-green)]">Reads only bounded .md, .mdx, and .txt files inside the selected workspace.</p>
                        )}
                        {skill.id === "github" && (
                          <input
                            type="text"
                            placeholder="owner/repository"
                            value={githubRepository}
                            onChange={(e) => setGithubRepository(e.target.value)}
                            className="mt-1 w-full rounded border border-[var(--noc-border)] bg-[var(--noc-bg)] px-2 py-1 font-mono text-[10px] text-white placeholder:text-[var(--muted-foreground)]/50 focus:border-[var(--noc-amber)]/40 focus:outline-none"
                          />
                        )}
                        {skill.id === "notion" && (
                          <>
                            <input
                              type="text"
                              placeholder="Notion page ID"
                              value={notionPageId}
                              onChange={(e) => setNotionPageId(e.target.value)}
                              className="mt-1 w-full rounded border border-[var(--noc-border)] bg-[var(--noc-bg)] px-2 py-1 font-mono text-[10px] text-white placeholder:text-[var(--muted-foreground)]/50 focus:border-[var(--noc-amber)]/40 focus:outline-none"
                            />
                            <p className="mt-1 text-[9px] text-[var(--noc-amber)]">Requires NOTION_TOKEN on the Z.ROUTER server. The token is never entered in the browser.</p>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <VibeProjectIntelligencePanel workspaceSelected={Boolean(serverProj.context)} />
      <VibeBotAdminPanel />
      <VibePreviewPanel workspaceSelected={Boolean(serverProj.context)} />
      <VibeActionConsolePanel workspaceSelected={Boolean(serverProj.context)} />

      {/* Skill results (if any) */}
      {skillResults.length > 0 && (
        <div className="noc-panel p-3">
          <div className="mb-2 flex items-center gap-2">
            <Search className="h-3.5 w-3.5 text-[var(--noc-violet)]" />
            <span className="text-[11px] font-bold uppercase tracking-wide text-white">Skill Results</span>
          </div>
          <div className="space-y-2">
            {skillResults.map((r, i) => (
              <div key={i} className={`rounded-md border p-2 text-[10px] ${r.ok ? "border-[var(--noc-green)]/20 bg-[var(--noc-green)]/[0.04]" : "border-[var(--noc-red)]/20 bg-[var(--noc-red)]/[0.04]"}`}>
                <div className="flex items-center gap-1.5">
                  <span className={`h-1.5 w-1.5 rounded-full ${r.ok ? "bg-[var(--noc-green)]" : "bg-[var(--noc-red)]"}`} />
                  <span className="font-semibold text-white">{r.skillName}</span>
                  <span className={`ml-auto ${r.ok ? "text-[var(--noc-green)]" : "text-[var(--noc-red)]"}`}>{r.ok ? "OK" : "FAILED"}</span>
                </div>
                {r.ok && r.data?.results && (
                  <div className="mt-1 space-y-0.5 pl-3">
                    {r.data.results.slice(0, 4).map((res: any, j: number) => (
                      <div key={j} className="text-[9px] text-white/70">
                        <span className="text-[var(--noc-cyan)]">•</span> {res.title}
                        <span className="ml-1 text-[var(--muted-foreground)]">{res.url}</span>
                      </div>
                    ))}
                  </div>
                )}
                {r.error && <p className="mt-0.5 text-[var(--noc-red)]">{r.error}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {(tasks.length > 0 || taskPlanning) && (
        <div className="noc-panel p-3">
          <div className="mb-2 flex items-center gap-2">
            <ListChecks className="h-4 w-4 text-[var(--noc-green)]" />
            <span className="text-[11px] font-bold uppercase tracking-wide text-white">Automatic task list</span>
            <span className="text-[9px] text-[var(--muted-foreground)]">{tasks.filter((task) => task.done).length}/{tasks.length} complete</span>
            <Button size="sm" variant="ghost" onClick={() => void createTaskList()} disabled={taskPlanning || !description.trim()} className="ml-auto h-6 px-2 text-[10px] text-[var(--noc-cyan)] hover:text-white">
              {taskPlanning ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <RefreshCw className="mr-1 h-3 w-3" />} Refresh plan
            </Button>
          </div>
          {taskPlanning && tasks.length === 0 ? (
            <div className="flex items-center gap-2 py-3 text-[11px] text-[var(--muted-foreground)]"><Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--noc-green)]" /> Planning implementation steps from the request and workspace...</div>
          ) : (
            <div className="space-y-1.5">
              {tasks.map((task, index) => (
                <button key={task.id} onClick={() => toggleTask(task.id)} className="flex w-full items-start gap-2 rounded-md border border-[var(--noc-border-soft)] bg-[var(--noc-panel-2)] p-2 text-left hover:border-[var(--noc-green)]/35">
                  {task.done ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--noc-green)]" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-white/35" />}
                  <span className="min-w-0 flex-1">
                    <span className={`block text-[11px] font-medium ${task.done ? "text-white/45 line-through" : "text-white/90"}`}>{index + 1}. {task.title}</span>
                    <span className="mt-0.5 block text-[10px] text-[var(--muted-foreground)]">{task.description}</span>
                    {task.files.length > 0 && <span className="mt-1 block font-mono text-[9px] text-[var(--noc-cyan)]">{task.files.join(" · ")}</span>}
                  </span>
                  <span className={`rounded px-1.5 py-0.5 text-[9px] ${task.priority === "high" ? "bg-[var(--noc-red)]/15 text-[var(--noc-red)]" : task.priority === "low" ? "bg-white/5 text-white/55" : "bg-[var(--noc-amber)]/15 text-[var(--noc-amber)]"}`}>{task.priority}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main: input + output */}
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        {/* Left: input */}
        <div className="space-y-3">
          <div className="noc-panel p-4">
            <div className="mb-2 flex items-center gap-2">
              <Wand2 className="h-4 w-4 text-[var(--noc-violet)]" />
              <span className="text-[12px] font-bold uppercase tracking-wide text-white">Describe the code</span>
            </div>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={5}
              placeholder="e.g. Add a user authentication endpoint to my existing project..."
              className="resize-none border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[13px] text-white/90 placeholder:text-[var(--muted-foreground)]/60 focus-visible:border-[var(--noc-violet)]/50 focus-visible:ring-[var(--noc-violet)]/20"
              disabled={streaming}
            />
            <div className="mt-2 flex items-center gap-2">
              <span className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">Language</span>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                disabled={streaming}
                className="rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-2 py-1 text-[11px] text-white focus:outline-none"
              >
                {LANGUAGES.map((l) => <option key={l} value={l}>{l === "auto" ? `auto-detect${projectCtx ? ` (${projectCtx.language})` : ""}` : l}</option>)}
              </select>
              <button type="button" onClick={() => setAutoTaskList((value) => !value)} className={`ml-auto flex items-center gap-1 rounded px-1.5 py-1 text-[10px] ${autoTaskList ? "bg-[var(--noc-green)]/15 text-[var(--noc-green)]" : "bg-white/5 text-[var(--muted-foreground)]"}`}>
                <ListChecks className="h-3 w-3" /> Auto task list {autoTaskList ? "on" : "off"}
              </button>
            </div>
            <div className="mt-3 flex items-center gap-2">
              {!streaming ? (
                <Button onClick={run} disabled={!description.trim()} className="border-[var(--noc-violet)]/40 bg-[var(--noc-violet)]/15 text-[var(--noc-violet)] hover:bg-[var(--noc-violet)]/25 disabled:opacity-40">
                  <Play className="mr-1.5 h-3.5 w-3.5" /> Generate
                </Button>
              ) : (
                <Button onClick={stop} variant="destructive" className="border-[var(--noc-red)]/40 bg-[var(--noc-red)]/15 text-[var(--noc-red)] hover:bg-[var(--noc-red)]/25">
                  <Square className="mr-1.5 h-3.5 w-3.5" /> Stop
                </Button>
              )}
              {code && !streaming && (
                <>
                  <Button onClick={copy} variant="outline" className="border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-white/80 hover:text-white">
                    {copied ? <Check className="mr-1.5 h-3.5 w-3.5 text-[var(--noc-green)]" /> : <Copy className="mr-1.5 h-3.5 w-3.5" />}
                    {copied ? "Copied" : "Copy"}
                  </Button>
                  {serverProj.context && (
                    <Button onClick={() => setSaveDialogOpen(true)} className="border-[var(--noc-green)]/40 bg-[var(--noc-green)]/15 text-[var(--noc-green)] hover:bg-[var(--noc-green)]/25">
                      <Save className="mr-1.5 h-3.5 w-3.5" /> Save to workspace
                    </Button>
                  )}
                  <Button onClick={download} variant="outline" className="border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-white/80 hover:text-white">
                    <Download className="mr-1.5 h-3.5 w-3.5" /> Download
                  </Button>
                  <Button onClick={reset} variant="ghost" className="text-[var(--muted-foreground)] hover:text-white">
                    <RotateCw className="mr-1.5 h-3.5 w-3.5" /> Clear
                  </Button>
                </>
              )}
            </div>
          </div>

          {/* Examples */}
          <div className="noc-panel p-3">
            <div className="mb-1.5 flex items-center gap-2">
              <Zap className="h-3.5 w-3.5 text-[var(--noc-amber)]" />
              <span className="text-[11px] font-bold uppercase tracking-wide text-white">Quick examples</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {EXAMPLES.map((ex) => (
                <button key={ex.label} onClick={() => { setDescription(ex.description); setLanguage(ex.language); }} disabled={streaming}
                  className="rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-2.5 py-1.5 text-left text-[11px] font-medium text-white/80 transition-colors hover:border-[var(--noc-violet)]/40 hover:text-[var(--noc-violet)] disabled:opacity-40">
                  {ex.label}<span className="ml-1 text-[9px] text-[var(--muted-foreground)]">{ex.language}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: code output */}
        <div className="noc-panel flex min-h-[450px] flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--noc-border)] px-4 py-2.5">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[var(--noc-violet)]" />
              <span className="text-[12px] font-bold tracking-wide text-white">GENERATED CODE</span>
              {streaming && <Badge className="border-0 bg-[var(--noc-violet)]/20 text-[var(--noc-violet)]"><span className="noc-pulse mr-1 h-1.5 w-1.5 rounded-full bg-[var(--noc-violet)]" /> streaming</Badge>}
            </div>
            {code && !streaming && <span className="font-mono text-[10px] text-[var(--muted-foreground)]">{code.split("\n").length} lines · {code.length} chars</span>}
          </div>
          <div className="noc-scroll min-h-[400px] flex-1 overflow-auto bg-[#0d1117]">
            {code ? (
              <SyntaxHighlighter language={detectLang(code)} style={vscDarkPlus} customStyle={{ margin: 0, background: "transparent", padding: "16px", fontSize: "12px", lineHeight: "1.6" }} showLineNumbers lineNumberStyle={{ color: "#3a4a5d", minWidth: "2.5em" }}>
                {code}
              </SyntaxHighlighter>
            ) : streaming ? (
              <div className="flex h-full items-center justify-center p-8">
                <div className="flex items-center gap-2 text-[var(--noc-violet)]">
                  <span className="noc-pulse h-2 w-2 rounded-full bg-[var(--noc-violet)]" />
                  <span className="text-[12px]">{enabledSkills.size > 0 ? "Running skills, then generating..." : "Waiting for first token..."}</span>
                </div>
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                <Sparkles className="h-10 w-10 text-[var(--noc-violet)]/40" strokeWidth={1.4} />
                <p className="mt-3 text-[13px] font-medium text-white/70">Describe what you want to build</p>
                <p className="mt-1 text-[11px] text-[var(--muted-foreground)]">
                  {projectCtx ? `Code will match your ${projectCtx.framework} project` : "Open a project folder for context-aware generation"}
                  {enabledSkills.size > 0 ? ` · ${enabledSkills.size} skill${enabledSkills.size > 1 ? "s" : ""} enabled` : ""}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Server folder browser dialog */}
          <ServerBrowser
            open={browserOpen}
            onOpenChange={setBrowserOpen}
            onSelect={selectServerFolder}
            onConfigureRoot={serverProj.configureRoot}
          />

      {/* Save to server dialog */}
      <Dialog open={saveDialogOpen} onOpenChange={setSaveDialogOpen}>
        <DialogContent className="max-w-md border-[var(--noc-border)] bg-[var(--noc-panel)]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[14px] text-white">
              <Save className="h-4 w-4 text-[var(--noc-green)]" />
              Save to selected workspace
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-white/80">File path (relative to selected workspace)</label>
              <input
                type="text"
                value={savePath}
                onChange={(e) => setSavePath(e.target.value)}
                placeholder="src/generated.ts"
                className="w-full rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-3 py-2 font-mono text-[12px] text-white placeholder:text-[var(--muted-foreground)]/50 focus:border-[var(--noc-green)]/40 focus:outline-none"
              />
              <p className="mt-1 text-[10px] text-[var(--muted-foreground)]">
                {code.length} chars · {code.split("\n").length} lines
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <Button variant="outline" onClick={() => setSaveDialogOpen(false)} className="border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-white/80 hover:text-white">
                Cancel
              </Button>
              <Button onClick={saveToServer} disabled={!savePath.trim()} className="border-[var(--noc-green)]/40 bg-[var(--noc-green)]/15 text-[var(--noc-green)] hover:bg-[var(--noc-green)]/25 disabled:opacity-40">
                <Save className="mr-1.5 h-3.5 w-3.5" /> Save File
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
