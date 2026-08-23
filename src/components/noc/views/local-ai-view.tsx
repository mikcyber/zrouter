"use client";

import { useState, useEffect, useCallback } from "react";
import { HardDrive, Plus, Server, Activity, Cpu, Loader2, CheckCircle2, XCircle, ChevronDown, ChevronRight, Trash2 } from "lucide-react";
import { ViewHeader } from "./view-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";

interface Provider {
  id: string;
  name: string;
  kind: string;
  baseUrl: string | null;
  enabled: boolean;
  accountCount?: number;
  modelCount?: number;
  models?: { id: string; name: string; alias: string | null; enabled: boolean }[];
}

function isLocal(baseUrl: string | null | undefined): boolean {
  if (!baseUrl) return false;
  return /localhost|127\.0\.0\.1|192\.168\.|10\.0\.|172\.(1[6-9]|2[0-9]|3[01])\./.test(baseUrl);
}

export function LocalAIView() {
  const { toast } = useToast();
  const [providers, setProviders] = useState<Provider[]>([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [testState, setTestState] = useState<Record<string, "idle" | "testing" | "ok" | "fail">>({});
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", kind: "openai-compatible", baseUrl: "http://localhost:11434/v1" });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch("/api/gateway/providers");
      const d = await r.json();
      const local = (Array.isArray(d) ? d : []).filter((p: Provider) => isLocal(p.baseUrl));
      setProviders(local);
    } catch {
      setProviders([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initialLoad = window.setTimeout(load, 0);
    return () => window.clearTimeout(initialLoad);
  }, [load]);

  const addServer = async () => {
    if (!form.name.trim() || !form.baseUrl.trim()) {
      toast({ variant: "destructive", title: "Validation", description: "Name and base URL required" });
      return;
    }
    try {
      const r = await fetch("/api/gateway/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: form.name, kind: form.kind, baseUrl: form.baseUrl, enabled: true }),
      });
      const d = await r.json();
      if (d.id) {
        await fetch("/api/gateway/accounts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ providerId: d.id, label: `${form.name}-default`, apiKey: "ollama", quotaLimit: 0, enabled: true }),
        });
      }
      toast({ title: "Server added", description: `${form.name} at ${form.baseUrl}` });
      setForm({ name: "", kind: "openai-compatible", baseUrl: "http://localhost:11434/v1" });
      setAddOpen(false);
      load();
    } catch (e: any) {
      toast({ variant: "destructive", title: "Failed", description: e.message });
    }
  };

  const testConnection = async (p: Provider) => {
    setTestState((s) => ({ ...s, [p.id]: "testing" }));
    try {
      const r = await fetch(`${p.baseUrl}/models`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const d = await r.json();
      const count = d.data?.length ?? d.models?.length ?? 0;
      setTestState((s) => ({ ...s, [p.id]: "ok" }));
      toast({ title: "Connection OK", description: `${p.name}: ${count} models available` });
    } catch (e: any) {
      setTestState((s) => ({ ...s, [p.id]: "fail" }));
      toast({ variant: "destructive", title: "Connection failed", description: e.message });
    }
  };

  const toggleExpand = (id: string) => {
    setExpanded((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  };

  const addModel = async (providerId: string, name: string, alias: string, contextLen: number) => {
    if (!name.trim()) {
      toast({ variant: "destructive", title: "Model name required" });
      return;
    }
    try {
      const r = await fetch("/api/gateway/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ providerId, name, alias: alias || null, contextLen, inputPrice: 0, outputPrice: 0, enabled: true }),
      });
      const d = await r.json();
      if (d.ok === false) throw new Error(d.error);
      toast({ title: "Model added", description: name });
      load();
    } catch (e: any) {
      toast({ variant: "destructive", title: "Failed", description: e.message });
    }
  };

  const deleteProvider = async (id: string) => {
    try {
      await fetch(`/api/gateway/providers/${id}`, { method: "DELETE" });
      toast({ title: "Server removed" });
      setDeleteId(null);
      load();
    } catch (e: any) {
      toast({ variant: "destructive", title: "Failed", description: e.message });
    }
  };

  const totals = {
    servers: providers.length,
    enabled: providers.filter((p) => p.enabled).length,
    models: providers.reduce((s, p) => s + (p.modelCount ?? 0), 0),
  };

  return (
    <div className="space-y-3">
      <ViewHeader
        icon={HardDrive}
        title="Local AI"
        subtitle="Self-hosted GPU servers — Ollama, vLLM, LM Studio, and any OpenAI-compatible local server"
        badge={{ text: "LOCAL", tone: "cyan" }}
        actions={
          <Button onClick={() => setAddOpen(true)} className="border-[var(--noc-cyan)]/40 bg-[var(--noc-cyan)]/15 text-[var(--noc-cyan)] hover:bg-[var(--noc-cyan)]/25">
            <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Local Server
          </Button>
        }
      />

      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Local Servers", value: totals.servers, icon: Server, color: "var(--noc-cyan)" },
          { label: "Enabled", value: totals.enabled, icon: CheckCircle2, color: "var(--noc-green)" },
          { label: "Models", value: totals.models, icon: Cpu, color: "var(--noc-violet)" },
        ].map((s) => (
          <div key={s.label} className="noc-panel flex items-center gap-3 p-3">
            <span className="grid h-8 w-8 place-items-center rounded-md" style={{ backgroundColor: `color-mix(in oklch, ${s.color} 14%, transparent)`, color: s.color }}>
              <s.icon className="h-4 w-4" />
            </span>
            <div>
              <div className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">{s.label}</div>
              <div className="text-[18px] font-bold text-white">{s.value}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="noc-panel border-[var(--noc-cyan)]/20 bg-[var(--noc-cyan)]/[0.03] p-4">
        <div className="flex items-start gap-2">
          <Activity className="mt-0.5 h-4 w-4 shrink-0 text-[var(--noc-cyan)]" />
          <div className="text-[12px] leading-relaxed text-white/75">
            Local AI providers route traffic to your own GPU. Local models have <span className="font-semibold text-[var(--noc-green)]">$0 cost</span> — perfect for privacy mode or cost savings.
            <br />
            <span className="text-[11px] text-[var(--muted-foreground)]">Ollama: <code className="rounded bg-white/5 px-1 font-mono text-[var(--noc-cyan)]">http://localhost:11434/v1</code> · vLLM: <code className="rounded bg-white/5 px-1 font-mono text-[var(--noc-cyan)]">http://localhost:8000/v1</code> · LM Studio: <code className="rounded bg-white/5 px-1 font-mono text-[var(--noc-cyan)]">http://localhost:1234/v1</code></span>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="noc-panel flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-[var(--noc-cyan)]" />
        </div>
      ) : providers.length === 0 ? (
        <div className="noc-panel py-12 text-center">
          <HardDrive className="mx-auto h-12 w-12 text-[var(--muted-foreground)]/40" strokeWidth={1.4} />
          <p className="mt-3 text-[13px] font-medium text-white/70">No local servers configured</p>
          <p className="mt-1 text-[11px] text-[var(--muted-foreground)]">Add your Ollama / vLLM / LM Studio server to route requests to your own GPU.</p>
          <Button onClick={() => setAddOpen(true)} className="mt-4 border-[var(--noc-cyan)]/40 bg-[var(--noc-cyan)]/15 text-[var(--noc-cyan)] hover:bg-[var(--noc-cyan)]/25">
            <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Local Server
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          {providers.map((p) => {
            const isExp = expanded.has(p.id);
            const ts = testState[p.id] ?? "idle";
            return (
              <div key={p.id} className="noc-panel overflow-hidden">
                <div className="flex items-center gap-3 p-3">
                  <button onClick={() => toggleExpand(p.id)} className="text-[var(--muted-foreground)] hover:text-white">
                    {isExp ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  </button>
                  <Server className="h-4 w-4 text-[var(--noc-cyan)]" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-semibold text-white">{p.name}</span>
                      {p.enabled ? (
                        <Badge className="border-0 bg-[var(--noc-green)]/15 text-[9px] text-[var(--noc-green)]">ENABLED</Badge>
                      ) : (
                        <Badge className="border-0 bg-white/5 text-[9px] text-[var(--muted-foreground)]">DISABLED</Badge>
                      )}
                    </div>
                    <div className="font-mono text-[10px] text-[var(--muted-foreground)]">{p.baseUrl}</div>
                  </div>
                  <span className="text-[10px] text-[var(--muted-foreground)]">{p.modelCount ?? 0} models</span>
                  <Button size="sm" variant="outline" onClick={() => testConnection(p)} disabled={ts === "testing"} className="h-7 border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-2 text-[10px] text-white/80 hover:text-white">
                    {ts === "testing" ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : ts === "ok" ? <CheckCircle2 className="mr-1 h-3 w-3 text-[var(--noc-green)]" /> : ts === "fail" ? <XCircle className="mr-1 h-3 w-3 text-[var(--noc-red)]" /> : <Activity className="mr-1 h-3 w-3" />}
                    {ts === "testing" ? "..." : ts === "ok" ? "OK" : ts === "fail" ? "Fail" : "Test"}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setDeleteId(p.id)} className="h-7 px-2 text-[var(--muted-foreground)] hover:text-[var(--noc-red)]">
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
                {isExp && (
                  <div className="border-t border-[var(--noc-border)] bg-[var(--noc-panel-2)]/30 p-3">
                    {p.models && p.models.length > 0 ? (
                      <div className="mb-3 space-y-1">
                        <div className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">Models</div>
                        {p.models.map((m) => (
                          <div key={m.id} className="flex items-center gap-2 rounded bg-[var(--noc-panel-2)] px-2 py-1 text-[11px]">
                            <Cpu className="h-3 w-3 text-[var(--noc-violet)]" />
                            <span className="font-mono text-white/80">{m.name}</span>
                            {m.alias && <span className="text-[10px] text-[var(--muted-foreground)]">· {m.alias}</span>}
                            <span className="ml-auto text-[9px] text-[var(--noc-green)]">FREE</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="mb-3 text-[10px] text-[var(--muted-foreground)]">No models added yet.</p>
                    )}
                    <AddModelForm onAdd={(name, alias, ctx) => addModel(p.id, name, alias, ctx)} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-md border-[var(--noc-border)] bg-[var(--noc-panel)]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[14px] text-white">
              <Plus className="h-4 w-4 text-[var(--noc-cyan)]" /> Add Local Server
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label className="text-[11px] text-white/80">Server name</Label>
              <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Ollama RTX 4090" className="mt-1 border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[12px] text-white" />
            </div>
            <div>
              <Label className="text-[11px] text-white/80">Provider kind</Label>
              <Select value={form.kind} onValueChange={(v) => setForm((f) => ({ ...f, kind: v }))}>
                <SelectTrigger className="mt-1 border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[12px] text-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="border-[var(--noc-border)] bg-[var(--noc-panel)]">
                  <SelectItem value="openai-compatible">openai-compatible (Ollama / vLLM / LM Studio)</SelectItem>
                  <SelectItem value="anthropic-compatible">anthropic-compatible</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[11px] text-white/80">Base URL</Label>
              <Input value={form.baseUrl} onChange={(e) => setForm((f) => ({ ...f, baseUrl: e.target.value }))} placeholder="http://localhost:11434/v1" className="mt-1 border-[var(--noc-border)] bg-[var(--noc-panel-2)] font-mono text-[12px] text-white" />
              <p className="mt-1 text-[10px] text-[var(--muted-foreground)]">Ollama: http://localhost:11434/v1 · vLLM: http://localhost:8000/v1</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)} className="border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-white/80 hover:text-white">Cancel</Button>
            <Button onClick={addServer} className="border-[var(--noc-cyan)]/40 bg-[var(--noc-cyan)]/15 text-[var(--noc-cyan)] hover:bg-[var(--noc-cyan)]/25">
              <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Server
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent className="border-[var(--noc-border)] bg-[var(--noc-panel)]">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-white">Remove server?</AlertDialogTitle>
            <AlertDialogDescription className="text-[var(--muted-foreground)]">
              This will delete the provider, its accounts, and all model definitions. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-white/80">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteId && deleteProvider(deleteId)} className="bg-[var(--noc-red)]/20 text-[var(--noc-red)] hover:bg-[var(--noc-red)]/30">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function AddModelForm({ onAdd }: { onAdd: (name: string, alias: string, contextLen: number) => void }) {
  const [name, setName] = useState("");
  const [alias, setAlias] = useState("");
  const [ctx, setCtx] = useState(32768);
  return (
    <div className="flex flex-wrap items-end gap-2 border-t border-[var(--noc-border)] pt-2">
      <div>
        <Label className="text-[9px] text-[var(--muted-foreground)]">Model name</Label>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="qwen3-coder" className="h-7 w-36 border-[var(--noc-border)] bg-[var(--noc-panel-2)] font-mono text-[10px] text-white" />
      </div>
      <div>
        <Label className="text-[9px] text-[var(--muted-foreground)]">Alias</Label>
        <Input value={alias} onChange={(e) => setAlias(e.target.value)} placeholder="Qwen3 Coder" className="h-7 w-32 border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[10px] text-white" />
      </div>
      <div>
        <Label className="text-[9px] text-[var(--muted-foreground)]">Context</Label>
        <Input type="number" value={ctx} onChange={(e) => setCtx(Number(e.target.value) || 32768)} className="h-7 w-20 border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[10px] text-white" />
      </div>
      <Button size="sm" onClick={() => { onAdd(name, alias, ctx); setName(""); setAlias(""); }} className="h-7 border-[var(--noc-violet)]/40 bg-[var(--noc-violet)]/15 px-2 text-[10px] text-[var(--noc-violet)] hover:bg-[var(--noc-violet)]/25">
        <Plus className="mr-1 h-3 w-3" /> Add Model
      </Button>
    </div>
  );
}
