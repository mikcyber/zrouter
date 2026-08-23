"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ShieldCheck,
  KeyRound,
  ShieldAlert,
  AlertTriangle,
  Plus,
  Trash2,
  Copy,
  Check,
  Loader2,
  Clock,
} from "lucide-react";
import { ViewHeader } from "./view-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";

/* ---------- types ---------- */
interface ApiKeyRow {
  id: string;
  label: string;
  keyPrefix: string;
  allowedModels: string;
  dailyCostCap: number;
  ipAllowlist: string;
  enabled: boolean;
  lastUsedAt: string | null;
  createdAt: string;
}

interface SecurityEvent {
  id: string;
  time: string;
  client: string | null;
  error: string | null;
  note: string | null;
}

interface SecurityState {
  apiKeys: ApiKeyRow[];
  accountsCount: number;
  providersCount: number;
  exposedKeys: number;
  failedAuthLastHour: number;
  recentErrors: SecurityEvent[];
}

/* ---------- helpers ---------- */
function fmtTime(iso: string | null): string {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, {
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

/* ---------- stat card ---------- */
function StatCard({
  label,
  value,
  tone,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  tone?: string;
  icon: typeof ShieldCheck;
}) {
  return (
    <div className="noc-panel flex items-center justify-between gap-3 rounded-lg p-3.5">
      <div className="min-w-0">
        <div className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">
          {label}
        </div>
        <div
          className="mt-1 font-mono text-[22px] font-bold leading-none"
          style={{ color: tone ?? "rgba(255,255,255,0.92)" }}
        >
          {value}
        </div>
      </div>
      <span
        className="grid h-9 w-9 shrink-0 place-items-center rounded-md border"
        style={{
          borderColor: `color-mix(in oklch, ${tone ?? "var(--noc-cyan)"} 30%, transparent)`,
          backgroundColor: `color-mix(in oklch, ${tone ?? "var(--noc-cyan)"} 10%, transparent)`,
          color: tone ?? "var(--noc-cyan)",
        }}
      >
        <Icon className="h-4 w-4" />
      </span>
    </div>
  );
}

/* ---------- generate-key dialog ---------- */
function GenerateKeyDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onCreated: () => void;
}) {
  const { toast } = useToast();
  const [label, setLabel] = useState("");
  const [allowedModels, setAllowedModels] = useState("*");
  const [dailyCostCap, setDailyCostCap] = useState("0");
  const [ipAllowlist, setIpAllowlist] = useState("");
  const [creating, setCreating] = useState(false);
  const [rawKey, setRawKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const reset = () => {
    setLabel("");
    setAllowedModels("*");
    setDailyCostCap("0");
    setIpAllowlist("");
    setCreating(false);
    setRawKey(null);
    setCopied(false);
  };

  const handleSubmit = async () => {
    if (!label.trim()) {
      toast({
        variant: "destructive",
        title: "Label required",
        description: "Give this key a descriptive label.",
      });
      return;
    }
    setCreating(true);
    try {
      const capNum = Number(dailyCostCap);
      const res = await fetch("/api/gateway/api-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: label.trim(),
          allowedModels: allowedModels.trim() || "*",
          dailyCostCap: Number.isFinite(capNum) && capNum >= 0 ? capNum : 0,
          ipAllowlist: ipAllowlist.trim(),
        }),
      });
      const data = (await res.json()) as { raw?: string; error?: string };
      if (!res.ok || !data.raw) {
        throw new Error(data.error ?? "Failed to create key");
      }
      setRawKey(data.raw);
      toast({
        title: "Key generated",
        description: "Copy the raw key now — it won't be shown again.",
      });
      onCreated();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Failed to generate key",
        description: e instanceof Error ? e.message : "Unknown error",
      });
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async () => {
    if (!rawKey) return;
    try {
      await navigator.clipboard.writeText(rawKey);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
      toast({ title: "Copied to clipboard" });
    } catch {
      toast({
        variant: "destructive",
        title: "Copy failed",
        description: "Copy the key manually.",
      });
    }
  };

  const handleOpenChange = (v: boolean) => {
    if (!v) reset();
    onOpenChange(v);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="border-[var(--noc-border)] bg-[var(--noc-panel)] text-foreground sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[15px] font-bold text-white">
            <KeyRound className="h-4 w-4 text-[var(--noc-cyan)]" />
            {rawKey ? "Key generated" : "Generate new API key"}
          </DialogTitle>
          <DialogDescription className="text-[12px] text-[var(--muted-foreground)]">
            {rawKey
              ? "Copy the raw key below. It will not be retrievable again."
              : "Issue a scoped key for a gateway client. The raw key is shown only once."}
          </DialogDescription>
        </DialogHeader>

        {!rawKey ? (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="gen-label" className="text-[11px] text-[var(--muted-foreground)]">
                Label
              </Label>
              <Input
                id="gen-label"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Cursor / production"
                className="h-9 border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[13px]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="gen-models" className="text-[11px] text-[var(--muted-foreground)]">
                  Allowed models
                </Label>
                <Input
                  id="gen-models"
                  value={allowedModels}
                  onChange={(e) => setAllowedModels(e.target.value)}
                  placeholder="* or claude-*,gpt-*"
                  className="h-9 border-[var(--noc-border)] bg-[var(--noc-panel-2)] font-mono text-[12px]"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="gen-cap" className="text-[11px] text-[var(--muted-foreground)]">
                  Daily cost cap ($)
                </Label>
                <Input
                  id="gen-cap"
                  type="number"
                  min={0}
                  step={0.5}
                  value={dailyCostCap}
                  onChange={(e) => setDailyCostCap(e.target.value)}
                  className="h-9 border-[var(--noc-border)] bg-[var(--noc-panel-2)] font-mono text-[12px]"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="gen-ip" className="text-[11px] text-[var(--muted-foreground)]">
                IP allowlist (optional, comma-separated CIDRs)
              </Label>
              <Input
                id="gen-ip"
                value={ipAllowlist}
                onChange={(e) => setIpAllowlist(e.target.value)}
                placeholder="10.0.0.0/8, 192.168.1.5"
                className="h-9 border-[var(--noc-border)] bg-[var(--noc-panel-2)] font-mono text-[12px]"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="rounded-md border border-[var(--noc-amber)]/40 bg-[var(--noc-amber)]/[0.06] p-3">
              <div className="flex items-center gap-2 text-[11px] font-semibold text-[var(--noc-amber)]">
                <AlertTriangle className="h-3.5 w-3.5" />
                This key won&apos;t be shown again
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--muted-foreground)]">
                Store it securely. You can revoke or scope it from this table at any time, but the raw value is unrecoverable.
              </p>
            </div>
            <div className="flex items-stretch gap-2">
              <code className="flex-1 overflow-x-auto break-all rounded-md border border-[var(--noc-cyan)]/40 bg-[var(--noc-bg)] px-3 py-2.5 font-mono text-[12px] text-[var(--noc-cyan)] text-glow-cyan noc-scroll">
                {rawKey}
              </code>
              <Button
                type="button"
                onClick={handleCopy}
                className="h-auto shrink-0 gap-1.5 border-[var(--noc-cyan)]/40 bg-[var(--noc-cyan)]/10 px-3 text-[11px] font-semibold text-[var(--noc-cyan)] hover:bg-[var(--noc-cyan)]/20 hover:text-[var(--noc-cyan)]"
                variant="outline"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
          </div>
        )}

        <DialogFooter className="gap-2">
          {!rawKey ? (
            <>
              <Button
                variant="ghost"
                onClick={() => onOpenChange(false)}
                className="h-8 border border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[11px] text-white/80 hover:bg-[var(--noc-panel-2)] hover:text-white"
              >
                Cancel
              </Button>
              <Button
                onClick={handleSubmit}
                disabled={creating}
                className="h-8 gap-1.5 bg-[var(--noc-cyan)]/15 px-3 text-[11px] font-semibold text-[var(--noc-cyan)] hover:bg-[var(--noc-cyan)]/25 hover:text-[var(--noc-cyan)]"
              >
                {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                {creating ? "Generating…" : "Generate key"}
              </Button>
            </>
          ) : (
            <Button
              onClick={() => onOpenChange(false)}
              className="h-8 gap-1.5 bg-[var(--noc-green)]/15 px-3 text-[11px] font-semibold text-[var(--noc-green)] hover:bg-[var(--noc-green)]/25 hover:text-[var(--noc-green)]"
            >
              <Check className="h-3.5 w-3.5" />
              Done
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- single API key row ---------- */
function ApiKeyRowView({
  k,
  onDeleted,
}: {
  k: ApiKeyRow;
  onDeleted: () => void;
}) {
  const { toast } = useToast();
  const [enabled, setEnabled] = useState(k.enabled);
  const [toggling, setToggling] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // keep local state in sync when the polled row changes
  useEffect(() => {
    queueMicrotask(() => setEnabled(k.enabled));
  }, [k.enabled]);

  const handleToggle = async (next: boolean) => {
    setEnabled(next);
    setToggling(true);
    try {
      const res = await fetch(`/api/gateway/api-keys/${k.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: next }),
      });
      if (!res.ok) throw new Error("Failed to update key");
      toast({
        title: next ? "Key enabled" : "Key disabled",
        description: k.label,
      });
    } catch (e) {
      setEnabled(!next);
      toast({
        variant: "destructive",
        title: "Update failed",
        description: e instanceof Error ? e.message : "Unknown error",
      });
    } finally {
      setToggling(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const res = await fetch(`/api/gateway/api-keys/${k.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete key");
      toast({ title: "Key revoked", description: k.label });
      onDeleted();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Delete failed",
        description: e instanceof Error ? e.message : "Unknown error",
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <TableRow className="border-[var(--noc-border)] hover:bg-[var(--noc-panel-2)]/60">
      <TableCell className="py-2.5 text-[12px] font-semibold text-white">{k.label}</TableCell>
      <TableCell className="py-2.5">
        <code className="rounded border border-[var(--noc-border)] bg-[var(--noc-bg)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--noc-cyan)]">
          {k.keyPrefix}…
        </code>
      </TableCell>
      <TableCell className="py-2.5">
        <code className="font-mono text-[11px] text-white/75">{k.allowedModels}</code>
      </TableCell>
      <TableCell className="py-2.5 font-mono text-[11px] text-white/75">
        ${k.dailyCostCap.toFixed(2)}
      </TableCell>
      <TableCell className="py-2.5 font-mono text-[11px] text-white/55">
        {k.ipAllowlist || <span className="italic text-[var(--muted-foreground)]">any</span>}
      </TableCell>
      <TableCell className="py-2.5">
        <Switch
          checked={enabled}
          disabled={toggling}
          onCheckedChange={handleToggle}
          className={
            enabled
              ? "data-[state=checked]:bg-[var(--noc-green)] data-[state=unchecked]:bg-white/10"
              : ""
          }
        />
      </TableCell>
      <TableCell className="py-2.5 font-mono text-[11px] text-white/55">
        {fmtTime(k.lastUsedAt)}
      </TableCell>
      <TableCell className="py-2.5 text-right">
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              disabled={deleting}
              className="h-7 gap-1 px-2 text-[10px] font-semibold text-[var(--noc-red)]/80 hover:bg-[var(--noc-red)]/10 hover:text-[var(--noc-red)]"
            >
              {deleting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
              Revoke
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent className="border-[var(--noc-border)] bg-[var(--noc-panel)] sm:max-w-[400px]">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-[14px] font-bold text-white">
                Revoke API key?
              </AlertDialogTitle>
              <AlertDialogDescription className="text-[12px] text-[var(--muted-foreground)]">
                The key <span className="font-mono text-[var(--noc-cyan)]">{k.keyPrefix}…</span> (
                <span className="font-semibold text-white/80">{k.label}</span>) will be permanently
                revoked. Any client still using it will receive 401 errors. This cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="h-8 border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[11px] text-white/80 hover:bg-[var(--noc-panel-2)] hover:text-white">
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={handleDelete}
                className="h-8 gap-1.5 bg-[var(--noc-red)]/15 text-[11px] font-semibold text-[var(--noc-red)] hover:bg-[var(--noc-red)]/25 hover:text-[var(--noc-red)]"
              >
                <Trash2 className="h-3 w-3" />
                Revoke key
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </TableCell>
    </TableRow>
  );
}

/* =================================================================
   Main view
   ================================================================= */
export function SecurityView() {
  const { toast } = useToast();
  const [state, setState] = useState<SecurityState | null>(null);
  const [loading, setLoading] = useState(true);
  const [genOpen, setGenOpen] = useState(false);
  const inFlight = useRef(false);

  const fetchSecurity = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const res = await fetch("/api/gateway/security", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load security state");
      const data = (await res.json()) as SecurityState;
      setState(data);
    } catch {
      // silent on poll; first-load shows toast
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => {
      fetchSecurity().catch(() => {
        toast({
          variant: "destructive",
          title: "Failed to load",
          description: "Could not fetch security posture.",
        });
      });
    }, 0);
    const t = window.setInterval(fetchSecurity, 5000);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(t);
    };
  }, [fetchSecurity, toast]);

  const apiKeys = state?.apiKeys ?? [];
  const events = state?.recentErrors ?? [];
  const exposed = state?.exposedKeys ?? 0;
  const failedAuth = state?.failedAuthLastHour ?? 0;

  return (
    <div className="space-y-3">
      <ViewHeader
        icon={ShieldCheck}
        title="Security"
        subtitle="Credential vault, API key governance, and audit trail"
        badge={{
          text: exposed > 0 ? "EXPOSURE" : "SECURE",
          tone: exposed > 0 ? "red" : "green",
        }}
        actions={
          <Button
            size="sm"
            onClick={() => setGenOpen(true)}
            className="h-8 gap-1.5 border-[var(--noc-cyan)]/40 bg-[var(--noc-cyan)]/10 px-3 text-[11px] font-semibold text-[var(--noc-cyan)] hover:bg-[var(--noc-cyan)]/20 hover:text-[var(--noc-cyan)]"
            variant="outline"
          >
            <Plus className="h-3.5 w-3.5" />
            Generate New Key
          </Button>
        }
      />

      {/* stats row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Provider Keys"
          value={state?.accountsCount ?? 0}
          icon={ShieldAlert}
          tone="var(--noc-cyan)"
        />
        <StatCard
          label="API Keys"
          value={apiKeys.length}
          icon={KeyRound}
          tone="var(--noc-violet)"
        />
        <StatCard
          label="Exposed Keys"
          value={exposed}
          icon={AlertTriangle}
          tone={exposed > 0 ? "var(--noc-red)" : "var(--noc-green)"}
        />
        <StatCard
          label="Failed Auth / hr"
          value={failedAuth}
          icon={ShieldCheck}
          tone={failedAuth > 0 ? "var(--noc-amber)" : "var(--noc-green)"}
        />
      </div>

      {/* API keys table */}
      <div className="noc-panel overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--noc-border)] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <KeyRound className="h-3.5 w-3.5 text-[var(--noc-cyan)]" />
            <span className="text-[12px] font-semibold uppercase tracking-wide text-white">
              API Keys
            </span>
            <span className="rounded-full border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--muted-foreground)]">
              {apiKeys.length}
            </span>
          </div>
        </div>
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-[12px] text-[var(--muted-foreground)]">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading keys…
          </div>
        ) : apiKeys.length === 0 ? (
          <div className="py-10 text-center text-[12px] text-[var(--muted-foreground)]">
            No API keys yet. Click <span className="font-mono text-[var(--noc-cyan)]">Generate New Key</span> to issue one.
          </div>
        ) : (
          <div className="overflow-x-auto noc-scroll">
            <Table>
              <TableHeader>
                <TableRow className="border-[var(--noc-border)] hover:bg-transparent">
                  <TableHead className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">Label</TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">Key Prefix</TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">Allowed Models</TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">Daily Cap</TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">IP Allowlist</TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">Enabled</TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">Last Used</TableHead>
                  <TableHead className="text-right text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {apiKeys.map((k) => (
                  <ApiKeyRowView key={k.id} k={k} onDeleted={fetchSecurity} />
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {/* recent security events */}
      <div className="noc-panel overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--noc-border)] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-3.5 w-3.5 text-[var(--noc-amber)]" />
            <span className="text-[12px] font-semibold uppercase tracking-wide text-white">
              Recent Security Events
            </span>
            <span className="rounded-full border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--muted-foreground)]">
              {events.length}
            </span>
          </div>
        </div>
        {events.length === 0 ? (
          <div className="py-8 text-center text-[12px] text-[var(--muted-foreground)]">
            No security events recorded. Failed auth attempts and routing errors will appear here.
          </div>
        ) : (
          <div className="max-h-96 overflow-y-auto noc-scroll divide-y divide-[var(--noc-border-soft)]">
            {events.map((e) => (
              <div
                key={e.id}
                className="noc-fade-up flex items-start gap-3 px-4 py-2.5 transition-colors hover:bg-[var(--noc-panel-2)]/60"
              >
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--noc-red)]" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="font-mono text-[var(--noc-red)]">{e.error ?? "Unknown error"}</span>
                    {e.client && (
                      <span className="rounded border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-1.5 py-0.5 font-mono text-[10px] text-white/70">
                        {e.client}
                      </span>
                    )}
                    {e.note && (
                      <span className="text-[10px] italic text-[var(--muted-foreground)]">{e.note}</span>
                    )}
                  </div>
                </div>
                <span className="flex shrink-0 items-center gap-1 font-mono text-[10px] text-[var(--muted-foreground)]">
                  <Clock className="h-2.5 w-2.5" />
                  {fmtTime(e.time)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <GenerateKeyDialog open={genOpen} onOpenChange={setGenOpen} onCreated={fetchSecurity} />
    </div>
  );
}
