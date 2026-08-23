"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, ChevronRight, FileCode, Folder, Loader2, RefreshCw, Settings2, ShieldCheck } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

interface FsEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  size: number;
  language?: string;
}

interface ServerBrowserProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (path: string) => void;
  onConfigureRoot: (path: string) => Promise<string | null>;
}

export function ServerBrowser({ open, onOpenChange, onSelect, onConfigureRoot }: ServerBrowserProps) {
  const { toast } = useToast();
  const [currentPath, setCurrentPath] = useState("");
  const [entries, setEntries] = useState<FsEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [root, setRoot] = useState("");
  const [rootEditorOpen, setRootEditorOpen] = useState(false);
  const [rootDraft, setRootDraft] = useState("");
  const [savingRoot, setSavingRoot] = useState(false);

  const load = useCallback(async (path: string) => {
    setLoading(true);
    try {
      const response = await fetch(`/api/gateway/fs/list?path=${encodeURIComponent(path)}`);
      const data = await response.json();
      if (!data.ok) throw new Error(data.error ?? "Unable to read the selected folder");
      setEntries(data.entries);
      setRoot(data.root);
      setRootDraft(data.root);
      setCurrentPath(path);
    } catch (error: any) {
      toast({ variant: "destructive", title: "Cannot read local folder", description: error.message });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => void load(""), 0);
    return () => window.clearTimeout(timer);
  }, [open, load]);

  const saveRoot = async () => {
    setSavingRoot(true);
    try {
      const configured = await onConfigureRoot(rootDraft.trim());
      if (!configured) throw new Error("Use an existing absolute local folder path");
      setRootEditorOpen(false);
      setCurrentPath("");
      setEntries([]);
      await load("");
      toast({ title: "Local root configured", description: configured });
    } catch (error: any) {
      toast({ variant: "destructive", title: "Root was not changed", description: error.message });
    } finally {
      setSavingRoot(false);
    }
  };

  const goUp = () => {
    if (!currentPath) return;
    const parts = currentPath.split("/");
    parts.pop();
    void load(parts.join("/"));
  };

  const langColor: Record<string, string> = {
    typescript: "var(--noc-cyan)", javascript: "var(--noc-amber)", python: "var(--noc-green)",
    go: "var(--noc-cyan)", rust: "var(--noc-amber)", java: "var(--noc-red)",
    json: "var(--noc-violet)", markdown: "var(--muted-foreground)",
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl border-[var(--noc-border)] bg-[var(--noc-panel)] p-0">
        <DialogHeader className="border-b border-[var(--noc-border)] px-4 py-3">
          <DialogTitle className="flex items-center gap-2 text-[14px] text-white">
            <Folder className="h-4 w-4 text-[var(--noc-cyan)]" />
            Select Local Project Folder
          </DialogTitle>
          <p className="text-[11px] text-[var(--muted-foreground)]">
            Approved root: <span className="font-mono text-[var(--noc-cyan)]">{root || "loading..."}</span>
          </p>
        </DialogHeader>

        <div className="mx-3 mt-3 flex items-start gap-2 rounded-md border border-[var(--noc-green)]/20 bg-[var(--noc-green)]/[0.05] px-3 py-2 text-[10px] text-white/75">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--noc-green)]" />
          <p>After selection, this folder becomes the Vibe Coding workspace. Generated code can be saved only inside this folder; traversal and symlink escapes are rejected.</p>
        </div>

        <div className="mt-3 flex items-center gap-2 border-y border-[var(--noc-border)] px-3 py-2">
          <Button size="sm" variant="ghost" onClick={() => void load("")} className="h-7 px-2 text-[11px] text-[var(--muted-foreground)] hover:text-white">Root</Button>
          {currentPath && (
            <>
              <ChevronRight className="h-3 w-3 text-[var(--muted-foreground)]" />
              <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-white/80">{currentPath}</span>
              <Button size="sm" variant="ghost" onClick={goUp} className="h-7 px-2 text-[11px] text-[var(--muted-foreground)] hover:text-white">↑ Up</Button>
            </>
          )}
          {!currentPath && <span className="flex-1" />}
          <Button size="sm" variant="ghost" onClick={() => setRootEditorOpen(true)} className="h-7 px-2 text-[11px] text-[var(--noc-cyan)] hover:text-white">
            <Settings2 className="mr-1 h-3 w-3" /> Configure root
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void load(currentPath)} className="h-7 px-2 text-[11px] text-[var(--muted-foreground)] hover:text-white"><RefreshCw className="h-3 w-3" /></Button>
        </div>

        <div className="noc-scroll max-h-[400px] overflow-y-auto p-2">
          {loading ? (
            <div className="flex items-center justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-[var(--noc-cyan)]" /></div>
          ) : entries.length === 0 ? (
            <div className="py-8 text-center text-[12px] text-[var(--muted-foreground)]">No folders visible under the approved root.</div>
          ) : (
            <div className="space-y-0.5">
              {entries.map((entry) => (
                <div key={entry.path} className="group flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-white/[0.03]">
                  {entry.isDirectory ? (
                    <>
                      <Folder className="h-4 w-4 text-[var(--noc-cyan)]" />
                      <button onClick={() => void load(entry.path)} className="flex-1 text-left text-[12px] font-medium text-white/90 hover:text-[var(--noc-cyan)]">{entry.name}/</button>
                      <button onClick={() => { onSelect(entry.path); onOpenChange(false); }} className="rounded border border-[var(--noc-green)]/30 bg-[var(--noc-green)]/10 px-2 py-0.5 text-[10px] font-medium text-[var(--noc-green)] opacity-0 transition-opacity group-hover:opacity-100">
                        <Check className="mr-1 inline h-3 w-3" /> Select workspace
                      </button>
                    </>
                  ) : (
                    <>
                      <FileCode className="h-4 w-4" style={{ color: langColor[entry.language ?? ""] ?? "var(--muted-foreground)" }} />
                      <span className="flex-1 text-[12px] text-white/70">{entry.name}</span>
                      <span className="text-[9px] text-[var(--muted-foreground)]">{entry.language ?? "file"}</span>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-[var(--noc-border)] px-4 py-2 text-[10px] text-[var(--muted-foreground)]">{entries.length} entries · Select a directory to lock it as the target workspace</div>

        <Dialog open={rootEditorOpen} onOpenChange={setRootEditorOpen}>
          <DialogContent className="max-w-md border-[var(--noc-border)] bg-[var(--noc-panel)]">
            <DialogHeader><DialogTitle className="text-[14px] text-white">Configure approved local root</DialogTitle></DialogHeader>
            <div className="space-y-3 py-2">
              <p className="text-[11px] text-[var(--muted-foreground)]">Use an existing absolute directory on the machine running Z.ROUTER. Examples: <code>C:\\Projects</code> on Windows or <code>/home/you/projects</code> on Linux.</p>
              <input value={rootDraft} onChange={(event) => setRootDraft(event.target.value)} placeholder="C:\\Projects or /home/you/projects" className="w-full rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-3 py-2 font-mono text-[12px] text-white placeholder:text-[var(--muted-foreground)]/50 focus:border-[var(--noc-cyan)]/40 focus:outline-none" />
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setRootEditorOpen(false)} className="border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-white/80">Cancel</Button>
                <Button onClick={() => void saveRoot()} disabled={savingRoot || !rootDraft.trim()} className="border-[var(--noc-cyan)]/40 bg-[var(--noc-cyan)]/15 text-[var(--noc-cyan)] hover:bg-[var(--noc-cyan)]/25">{savingRoot ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}Save root</Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  );
}
