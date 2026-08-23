"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, MessageCircleMore, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

type Transport = "whatsapp" | "telegram";
interface Admin { id: string; transport: Transport; principalId: string; displayName: string; username: string; state: string; projectAccess: Array<{ project: { name: string } }> }

export function VibeBotAdminPanel() {
  const { toast } = useToast();
  const [admins, setAdmins] = useState<Admin[]>([]);
  const [projectId, setProjectId] = useState("");
  const [transport, setTransport] = useState<Transport>("whatsapp");
  const [principalId, setPrincipalId] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const [adminsResponse, projectResponse] = await Promise.all([fetch("/api/gateway/vibe/bot-admins", { cache: "no-store" }), fetch("/api/gateway/vibe/projects", { cache: "no-store" })]);
      const adminsPayload = await adminsResponse.json();
      const projectPayload = await projectResponse.json();
      if (!adminsPayload.ok) throw new Error(adminsPayload.error ?? "Bot administrator list unavailable");
      setAdmins(adminsPayload.admins ?? []);
      setProjectId(projectPayload?.project?.id ?? "");
    } catch (error: any) { toast({ variant: "destructive", title: "Bot authorization unavailable", description: error.message }); }
  }, [toast]);

  useEffect(() => {
    const initialRefresh = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(initialRefresh);
  }, [refresh]);

  const add = async () => {
    if (!principalId.trim()) return;
    setBusy(true);
    try {
      const response = await fetch("/api/gateway/vibe/bot-admins", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ transport, principalId, displayName, username, projectIds: projectId ? [projectId] : [] }) });
      const payload = await response.json();
      if (!payload.ok) throw new Error(payload.error ?? "Administrator could not be added");
      setPrincipalId(""); setDisplayName(""); setUsername("");
      await refresh();
      toast({ title: "Bot administrator allowlisted", description: "Only this canonical transport identity can request Vibe Coding commands." });
    } catch (error: any) { toast({ variant: "destructive", title: "Allowlist update failed", description: error.message }); }
    finally { setBusy(false); }
  };

  const revoke = async (id: string) => {
    if (!window.confirm("Revoke this bot administrator? Future bot messages from this identity will be ignored.")) return;
    setBusy(true);
    try {
      const response = await fetch("/api/gateway/vibe/bot-admins", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
      const payload = await response.json();
      if (!payload.ok) throw new Error(payload.error ?? "Administrator could not be revoked");
      await refresh();
    } catch (error: any) { toast({ variant: "destructive", title: "Revoke failed", description: error.message }); }
    finally { setBusy(false); }
  };

  return <section className="noc-panel overflow-hidden">
    <div className="flex items-center gap-2 border-b border-[var(--noc-border)] p-3"><ShieldCheck className="h-4 w-4 text-[var(--noc-green)]" /><span className="text-[11px] font-bold uppercase tracking-wide text-white">Bot Admin Allowlist</span><span className="text-[9px] text-[var(--muted-foreground)]">WhatsApp JID · Telegram user ID</span></div>
    <div className="grid gap-3 p-3 lg:grid-cols-[300px_minmax(0,1fr)]">
      <div className="rounded-md border border-[var(--noc-border-soft)] bg-[var(--noc-panel-2)] p-2">
        <p className="mb-2 text-[9px] font-semibold uppercase tracking-wide text-white/65">Add current-project administrator</p>
        <select value={transport} onChange={(event) => setTransport(event.target.value as Transport)} disabled={busy} className="mb-1.5 w-full rounded border border-[var(--noc-border)] bg-[var(--noc-bg)] px-2 py-1 text-[10px] text-white"><option value="whatsapp">WhatsApp</option><option value="telegram">Telegram</option></select>
        <input value={principalId} onChange={(event) => setPrincipalId(event.target.value)} disabled={busy} placeholder={transport === "telegram" ? "Telegram numeric user ID" : "WhatsApp number or JID"} className="mb-1.5 w-full rounded border border-[var(--noc-border)] bg-[var(--noc-bg)] px-2 py-1 text-[10px] text-white placeholder:text-white/35" />
        <input value={displayName} onChange={(event) => setDisplayName(event.target.value)} disabled={busy} placeholder="Display name (optional)" className="mb-1.5 w-full rounded border border-[var(--noc-border)] bg-[var(--noc-bg)] px-2 py-1 text-[10px] text-white placeholder:text-white/35" />
        {transport === "telegram" && <input value={username} onChange={(event) => setUsername(event.target.value)} disabled={busy} placeholder="@username (display only, optional)" className="mb-1.5 w-full rounded border border-[var(--noc-border)] bg-[var(--noc-bg)] px-2 py-1 text-[10px] text-white placeholder:text-white/35" />}
        <Button size="sm" onClick={() => void add()} disabled={busy || !principalId.trim()} className="h-6 w-full bg-[var(--noc-green)]/15 px-2 text-[10px] text-[var(--noc-green)] hover:bg-[var(--noc-green)]/25">{busy ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Plus className="mr-1 h-3 w-3" />}Allowlist admin</Button>
      </div>
      <div className="space-y-1.5">{admins.length ? admins.map((admin) => <div key={admin.id} className="flex items-center gap-2 rounded border border-[var(--noc-border-soft)] bg-[var(--noc-panel-2)] p-2"><MessageCircleMore className="h-3.5 w-3.5 text-[var(--noc-cyan)]" /><div className="min-w-0 flex-1"><p className="truncate text-[10px] text-white">{admin.displayName || admin.username || admin.principalId}</p><p className="truncate font-mono text-[9px] text-white/45">{admin.transport} · {admin.principalId} · {admin.projectAccess.map((access) => access.project.name).join(", ") || "no project access"}</p></div><span className={admin.state === "paired" ? "text-[9px] text-[var(--noc-green)]" : "text-[9px] text-[var(--noc-red)]"}>{admin.state}</span>{admin.state !== "revoked" && <Button size="sm" variant="ghost" onClick={() => void revoke(admin.id)} disabled={busy} className="h-6 w-6 p-0 text-[var(--noc-red)] hover:bg-[var(--noc-red)]/10"><Trash2 className="h-3 w-3" /></Button>}</div>) : <p className="p-2 text-[10px] text-white/40">No bot administrators are allowlisted. A future bot worker must ignore every sender until an administrator is added here.</p>}<p className="flex gap-1.5 px-1 text-[9px] leading-relaxed text-white/45"><ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-[var(--noc-green)]" />Telegram authorization uses its immutable numeric user ID; a username is display-only. WhatsApp authorization uses the canonical JID. Adding an identity enables no bot connection by itself.</p></div>
    </div>
  </section>;
}
