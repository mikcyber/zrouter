"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ExternalLink, Loader2, MonitorPlay, RefreshCw, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";

interface PreviewStatus {
  kind: "web" | "native" | "unsupported";
  framework: string;
  supported: boolean;
  reason?: string;
  command?: string;
  state: "idle" | "starting" | "running" | "failed";
  workspaceName?: string;
  url?: string;
  port?: number;
  output: string;
}

export function VibePreviewPanel({ workspaceSelected }: { workspaceSelected: boolean }) {
  const { toast } = useToast();
  const [preview, setPreview] = useState<PreviewStatus | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/gateway/vibe/preview", { cache: "no-store" });
      const data = await response.json();
      if (!data.ok) throw new Error(data.error ?? "Preview status unavailable");
      setPreview(data.preview);
    } catch (error: any) {
      toast({ variant: "destructive", title: "Preview unavailable", description: error.message });
    }
  }, [toast]);

  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(timer);
  }, [refresh, workspaceSelected]);

  const start = async () => {
    if (!preview?.supported) return;
    const confirmed = window.confirm(`Start local browser preview?\n\nZ.ROUTER will run this selected workspace command:\n${preview.command}\n\nIt runs with the operating-system permissions of the Z.ROUTER process. Review the project's dev script before continuing.`);
    if (!confirmed) return;

    setBusy(true);
    try {
      const response = await fetch("/api/gateway/vibe/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start", confirmed: true }),
      });
      const data = await response.json();
      if (!data.ok) throw new Error(data.error ?? "Preview could not start");
      setPreview(data.preview);
      if (data.preview.state === "running") toast({ title: "Preview running", description: `${data.preview.framework} is available at ${data.preview.url}` });
      else toast({ variant: "destructive", title: "Preview did not start", description: "Review the bounded preview log for the failure details." });
    } catch (error: any) {
      toast({ variant: "destructive", title: "Preview failed", description: error.message });
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    setBusy(true);
    try {
      const response = await fetch("/api/gateway/vibe/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "stop" }),
      });
      const data = await response.json();
      if (!data.ok) throw new Error(data.error ?? "Preview could not stop");
      setPreview(data.preview);
      toast({ title: "Preview stopped" });
    } catch (error: any) {
      toast({ variant: "destructive", title: "Stop failed", description: error.message });
    } finally {
      setBusy(false);
    }
  };

  const canOpen = preview?.state === "running" && preview.url;

  return (
    <section className="noc-panel p-3">
      <div className="flex flex-wrap items-center gap-2">
        <MonitorPlay className="h-4 w-4 text-[var(--noc-green)]" />
        <span className="text-[11px] font-bold uppercase tracking-wide text-white">Application Preview</span>
        {preview && <Badge className={`border-0 px-1.5 py-0 text-[9px] ${preview.state === "running" ? "bg-[var(--noc-green)]/15 text-[var(--noc-green)]" : preview.state === "failed" ? "bg-[var(--noc-red)]/15 text-[var(--noc-red)]" : "bg-white/5 text-white/55"}`}>{preview.state}</Badge>}
        {preview?.framework && <span className="text-[9px] text-[var(--muted-foreground)]">{preview.framework}</span>}
        <div className="ml-auto flex items-center gap-1.5">
          <Button size="sm" variant="ghost" onClick={() => void refresh()} disabled={busy} className="h-6 px-2 text-[10px] text-[var(--noc-cyan)] hover:text-white"><RefreshCw className="mr-1 h-3 w-3" />Refresh</Button>
          {preview?.state === "running" ? (
            <>
              <Button size="sm" onClick={() => preview.url && window.open(preview.url, "_blank", "noopener,noreferrer")} className="h-6 bg-[var(--noc-green)]/15 px-2 text-[10px] text-[var(--noc-green)] hover:bg-[var(--noc-green)]/25"><ExternalLink className="mr-1 h-3 w-3" />Open preview</Button>
              <Button size="sm" variant="ghost" onClick={() => void stop()} disabled={busy} className="h-6 px-2 text-[10px] text-[var(--noc-red)] hover:bg-[var(--noc-red)]/10"><Square className="mr-1 h-3 w-3" />Stop</Button>
            </>
          ) : (
            <Button size="sm" onClick={() => void start()} disabled={busy || !preview?.supported || !workspaceSelected} className="h-6 bg-[var(--noc-green)]/15 px-2 text-[10px] text-[var(--noc-green)] hover:bg-[var(--noc-green)]/25 disabled:opacity-40">
              {busy ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <MonitorPlay className="mr-1 h-3 w-3" />}Start preview
            </Button>
          )}
        </div>
      </div>

      {!workspaceSelected ? (
        <p className="mt-2 text-[10px] text-[var(--muted-foreground)]">Select and lock one local workspace before starting a preview.</p>
      ) : preview?.supported ? (
        <p className="mt-2 text-[10px] text-[var(--muted-foreground)]">Runs the recognized local <span className="font-mono text-white/75">{preview.command}</span> script only after approval, bound to `127.0.0.1` on a temporary port.</p>
      ) : (
        <div className="mt-2 flex items-start gap-1.5 text-[10px] text-[var(--muted-foreground)]"><AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-[var(--noc-amber)]" />{preview?.reason ?? "Checking preview support..."}</div>
      )}

      {canOpen && <p className="mt-1.5 font-mono text-[9px] text-[var(--noc-green)]">{preview.url}</p>}
      {preview?.output && (preview.state === "failed" || preview.state === "starting") && <pre className="noc-scroll mt-2 max-h-32 overflow-auto rounded-md border border-[var(--noc-border-soft)] bg-[#0d1117] p-2 font-mono text-[9px] leading-relaxed text-white/65">{preview.output}</pre>}
      <p className="mt-2 text-[9px] leading-relaxed text-white/40">Browser preview works when the dashboard browser is on the same machine as Z.ROUTER. Flutter, Android, and Windows desktop apps require their own browser target, emulator, device, or desktop runtime workflow.</p>
    </section>
  );
}
