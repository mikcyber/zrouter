"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Users,
  Plus,
  Pencil,
  Trash2,
  Loader2,
  ShieldCheck,
  Server,
  DollarSign,
  KeyRound,
} from "lucide-react";
import { ViewHeader } from "./view-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
interface AccountRow {
  id: string;
  providerId: string;
  providerName: string;
  label: string;
  quotaLimit: number;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

interface ProviderOption {
  id: string;
  name: string;
  kind: string;
}

/* ---------- helpers ---------- */
function fmtDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "2-digit",
    });
  } catch {
    return "—";
  }
}

function quotaLabel(q: number): string {
  if (!q || q <= 0) return "unlimited";
  return `$${q.toLocaleString("en-US")}`;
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
  icon: typeof Users;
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

/* ---------- add-account dialog ---------- */
function AddAccountDialog({
  open,
  onOpenChange,
  providers,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  providers: ProviderOption[];
  onCreated: () => void;
}) {
  const { toast } = useToast();
  const [providerId, setProviderId] = useState("");
  const [label, setLabel] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [quotaLimit, setQuotaLimit] = useState("0");
  const [enabled, setEnabled] = useState(true);
  const [creating, setCreating] = useState(false);

  const reset = () => {
    setProviderId("");
    setLabel("");
    setApiKey("");
    setQuotaLimit("0");
    setEnabled(true);
    setCreating(false);
  };

  const handleSubmit = async () => {
    if (!providerId) {
      toast({
        variant: "destructive",
        title: "Provider required",
        description: "Choose which provider this key belongs to.",
      });
      return;
    }
    if (!label.trim()) {
      toast({
        variant: "destructive",
        title: "Label required",
        description: "Give this account a label.",
      });
      return;
    }
    if (!apiKey.trim()) {
      toast({
        variant: "destructive",
        title: "API key required",
        description: "Paste the provider API key.",
      });
      return;
    }
    setCreating(true);
    try {
      const capNum = Number(quotaLimit);
      const res = await fetch("/api/gateway/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          providerId,
          label: label.trim(),
          apiKey: apiKey.trim(),
          quotaLimit: Number.isFinite(capNum) && capNum >= 0 ? capNum : 0,
          enabled,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? "Failed to create account");
      }
      toast({
        title: "Account added",
        description: `${label} now routed via selected provider.`,
      });
      onCreated();
      onOpenChange(false);
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Failed to add account",
        description: e instanceof Error ? e.message : "Unknown error",
      });
    } finally {
      setCreating(false);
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
            <Users className="h-4 w-4 text-[var(--noc-cyan)]" />
            Add account
          </DialogTitle>
          <DialogDescription className="text-[12px] text-[var(--muted-foreground)]">
            Add a provider API key. It is stored in the local database and never shown again after save; encryption at rest or an external secret manager is required for public production.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="acc-provider" className="text-[11px] text-[var(--muted-foreground)]">
              Provider
            </Label>
            <Select value={providerId} onValueChange={setProviderId}>
              <SelectTrigger
                id="acc-provider"
                className="h-9 border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[13px]"
              >
                <SelectValue placeholder="Select provider…" />
              </SelectTrigger>
              <SelectContent className="border-[var(--noc-border)] bg-[var(--noc-panel)]">
                {providers.length === 0 ? (
                  <SelectItem value="__none" disabled>
                    No providers — create one first
                  </SelectItem>
                ) : (
                  providers.map((p) => (
                    <SelectItem
                      key={p.id}
                      value={p.id}
                      className="text-[13px] focus:bg-[var(--noc-panel-2)]"
                    >
                      {p.name}
                      <span className="ml-2 font-mono text-[10px] text-[var(--muted-foreground)]">
                        {p.kind}
                      </span>
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="acc-label" className="text-[11px] text-[var(--muted-foreground)]">
              Label
            </Label>
            <Input
              id="acc-label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. OpenAI prod / personal"
              className="h-9 border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[13px]"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="acc-key" className="text-[11px] text-[var(--muted-foreground)]">
              API key
            </Label>
            <Input
              id="acc-key"
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="sk-…"
              autoComplete="off"
              className="h-9 border-[var(--noc-border)] bg-[var(--noc-panel-2)] font-mono text-[12px]"
            />
            <p className="text-[10px] text-[var(--muted-foreground)]">
              Stored encrypted; never displayed again after save.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="acc-quota" className="text-[11px] text-[var(--muted-foreground)]">
                Quota limit ($)
              </Label>
              <Input
                id="acc-quota"
                type="number"
                min={0}
                value={quotaLimit}
                onChange={(e) => setQuotaLimit(e.target.value)}
                className="h-9 border-[var(--noc-border)] bg-[var(--noc-panel-2)] font-mono text-[12px]"
              />
              <p className="text-[10px] text-[var(--muted-foreground)]">0 = unlimited</p>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="acc-enabled" className="text-[11px] text-[var(--muted-foreground)]">
                Enabled
              </Label>
              <div className="flex h-9 items-center gap-2 rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-3">
                <Switch
                  id="acc-enabled"
                  checked={enabled}
                  onCheckedChange={setEnabled}
                  className="data-[state=checked]:bg-[var(--noc-green)]"
                />
                <span className="font-mono text-[11px] text-white/80">
                  {enabled ? "ACTIVE" : "DISABLED"}
                </span>
              </div>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2">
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
            {creating ? "Adding…" : "Add account"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- edit-account dialog ---------- */
function EditAccountDialog({
  account,
  open,
  onOpenChange,
  onSaved,
}: {
  account: AccountRow | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const [label, setLabel] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [quotaLimit, setQuotaLimit] = useState("0");
  const [enabled, setEnabled] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!account) return;
    queueMicrotask(() => {
      setLabel(account.label);
      setApiKey("");
      setQuotaLimit(String(account.quotaLimit ?? 0));
      setEnabled(account.enabled);
    });
  }, [account]);

  const handleSubmit = async () => {
    if (!account) return;
    if (!label.trim()) {
      toast({
        variant: "destructive",
        title: "Label required",
        description: "Give this account a label.",
      });
      return;
    }
    setSaving(true);
    try {
      const capNum = Number(quotaLimit);
      const body: Record<string, unknown> = {
        label: label.trim(),
        quotaLimit: Number.isFinite(capNum) && capNum >= 0 ? capNum : 0,
        enabled,
      };
      if (apiKey.trim()) body.apiKey = apiKey.trim();
      const res = await fetch(`/api/gateway/accounts/${account.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? "Failed to update account");
      }
      toast({
        title: "Account updated",
        description: account.label,
      });
      onSaved();
      onOpenChange(false);
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Update failed",
        description: e instanceof Error ? e.message : "Unknown error",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-[var(--noc-border)] bg-[var(--noc-panel)] text-foreground sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[15px] font-bold text-white">
            <Pencil className="h-4 w-4 text-[var(--noc-cyan)]" />
            Edit account
          </DialogTitle>
          <DialogDescription className="text-[12px] text-[var(--muted-foreground)]">
            {account ? (
              <>
                <span className="font-semibold text-white/80">{account.label}</span>
                <span className="mx-1.5 text-[var(--muted-foreground)]">·</span>
                <span className="font-mono text-[10px] text-[var(--noc-cyan)]">
                  {account.providerName}
                </span>
              </>
            ) : (
              "Update account settings"
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="edit-label" className="text-[11px] text-[var(--muted-foreground)]">
              Label
            </Label>
            <Input
              id="edit-label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="h-9 border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[13px]"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-key" className="text-[11px] text-[var(--muted-foreground)]">
              API key
            </Label>
            <Input
              id="edit-key"
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="••••••••"
              autoComplete="off"
              className="h-9 border-[var(--noc-border)] bg-[var(--noc-panel-2)] font-mono text-[12px]"
            />
            <p className="text-[10px] text-[var(--muted-foreground)]">
              Leave blank to keep the current key.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="edit-quota" className="text-[11px] text-[var(--muted-foreground)]">
                Quota limit ($)
              </Label>
              <Input
                id="edit-quota"
                type="number"
                min={0}
                value={quotaLimit}
                onChange={(e) => setQuotaLimit(e.target.value)}
                className="h-9 border-[var(--noc-border)] bg-[var(--noc-panel-2)] font-mono text-[12px]"
              />
              <p className="text-[10px] text-[var(--muted-foreground)]">0 = unlimited</p>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-enabled" className="text-[11px] text-[var(--muted-foreground)]">
                Enabled
              </Label>
              <div className="flex h-9 items-center gap-2 rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-3">
                <Switch
                  id="edit-enabled"
                  checked={enabled}
                  onCheckedChange={setEnabled}
                  className="data-[state=checked]:bg-[var(--noc-green)]"
                />
                <span className="font-mono text-[11px] text-white/80">
                  {enabled ? "ACTIVE" : "DISABLED"}
                </span>
              </div>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            className="h-8 border border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[11px] text-white/80 hover:bg-[var(--noc-panel-2)] hover:text-white"
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={saving}
            className="h-8 gap-1.5 bg-[var(--noc-cyan)]/15 px-3 text-[11px] font-semibold text-[var(--noc-cyan)] hover:bg-[var(--noc-cyan)]/25 hover:text-[var(--noc-cyan)]"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Pencil className="h-3.5 w-3.5" />}
            {saving ? "Saving…" : "Save changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- single account row ---------- */
function AccountRowView({
  acc,
  onRefresh,
  onEdit,
}: {
  acc: AccountRow;
  onRefresh: () => void;
  onEdit: (a: AccountRow) => void;
}) {
  const { toast } = useToast();
  const [enabled, setEnabled] = useState(acc.enabled);
  const [toggling, setToggling] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    queueMicrotask(() => setEnabled(acc.enabled));
  }, [acc.enabled]);

  const handleToggle = async (next: boolean) => {
    setEnabled(next);
    setToggling(true);
    try {
      const res = await fetch(`/api/gateway/accounts/${acc.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: next }),
      });
      if (!res.ok) throw new Error("Failed to update account");
      toast({
        title: next ? "Account enabled" : "Account disabled",
        description: acc.label,
      });
      onRefresh();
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
      const res = await fetch(`/api/gateway/accounts/${acc.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete account");
      toast({ title: "Account removed", description: acc.label });
      onRefresh();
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
      <TableCell className="py-2.5 text-[12px] font-semibold text-white">{acc.label}</TableCell>
      <TableCell className="py-2.5">
        <div className="flex items-center gap-1.5">
          <Server className="h-3 w-3 text-[var(--muted-foreground)]" />
          <span className="text-[12px] text-white/80">{acc.providerName}</span>
        </div>
      </TableCell>
      <TableCell className="py-2.5 font-mono text-[11px] text-white/75">
        {acc.quotaLimit > 0 ? (
          <span className="text-[var(--noc-amber)]">{quotaLabel(acc.quotaLimit)}</span>
        ) : (
          <span className="italic text-[var(--muted-foreground)]">unlimited</span>
        )}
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
        {fmtDate(acc.createdAt)}
      </TableCell>
      <TableCell className="py-2.5 text-right">
        <div className="flex items-center justify-end gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onEdit(acc)}
            className="h-7 gap-1 px-2 text-[10px] font-semibold text-white/70 hover:bg-[var(--noc-cyan)]/10 hover:text-[var(--noc-cyan)]"
          >
            <Pencil className="h-3 w-3" />
            Edit
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                disabled={deleting}
                className="h-7 gap-1 px-2 text-[10px] font-semibold text-[var(--noc-red)]/80 hover:bg-[var(--noc-red)]/10 hover:text-[var(--noc-red)]"
              >
                {deleting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
                Delete
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="border-[var(--noc-border)] bg-[var(--noc-panel)] sm:max-w-[400px]">
              <AlertDialogHeader>
                <AlertDialogTitle className="text-[14px] font-bold text-white">
                  Delete account?
                </AlertDialogTitle>
                <AlertDialogDescription className="text-[12px] text-[var(--muted-foreground)]">
                  The account <span className="font-semibold text-white/80">{acc.label}</span> on
                  provider <span className="font-mono text-[var(--noc-cyan)]">{acc.providerName}</span>{" "}
                  will be removed. Requests using this account will fail until a replacement is added.
                  This cannot be undone.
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
                  Delete account
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </TableCell>
    </TableRow>
  );
}

/* =================================================================
   Main view
   ================================================================= */
export function AccountsView() {
  const { toast } = useToast();
  const [accounts, setAccounts] = useState<AccountRow[]>([]);
  const [providers, setProviders] = useState<ProviderOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<AccountRow | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const inFlight = useRef(false);

  const fetchAccounts = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const res = await fetch("/api/gateway/accounts", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load accounts");
      const data = (await res.json()) as AccountRow[];
      setAccounts(data);
    } catch {
      // silent on poll
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, []);

  const fetchProviders = useCallback(async () => {
    try {
      const res = await fetch("/api/gateway/providers", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load providers");
      const data = (await res.json()) as ProviderOption[];
      setProviders(data);
    } catch {
      // silent
    }
  }, []);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => {
      fetchAccounts().catch(() => {
        toast({
          variant: "destructive",
          title: "Failed to load",
          description: "Could not fetch accounts.",
        });
      });
      fetchProviders();
    }, 0);
    const t = window.setInterval(fetchAccounts, 5000);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(t);
    };
  }, [fetchAccounts, fetchProviders, toast]);

  const total = accounts.length;
  const enabledCount = accounts.filter((a) => a.enabled).length;
  const providersCount = providers.length;

  const openEdit = (a: AccountRow) => {
    setEditing(a);
    setEditOpen(true);
  };

  return (
    <div className="space-y-3">
      <ViewHeader
        icon={Users}
        title="Accounts"
        subtitle="Manage provider API keys and OAuth credentials"
        badge={{ text: `${total} TOTAL`, tone: "cyan" }}
        actions={
          <Button
            size="sm"
            onClick={() => setAddOpen(true)}
            className="h-8 gap-1.5 border-[var(--noc-cyan)]/40 bg-[var(--noc-cyan)]/10 px-3 text-[11px] font-semibold text-[var(--noc-cyan)] hover:bg-[var(--noc-cyan)]/20 hover:text-[var(--noc-cyan)]"
            variant="outline"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Account
          </Button>
        }
      />

      {/* ===== stats row ===== */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total Accounts" value={total} icon={Users} tone="var(--noc-cyan)" />
        <StatCard
          label="Enabled"
          value={enabledCount}
          icon={ShieldCheck}
          tone={enabledCount > 0 ? "var(--noc-green)" : "var(--noc-amber)"}
        />
        <StatCard label="Total Providers" value={providersCount} icon={Server} />
        <StatCard
          label="Unlimited Quota"
          value={accounts.filter((a) => a.quotaLimit <= 0).length}
          icon={DollarSign}
          tone="var(--noc-violet)"
        />
      </div>

      {/* ===== table ===== */}
      <div className="noc-panel overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--noc-border)] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <KeyRound className="h-3.5 w-3.5 text-[var(--noc-cyan)]" />
            <span className="text-[12px] font-semibold uppercase tracking-wide text-white">
              Credential Vault
            </span>
            <span className="rounded-full border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--muted-foreground)]">
              {total}
            </span>
          </div>
          <span className="font-mono text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">
            API keys never displayed
          </span>
        </div>
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-[12px] text-[var(--muted-foreground)]">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading accounts…
          </div>
        ) : accounts.length === 0 ? (
          <div className="py-10 text-center text-[12px] text-[var(--muted-foreground)]">
            No accounts yet. Click{" "}
            <span className="font-mono text-[var(--noc-cyan)]">Add Account</span> to add a provider
            key.
          </div>
        ) : (
          <div className="overflow-x-auto noc-scroll">
            <Table>
              <TableHeader>
                <TableRow className="border-[var(--noc-border)] hover:bg-transparent">
                  <TableHead className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">Label</TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">Provider</TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">Quota Limit</TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">Enabled</TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">Created</TableHead>
                  <TableHead className="text-right text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {accounts.map((a) => (
                  <AccountRowView
                    key={a.id}
                    acc={a}
                    onRefresh={fetchAccounts}
                    onEdit={openEdit}
                  />
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <AddAccountDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        providers={providers}
        onCreated={fetchAccounts}
      />
      <EditAccountDialog
        account={editing}
        open={editOpen}
        onOpenChange={setEditOpen}
        onSaved={fetchAccounts}
      />
    </div>
  );
}
