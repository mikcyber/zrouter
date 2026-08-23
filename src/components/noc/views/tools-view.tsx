"use client";

import { useState, useEffect, useCallback } from "react";
import { Terminal, Shield, ChevronRight, Check, X, Copy, Loader2, ExternalLink, Download, Settings2 } from "lucide-react";
import { ViewHeader } from "./view-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
  TOOLS_CATALOG, TOOL_CATEGORY_LABELS, STATUS_LABELS, STATUS_COLORS,
  type ToolDef, type ToolStatus,
} from "@/lib/noc/tools-catalog";

interface ToolDetect {
  id: string;
  name: string;
  status: ToolStatus;
  version?: string;
}

interface ConnectInstructions {
  id: string;
  name: string;
  configType: "env" | "config-file" | "mitm-proxy";
  envVars?: { key: string; value: string; description: string }[];
  shellCommand?: string;
  powershellCommand?: string;
  configFilePath?: string;
  configContent?: string;
  mitmProxyPort?: number;
  proxyUrl?: string;
}

export function ToolsView() {
  const { toast } = useToast();
  const [tools, setTools] = useState<ToolDetect[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTool, setSelectedTool] = useState<ToolDef | null>(null);
  const [instructions, setInstructions] = useState<ConnectInstructions | null>(null);
  const [loadingInstr, setLoadingInstr] = useState(false);
  const [apiKey, setApiKey] = useState("zr-local");
  const [copied, setCopied] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch("/api/gateway/tools");
      const d = await r.json();
      setTools(d.tools ?? []);
    } catch {
      setTools([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initialLoad = window.setTimeout(load, 0);
    return () => window.clearTimeout(initialLoad);
  }, [load]);

  const getInstructions = async (tool: ToolDef) => {
    setSelectedTool(tool);
    setLoadingInstr(true);
    setInstructions(null);
    try {
      const r = await fetch("/api/gateway/tools", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toolId: tool.id, apiKey }),
      });
      const d = await r.json();
      setInstructions(d.instructions ?? null);
    } catch (e: any) {
      toast({ variant: "destructive", title: "Failed", description: e.message });
    } finally {
      setLoadingInstr(false);
    }
  };

  const copy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 2000);
    toast({ title: "Copied", description: "Paste into your terminal or config file" });
  };

  const statusOf = (id: string): ToolStatus => {
    return tools.find((t) => t.id === id)?.status ?? "unknown";
  };

  const cliTools = TOOLS_CATALOG.filter((t) => t.category === "cli");
  const mitmTools = TOOLS_CATALOG.filter((t) => t.category === "mitm");

  const counts = {
    installed: tools.filter((t) => t.status === "installed").length,
    total: TOOLS_CATALOG.length,
  };

  const ToolRow = ({ tool }: { tool: ToolDef }) => {
    const status = statusOf(tool.id);
    const color = STATUS_COLORS[status];
    const label = STATUS_LABELS[status];
    const version = tools.find((t) => t.id === tool.id)?.version;
    return (
      <button
        onClick={() => getInstructions(tool)}
        className="group flex w-full items-center gap-3 rounded-lg border border-[var(--noc-border-soft)] bg-[var(--noc-panel-2)] px-3 py-2.5 text-left transition-colors hover:border-[var(--noc-cyan)]/30"
      >
        {/* status dot */}
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md" style={{ backgroundColor: `color-mix(in oklch, ${color} 14%, transparent)` }}>
          {status === "installed" ? <Check className="h-4 w-4" style={{ color }} /> : status === "not-installed" ? <X className="h-4 w-4" style={{ color }} /> : <Settings2 className="h-4 w-4" style={{ color }} />}
        </span>
        {/* name + desc */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-semibold text-white">{tool.name}</span>
            {version && <span className="font-mono text-[9px] text-[var(--muted-foreground)]">{version}</span>}
          </div>
          <div className="truncate text-[10px] text-[var(--muted-foreground)]">{tool.description}</div>
        </div>
        {/* status badge */}
        <span className="shrink-0 text-[10px] font-bold" style={{ color }}>
          {label}
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-[var(--muted-foreground)] group-hover:text-[var(--noc-cyan)]" />
      </button>
    );
  };

  return (
    <div className="space-y-3">
      <ViewHeader
        icon={Terminal}
        title="Tools"
        subtitle="Konfigurasi alat CLI — hubungkan AI coding tools ke Z.ROUTER"
        badge={{ text: `${counts.installed}/${counts.total}`, tone: "green" }}
      />

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Installed", value: counts.installed, color: "var(--noc-green)" },
          { label: "Available", value: counts.total, color: "var(--noc-cyan)" },
          { label: "API Keys", value: "zr-local", color: "var(--noc-violet)", isText: true },
        ].map((s) => (
          <div key={s.label} className="noc-panel flex items-center gap-3 p-3">
            <span className="grid h-8 w-8 place-items-center rounded-md" style={{ backgroundColor: `color-mix(in oklch, ${s.color} 14%, transparent)`, color: s.color }}>
              <Terminal className="h-4 w-4" />
            </span>
            <div>
              <div className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">{s.label}</div>
              <div className="text-[16px] font-bold text-white">{s.value}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Refresh button */}
      <div className="flex items-center justify-between">
        <p className="text-[11px] text-[var(--muted-foreground)]">
          Z.ROUTER detects installed tools on this machine. Click any tool to get connect instructions.
        </p>
        <Button size="sm" variant="outline" onClick={load} disabled={loading} className="border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-white/80 hover:text-white">
          {loading ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Terminal className="mr-1 h-3.5 w-3.5" />}
          Re-detect
        </Button>
      </div>

      {/* CLI Tools section */}
      <div className="noc-panel p-4">
        <div className="mb-3 flex items-center gap-2">
          <Terminal className="h-4 w-4 text-[var(--noc-cyan)]" />
          <span className="text-[12px] font-bold uppercase tracking-wide text-white">CLI Tools</span>
          <span className="ml-auto text-[10px] text-[var(--muted-foreground)]">{cliTools.length} tools</span>
        </div>
        {loading ? (
          <div className="flex items-center justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-[var(--noc-cyan)]" />
          </div>
        ) : (
          <div className="space-y-1.5">
            {cliTools.map((tool) => <ToolRow key={tool.id} tool={tool} />)}
          </div>
        )}
      </div>

      {/* MITM Tools section */}
      <div className="noc-panel p-4">
        <div className="mb-3 flex items-center gap-2">
          <Shield className="h-4 w-4 text-[var(--noc-amber)]" />
          <span className="text-[12px] font-bold uppercase tracking-wide text-white">MITM Tools</span>
          <span className="ml-1 rounded bg-[var(--noc-amber)]/15 px-1.5 py-0.5 text-[9px] font-bold text-[var(--noc-amber)]">SECURITY</span>
          <span className="ml-auto text-[10px] text-[var(--muted-foreground)]">{mitmTools.length} tools</span>
        </div>
        <div className="space-y-1.5">
          {mitmTools.map((tool) => <ToolRow key={tool.id} tool={tool} />)}
        </div>
        <p className="mt-3 border-t border-[var(--noc-border)] pt-2 text-[10px] text-[var(--muted-foreground)]">
          MITM (Man-in-the-Middle) tools intercept IDE traffic and route it through Z.ROUTER. Each MITM tool runs on its own proxy port.
        </p>
      </div>

      {/* Connect instructions dialog */}
      <Dialog open={!!selectedTool} onOpenChange={(o) => !o && setSelectedTool(null)}>
        <DialogContent className="max-w-2xl border-[var(--noc-border)] bg-[var(--noc-panel)]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[15px] text-white">
              {selectedTool?.category === "mitm" ? <Shield className="h-4 w-4 text-[var(--noc-amber)]" /> : <Terminal className="h-4 w-4 text-[var(--noc-cyan)]" />}
              {selectedTool?.name}
            </DialogTitle>
          </DialogHeader>

          {selectedTool && (
            <div className="space-y-3">
              {/* description + docs */}
              <p className="text-[12px] text-white/75">{selectedTool.description}</p>
              {selectedTool.docsUrl && (
                <a href={selectedTool.docsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11px] text-[var(--noc-cyan)] hover:underline">
                  <ExternalLink className="h-3 w-3" /> Docs
                </a>
              )}

              {/* API key input */}
              <div className="flex items-center gap-2 border-y border-[var(--noc-border)] py-2">
                <span className="text-[11px] font-medium text-white/80">Z.ROUTER API Key:</span>
                <Input value={apiKey} onChange={(e) => setApiKey(e.target.value)} className="h-7 w-40 border-[var(--noc-border)] bg-[var(--noc-panel-2)] font-mono text-[11px] text-white" />
                <span className="text-[10px] text-[var(--muted-foreground)]">(any string for local mode)</span>
              </div>

              {/* install hint */}
              {selectedTool.installHint && (
                <div className="rounded-md border border-[var(--noc-amber)]/20 bg-[var(--noc-amber)]/[0.05] p-2.5">
                  <div className="mb-1 flex items-center gap-1.5 text-[10px] font-bold uppercase text-[var(--noc-amber)]">
                    <Download className="h-3 w-3" /> Install
                  </div>
                  <pre className="overflow-x-auto font-mono text-[11px] text-white/80">{selectedTool.installHint}</pre>
                </div>
              )}

              {/* loading */}
              {loadingInstr && (
                <div className="flex items-center justify-center py-4">
                  <Loader2 className="h-5 w-5 animate-spin text-[var(--noc-cyan)]" />
                </div>
              )}

              {/* instructions */}
              {instructions && instructions.configType === "env" && (
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-white">Environment Variables</div>
                  {/* Linux/Mac */}
                  {instructions.shellCommand && (
                    <div className="rounded-md border border-[var(--noc-border)] bg-[var(--noc-bg)] p-2.5">
                      <div className="mb-1 flex items-center justify-between">
                        <span className="text-[10px] font-bold text-[var(--noc-green)]">Linux / Mac (bash)</span>
                        <button onClick={() => copy(instructions.shellCommand!, "shell")} className="flex items-center gap-1 text-[10px] text-[var(--muted-foreground)] hover:text-white">
                          {copied === "shell" ? <Check className="h-3 w-3 text-[var(--noc-green)]" /> : <Copy className="h-3 w-3" />}
                          {copied === "shell" ? "Copied" : "Copy"}
                        </button>
                      </div>
                      <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed text-[var(--noc-green)]">{instructions.shellCommand}</pre>
                    </div>
                  )}
                  {/* Windows */}
                  {instructions.powershellCommand && (
                    <div className="rounded-md border border-[var(--noc-border)] bg-[var(--noc-bg)] p-2.5">
                      <div className="mb-1 flex items-center justify-between">
                        <span className="text-[10px] font-bold text-[var(--noc-cyan)]">Windows (PowerShell)</span>
                        <button onClick={() => copy(instructions.powershellCommand!, "ps")} className="flex items-center gap-1 text-[10px] text-[var(--muted-foreground)] hover:text-white">
                          {copied === "ps" ? <Check className="h-3 w-3 text-[var(--noc-green)]" /> : <Copy className="h-3 w-3" />}
                          {copied === "ps" ? "Copied" : "Copy"}
                        </button>
                      </div>
                      <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed text-[var(--noc-cyan)]">{instructions.powershellCommand}</pre>
                    </div>
                  )}
                  {/* env var descriptions */}
                  {instructions.envVars && (
                    <div className="space-y-1">
                      {instructions.envVars.map((e) => (
                        <div key={e.key} className="flex items-start gap-2 text-[10px]">
                          <code className="rounded bg-white/5 px-1 py-0.5 font-mono text-[var(--noc-cyan)]">{e.key}</code>
                          <span className="text-[var(--muted-foreground)]">— {e.description}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {instructions && instructions.configType === "config-file" && (
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-white">Config File</div>
                  <div className="rounded-md border border-[var(--noc-border)] bg-[var(--noc-bg)] p-2.5">
                    <div className="mb-1 flex items-center justify-between">
                      <span className="font-mono text-[10px] text-[var(--noc-violet)]">{instructions.configFilePath}</span>
                      <button onClick={() => copy(instructions.configContent!, "cfg")} className="flex items-center gap-1 text-[10px] text-[var(--muted-foreground)] hover:text-white">
                        {copied === "cfg" ? <Check className="h-3 w-3 text-[var(--noc-green)]" /> : <Copy className="h-3 w-3" />}
                        {copied === "cfg" ? "Copied" : "Copy"}
                      </button>
                    </div>
                    <pre className="noc-scroll max-h-48 overflow-auto font-mono text-[11px] leading-relaxed text-white/80">{instructions.configContent}</pre>
                  </div>
                </div>
              )}

              {instructions && instructions.configType === "mitm-proxy" && (
                <div className="space-y-2">
                  <div className="rounded-md border border-[var(--noc-amber)]/20 bg-[var(--noc-amber)]/[0.05] p-3">
                    <div className="mb-1 flex items-center gap-1.5 text-[11px] font-bold text-[var(--noc-amber)]">
                      <Shield className="h-3.5 w-3.5" /> MITM Proxy
                    </div>
                    <p className="text-[11px] text-white/75">
                      Configure {selectedTool.name} to use Z.ROUTER as proxy:
                    </p>
                    <div className="mt-2 space-y-1 font-mono text-[11px] text-white/80">
                      <div>Proxy URL: <span className="text-[var(--noc-cyan)]">{instructions.proxyUrl}</span></div>
                      <div>Port: <span className="text-[var(--noc-cyan)]">{instructions.mitmProxyPort}</span></div>
                    </div>
                  </div>
                  <p className="text-[10px] text-[var(--muted-foreground)]">
                    MITM proxy intercepts {selectedTool.name} traffic and routes it through Z.ROUTER's load balancer + fallback chain.
                    All requests use the AI providers/accounts you've configured in Z.ROUTER.
                  </p>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
