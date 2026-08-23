"use client";

import { useCallback, useEffect, useState } from "react";

export interface FsEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  size: number;
  modified: string;
  language?: string;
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

export interface WorkspaceState {
  root: string;
  workspace: string | null;
  workspacePath: string | null;
}

export function useServerProject() {
  const [context, setContext] = useState<ServerProjectContext | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceState | null>(null);
  const [loading, setLoading] = useState(false);

  const refreshWorkspace = useCallback(async () => {
    try {
      const response = await fetch("/api/gateway/fs/workspace");
      const data = await response.json();
      if (!data.ok) return undefined;
      const nextWorkspace = data.workspace as WorkspaceState;
      setWorkspace(nextWorkspace);
      if (nextWorkspace.workspace) {
        const detection = await fetch(`/api/gateway/fs/detect?path=${encodeURIComponent(nextWorkspace.workspace)}`);
        const detected = await detection.json();
        setContext(detected.ok ? detected.context as ServerProjectContext : null);
      } else {
        setContext(null);
      }
      return nextWorkspace;
    } catch {
      return undefined;
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void refreshWorkspace(), 0);
    return () => window.clearTimeout(timer);
  }, [refreshWorkspace]);

  const configureRoot = useCallback(async (path: string): Promise<string | null> => {
    setLoading(true);
    try {
      const response = await fetch("/api/gateway/fs/root", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path }),
      });
      const data = await response.json();
      if (!data.ok) return null;
      setWorkspace({ root: data.root, workspace: null, workspacePath: null });
      setContext(null);
      return data.root as string;
    } catch {
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const detect = useCallback(async (path: string): Promise<ServerProjectContext | null> => {
    setLoading(true);
    try {
      const response = await fetch(`/api/gateway/fs/detect?path=${encodeURIComponent(path)}`);
      const data = await response.json();
      return data.ok ? data.context as ServerProjectContext : null;
    } catch {
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const selectWorkspace = useCallback(async (path: string): Promise<ServerProjectContext | null> => {
    setLoading(true);
    try {
      const response = await fetch("/api/gateway/fs/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path }),
      });
      const data = await response.json();
      if (!data.ok) return null;
      setWorkspace(data.workspace);
      setContext(data.context);
      return data.context as ServerProjectContext;
    } catch {
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const clear = useCallback(async () => {
    try {
      await fetch("/api/gateway/fs/workspace", { method: "DELETE" });
    } finally {
      setContext(null);
      setWorkspace((current) => current ? { ...current, workspace: null, workspacePath: null } : null);
    }
  }, []);

  const toPromptContext = useCallback((project: ServerProjectContext | null): string => {
    if (!project) return "";
    const parts = [
      "PROJECT CONTEXT (from selected local workspace):",
      `- Root: ${project.rootName} (${project.rootPath})`,
      `- Language: ${project.language}`,
      `- Framework: ${project.framework}`,
      "- Guardrail: generated code may only be saved inside this selected workspace.",
    ];
    if (project.packageManager) parts.push(`- Package manager: ${project.packageManager}`);
    if (project.dependencies.length > 0) parts.push(`- Dependencies: ${project.dependencies.slice(0, 30).join(", ")}`);
    parts.push(`- Total files: ${project.fileCount}`, "", "FILE STRUCTURE (top 200 files):", "```", project.fileTree, "```");
    return parts.join("\n");
  }, []);

  const saveFile = useCallback(async (path: string, content: string): Promise<boolean> => {
    try {
      const response = await fetch("/api/gateway/fs/write", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path, content }),
      });
      const data = await response.json();
      return data.ok === true;
    } catch {
      return false;
    }
  }, []);

  return {
    context,
    workspace,
    loading,
    configureRoot,
    detect,
    selectWorkspace,
    clear,
    refreshWorkspace,
    toPromptContext,
    saveFile,
  };
}
