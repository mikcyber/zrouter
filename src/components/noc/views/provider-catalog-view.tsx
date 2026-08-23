"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Server,
  Search,
  Plus,
  Plug,
  Check,
  Trash2,
  Loader2,
  ExternalLink,
  KeyRound,
  Users,
  Boxes,
  ShieldCheck,
  Pencil,
} from "lucide-react";
import { ViewHeader } from "./view-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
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
import {
  PROVIDER_CATALOG,
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  METHOD_LABELS,
  METHOD_COLORS,
  type CatalogProvider,
  type ProviderCategory,
  type ConnectionMethod,
} from "@/lib/noc/provider-catalog";

/* ---------- types ---------- */
interface ModelSummary {
  id: string;
  name: string;
  alias: string | null;
  contextLen: number;
  inputPrice: number;
  outputPrice: number;
  enabled: boolean;
}

interface ConnectedProvider {
  id: string;
  name: string;
  kind: string;
  baseUrl: string | null;
  enabled: boolean;
  accountCount: number;
  modelCount: number;
  models: ModelSummary[];
}

interface AccountRow {
  id: string;
  providerId: string;
  providerName: string;
  label: string;
  quotaLimit: number;
  enabled: boolean;
  createdAt: string;
}

/* ---------- helpers ---------- */
function quotaLabel(q: number): string {
  if (!q || q <= 0) return "unlimited";
  return `$${q.toLocaleString("en-US")}`;
}

function methodStyle(method: ConnectionMethod): { color: string; bg: string; border: string } {
  const color = METHOD_COLORS[method];
  return {
    color,
    bg: `color-mix(in oklch, ${color} 14%, transparent)`,
    border: `color-mix(in oklch, ${color} 40%, transparent)`,
  };
}

function kindBadge(kind: string): { label: string; tone: string } {
  switch (kind) {
    case "anthropic-compatible":
      return { label: "Anthropic", tone: "var(--noc-amber)" };
    case "zai":
      return { label: "Z.AI", tone: "var(--noc-violet)" };
    case "openai-compatible":
    default:
      return { label: "OpenAI", tone: "var(--noc-cyan)" };
  }
}

/* ---------- stat mini-card ---------- */
function StatMini({
  label,
  value,
  tone,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  tone?: string;
  icon: typeof Server;
}) {
  return (
    <div className="noc-panel flex items-center justify-between gap-3 rounded-lg p-3.5">
      <div className="min-w-0">
        <div className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">{label}</div>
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

/* =================================================================
   Method badge
   ================================================================= */
function MethodBadge({ method, size = "sm" }: { method: ConnectionMethod; size?: "xs" | "sm" }) {
  const s = methodStyle(method);
  const cls =
    size === "xs"
      ? "rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide"
      : "rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide";
  return (
    <span
      className={cls}
      style={{ color: s.color, backgroundColor: s.bg, border: `1px solid ${s.border}` }}
    >
      {METHOD_LABELS[method]}
    </span>
  );
}

/* =================================================================
   Connected provider card (top section)
   ================================================================= */
function ConnectedProviderCard({
  provider,
  onManageAccounts,
  onDisconnect,
}: {
  provider: ConnectedProvider;
  onManageAccounts: (p: ConnectedProvider) => void;
  onDisconnect: (p: ConnectedProvider) => void;
}) {
  const { toast } = useToast();
  const [enabled, setEnabled] = useState(provider.enabled);
  const [toggling, setToggling] = useState(false);

  useEffect(() => {
    queueMicrotask(() => setEnabled(provider.enabled));
  }, [provider.enabled]);

  const handleToggle = async (next: boolean) => {
    setEnabled(next);
    setToggling(true);
    try {
      const res = await fetch(`/api/gateway/providers/${provider.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: next }),
      });
      if (!res.ok) throw new Error("Failed to update provider");
      toast({
        title: next ? "Provider enabled" : "Provider disabled",
        description: provider.name,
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

  const kb = kindBadge(provider.kind);

  return (
    <div className="noc-panel-2 group flex flex-col rounded-lg p-4 transition-colors hover:border-[var(--noc-cyan)]/30">
      {/* header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="noc-pulse h-2 w-2 shrink-0 rounded-full"
            style={{
              backgroundColor: enabled ? "var(--noc-green)" : "var(--noc-amber)",
              color: enabled ? "var(--noc-green)" : "var(--noc-amber)",
            }}
          />
          <div className="min-w-0">
            <div className="truncate text-[13px] font-semibold text-white">{provider.name}</div>
            <div className="mt-0.5 flex items-center gap-1.5">
              <span
                className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide"
                style={{
                  color: kb.tone,
                  backgroundColor: `color-mix(in oklch, ${kb.tone} 12%, transparent)`,
                }}
              >
                {kb.label}
              </span>
              <span
                className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${
                  enabled
                    ? "bg-[var(--noc-green)]/12 text-[var(--noc-green)]"
                    : "bg-[var(--noc-amber)]/12 text-[var(--noc-amber)]"
                }`}
              >
                {enabled ? "ONLINE" : "PAUSED"}
              </span>
            </div>
          </div>
        </div>
        <Switch
          checked={enabled}
          disabled={toggling}
          onCheckedChange={handleToggle}
          className="data-[state=checked]:bg-[var(--noc-green)] data-[state=unchecked]:bg-white/10"
        />
      </div>

      {/* baseUrl */}
      {provider.baseUrl && (
        <div className="mt-3 truncate rounded border border-[var(--noc-border)] bg-[var(--noc-panel)] px-2 py-1 font-mono text-[10px] text-white/55">
          {provider.baseUrl}
        </div>
      )}

      {/* counts */}
      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[var(--noc-border-soft)] pt-3">
        <div className="flex items-center gap-1.5">
          <Users className="h-3 w-3 text-[var(--muted-foreground)]" />
          <div className="flex flex-col leading-tight">
            <span className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]/70">Accounts</span>
            <span className="font-mono text-[12px] font-semibold text-white">{provider.accountCount}</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <Boxes className="h-3 w-3 text-[var(--muted-foreground)]" />
          <div className="flex flex-col leading-tight">
            <span className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]/70">Models</span>
            <span className="font-mono text-[12px] font-semibold text-white">{provider.modelCount}</span>
          </div>
        </div>
      </div>

      {/* actions */}
      <div className="mt-3 flex items-center gap-2 border-t border-[var(--noc-border-soft)] pt-3">
        <Button
          size="sm"
          variant="outline"
          onClick={() => onManageAccounts(provider)}
          className="h-7 flex-1 gap-1.5 border-[var(--noc-border)] bg-transparent px-2 text-[10px] font-semibold text-white/80 hover:border-[var(--noc-cyan)]/40 hover:bg-transparent hover:text-[var(--noc-cyan)]"
        >
          <Users className="h-3 w-3" />
          Manage Accounts
        </Button>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              size="sm"
              variant="outline"
              className="h-7 gap-1 border-[var(--noc-red)]/30 bg-transparent px-2 text-[10px] font-semibold text-[var(--noc-red)]/80 hover:border-[var(--noc-red)]/50 hover:bg-[var(--noc-red)]/10 hover:text-[var(--noc-red)]"
            >
              <Trash2 className="h-3 w-3" />
              Disconnect
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent className="border-[var(--noc-border)] bg-[var(--noc-panel)] sm:max-w-[400px]">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-[14px] font-bold text-white">
                Disconnect provider?
              </AlertDialogTitle>
              <AlertDialogDescription className="text-[12px] text-[var(--muted-foreground)]">
                Removing <span className="font-semibold text-white/80">{provider.name}</span> will also delete
                its <span className="font-mono text-[var(--noc-cyan)]">{provider.accountCount}</span> account
                {provider.accountCount === 1 ? "" : "s"} and{" "}
                <span className="font-mono text-[var(--noc-cyan)]">{provider.modelCount}</span> model
                {provider.modelCount === 1 ? "" : "s"}. This cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="h-8 border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[11px] text-white/80 hover:bg-[var(--noc-panel-2)] hover:text-white">
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={() => onDisconnect(provider)}
                className="h-8 gap-1.5 bg-[var(--noc-red)]/15 text-[11px] font-semibold text-[var(--noc-red)] hover:bg-[var(--noc-red)]/25 hover:text-[var(--noc-red)]"
              >
                <Trash2 className="h-3 w-3" />
                Disconnect
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}

/* =================================================================
   Catalog card
   ================================================================= */
function CatalogCard({
  catalog,
  connected,
  onConnect,
}: {
  catalog: CatalogProvider;
  connected: boolean;
  onConnect: (c: CatalogProvider) => void;
}) {
  return (
    <div
      className={`noc-panel-2 group flex flex-col rounded-lg p-3.5 transition-all hover:border-[var(--noc-cyan)]/30 ${
        connected ? "opacity-90" : ""
      }`}
    >
      {/* header: name + method badge */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[12.5px] font-bold text-white">{catalog.name}</div>
          <div className="mt-1">
            <MethodBadge method={catalog.method} size="xs" />
          </div>
        </div>
        {connected && (
          <span className="flex shrink-0 items-center gap-1 rounded border border-[var(--noc-green)]/40 bg-[var(--noc-green)]/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[var(--noc-green)]">
            <Check className="h-2.5 w-2.5" />
            Connected
          </span>
        )}
      </div>

      {/* description */}
      <p className="mt-2 line-clamp-2 text-[10.5px] leading-snug text-[var(--muted-foreground)]">
        {catalog.description}
      </p>

      {/* footer: model count + action */}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--noc-border-soft)] pt-2.5">
        <span className="font-mono text-[10px] text-[var(--muted-foreground)]">
          {catalog.defaultModels.length === 0
            ? "no default models"
            : `${catalog.defaultModels.length} model${catalog.defaultModels.length === 1 ? "" : "s"}`}
        </span>
        {connected ? (
          <Button
            size="sm"
            variant="ghost"
            disabled
            className="h-7 gap-1 px-2 text-[10px] font-semibold text-[var(--noc-green)] hover:bg-transparent hover:text-[var(--noc-green)]"
          >
            <Check className="h-3 w-3" />
            Connected
          </Button>
        ) : (
          <Button
            size="sm"
            variant="outline"
            onClick={() => onConnect(catalog)}
            className="h-7 gap-1 border-[var(--noc-green)]/40 bg-[var(--noc-green)]/8 px-2 text-[10px] font-bold text-[var(--noc-green)] hover:border-[var(--noc-green)]/60 hover:bg-[var(--noc-green)]/15 hover:text-[var(--noc-green)]"
          >
            <Plug className="h-3 w-3" />
            Connect
          </Button>
        )}
      </div>
    </div>
  );
}

/* =================================================================
   Connect dialog
   ================================================================= */
function ConnectDialog({
  catalog,
  open,
  onOpenChange,
  onConnected,
}: {
  catalog: CatalogProvider | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onConnected: () => void;
}) {
  const { toast } = useToast();
  const [label, setLabel] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [quotaLimit, setQuotaLimit] = useState("0");
  const [addModels, setAddModels] = useState(true);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!catalog) return;
    queueMicrotask(() => {
      setLabel(`My ${catalog.name}`);
      setApiKey("");
      setQuotaLimit("0");
      setAddModels(true);
      setCreating(false);
    });
  }, [catalog]);

  if (!catalog) return null;

  const method = catalog.method;
  const needsKey = method === "api-key";
  const s = methodStyle(method);

  const methodNote: Record<ConnectionMethod, string> = {
    "api-key": "Paste your provider API key. It is stored encrypted and never shown again.",
    oauth: "OAuth flow — you'll be redirected to login with your account.",
    free: "Free tier — no API key needed. A placeholder key is stored automatically.",
    local: "Local server — any string works as the key. A placeholder is stored automatically.",
  };

  const handleSubmit = async () => {
    if (!catalog) return;
    if (!label.trim()) {
      toast({ variant: "destructive", title: "Label required", description: "Give this account a label." });
      return;
    }
    if (needsKey && !apiKey.trim()) {
      toast({
        variant: "destructive",
        title: "API key required",
        description: "Paste the provider API key.",
      });
      return;
    }

    // resolve the apiKey value based on method
    const resolvedKey =
      method === "api-key"
        ? apiKey.trim()
        : method === "free"
          ? "free"
          : method === "local"
            ? "ollama"
            : method === "oauth"
              ? `oauth:${catalog.id}`
              : apiKey.trim();

    setCreating(true);
    try {
      // 1. create provider
      const provRes = await fetch("/api/gateway/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: catalog.name,
          kind: catalog.kind,
          baseUrl: catalog.baseUrl,
          enabled: true,
        }),
      });
      const provData = (await provRes.json()) as { id?: string; error?: string };
      if (!provRes.ok || !provData.id) {
        throw new Error(provData.error ?? "Failed to create provider");
      }
      const providerId = provData.id;

      // 2. create account
      const capNum = Number(quotaLimit);
      const accRes = await fetch("/api/gateway/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          providerId,
          label: label.trim(),
          apiKey: resolvedKey,
          quotaLimit: Number.isFinite(capNum) && capNum >= 0 ? capNum : 0,
          enabled: true,
        }),
      });
      const accData = (await accRes.json()) as { error?: string };
      if (!accRes.ok) {
        throw new Error(accData.error ?? "Failed to create account");
      }

      // 3. optionally add models
      let modelCount = 0;
      if (addModels && catalog.defaultModels.length > 0) {
        for (const m of catalog.defaultModels) {
          try {
            const mRes = await fetch("/api/gateway/models", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                providerId,
                name: m.name,
                alias: m.alias,
                contextLen: m.contextLen,
                inputPrice: m.inputPrice,
                outputPrice: m.outputPrice,
                enabled: true,
              }),
            });
            if (mRes.ok) modelCount++;
          } catch {
            // skip duplicate / failed model, continue
          }
        }
      }

      toast({
        title: `${catalog.name} connected`,
        description:
          modelCount > 0
            ? `Provider + account ready, ${modelCount} model${modelCount === 1 ? "" : "s"} added.`
            : "Provider + account ready.",
      });
      onConnected();
      onOpenChange(false);
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Connection failed",
        description: e instanceof Error ? e.message : "Unknown error",
      });
    } finally {
      setCreating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-[var(--noc-border)] bg-[var(--noc-panel)] text-foreground sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[15px] font-bold text-white">
            <Plug className="h-4 w-4 text-[var(--noc-green)]" />
            Connect {catalog.name}
          </DialogTitle>
          <DialogDescription className="text-[12px] text-[var(--muted-foreground)]">
            {catalog.description}
            {catalog.docsUrl && (
              <>
                {" "}
                <a
                  href={catalog.docsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-0.5 text-[var(--noc-cyan)] hover:underline"
                >
                  docs <ExternalLink className="h-3 w-3" />
                </a>
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {/* auth hint */}
          {(catalog.authHint || method !== "api-key") && (
            <div
              className="flex items-start gap-2 rounded-md border p-2.5 text-[11px] leading-snug"
              style={{
                borderColor: s.border,
                backgroundColor: s.bg,
                color: s.color,
              }}
            >
              <KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <div>
                <span className="font-semibold">{METHOD_LABELS[method]}:</span>{" "}
                <span className="opacity-90">{catalog.authHint ?? methodNote[method]}</span>
              </div>
            </div>
          )}

          {/* baseUrl */}
          <div className="space-y-1.5">
            <Label className="text-[11px] text-[var(--muted-foreground)]">Base URL</Label>
            <div className="truncate rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-3 py-2 font-mono text-[11px] text-white/70">
              {catalog.baseUrl}
            </div>
          </div>

          {/* label */}
          <div className="space-y-1.5">
            <Label htmlFor="cat-label" className="text-[11px] text-[var(--muted-foreground)]">
              Label
            </Label>
            <Input
              id="cat-label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. My OpenAI prod"
              className="h-9 border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[13px]"
            />
          </div>

          {/* api key (conditional) */}
          {needsKey && (
            <div className="space-y-1.5">
              <Label htmlFor="cat-key" className="text-[11px] text-[var(--muted-foreground)]">
                API key
              </Label>
              <Input
                id="cat-key"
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
          )}

          {/* oauth / free / local note */}
          {method !== "api-key" && (
            <div className="rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-3 py-2 text-[11px] text-[var(--muted-foreground)]">
              {methodNote[method]}
            </div>
          )}

          {/* quota limit + add models row */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="cat-quota" className="text-[11px] text-[var(--muted-foreground)]">
                Quota limit ($)
              </Label>
              <Input
                id="cat-quota"
                type="number"
                min={0}
                value={quotaLimit}
                onChange={(e) => setQuotaLimit(e.target.value)}
                className="h-9 border-[var(--noc-border)] bg-[var(--noc-panel-2)] font-mono text-[12px]"
              />
              <p className="text-[10px] text-[var(--muted-foreground)]">0 = unlimited</p>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label className="text-[11px] text-[var(--muted-foreground)]">Models</Label>
              <label
                htmlFor="cat-add-models"
                className="flex h-9 cursor-pointer items-center gap-2 rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-3"
              >
                <Checkbox
                  id="cat-add-models"
                  checked={addModels}
                  onCheckedChange={(v) => setAddModels(v === true)}
                  className="data-[state=checked]:border-[var(--noc-cyan)] data-[state=checked]:bg-[var(--noc-cyan)] data-[state=checked]:text-black"
                />
                <span className="text-[11px] text-white/80">
                  Add {catalog.defaultModels.length} default model
                  {catalog.defaultModels.length === 1 ? "" : "s"}
                </span>
              </label>
              <p className="text-[10px] text-[var(--muted-foreground)]">
                {catalog.defaultModels.length === 0
                  ? "No default models for this provider"
                  : "Auto-imports catalog defaults"}
              </p>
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
            className="h-8 gap-1.5 bg-[var(--noc-green)]/15 px-3 text-[11px] font-semibold text-[var(--noc-green)] hover:bg-[var(--noc-green)]/25 hover:text-[var(--noc-green)]"
          >
            {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plug className="h-3.5 w-3.5" />}
            {creating ? "Connecting…" : "Connect"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* =================================================================
   Manage accounts dialog (for connected providers)
   ================================================================= */
function ManageAccountsDialog({
  provider,
  open,
  onOpenChange,
}: {
  provider: ConnectedProvider | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { toast } = useToast();
  const [accounts, setAccounts] = useState<AccountRow[]>([]);
  const [loading, setLoading] = useState(false);
  const inFlight = useRef(false);

  // new account form
  const [newLabel, setNewLabel] = useState("");
  const [newKey, setNewKey] = useState("");
  const [newQuota, setNewQuota] = useState("0");
  const [adding, setAdding] = useState(false);

  const fetchAccounts = useCallback(async () => {
    if (!provider) return;
    if (inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    try {
      const res = await fetch("/api/gateway/accounts", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load accounts");
      const data = (await res.json()) as AccountRow[];
      setAccounts(data.filter((a) => a.providerId === provider.id));
    } catch {
      // silent
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, [provider]);

  useEffect(() => {
    if (!open || !provider) return;
    const initialLoad = window.setTimeout(() => {
      setNewLabel(`My ${provider.name} #${accounts.length + 1}`);
      setNewKey("");
      setNewQuota("0");
      fetchAccounts();
    }, 0);
    return () => window.clearTimeout(initialLoad);
  }, [open, provider, accounts.length, fetchAccounts]);

  const handleAdd = async () => {
    if (!provider) return;
    if (!newLabel.trim()) {
      toast({ variant: "destructive", title: "Label required" });
      return;
    }
    if (!newKey.trim()) {
      toast({ variant: "destructive", title: "API key required" });
      return;
    }
    setAdding(true);
    try {
      const capNum = Number(newQuota);
      const res = await fetch("/api/gateway/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          providerId: provider.id,
          label: newLabel.trim(),
          apiKey: newKey.trim(),
          quotaLimit: Number.isFinite(capNum) && capNum >= 0 ? capNum : 0,
          enabled: true,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Failed to add account");
      toast({ title: "Account added", description: newLabel });
      setNewLabel(`My ${provider.name} #${accounts.length + 2}`);
      setNewKey("");
      setNewQuota("0");
      fetchAccounts();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Failed to add account",
        description: e instanceof Error ? e.message : "Unknown error",
      });
    } finally {
      setAdding(false);
    }
  };

  const handleToggleAccount = async (acc: AccountRow, next: boolean) => {
    setAccounts((prev) => prev.map((a) => (a.id === acc.id ? { ...a, enabled: next } : a)));
    try {
      const res = await fetch(`/api/gateway/accounts/${acc.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: next }),
      });
      if (!res.ok) throw new Error("Failed to update");
      toast({ title: next ? "Account enabled" : "Account disabled", description: acc.label });
    } catch (e) {
      setAccounts((prev) => prev.map((a) => (a.id === acc.id ? { ...a, enabled: !next } : a)));
      toast({
        variant: "destructive",
        title: "Update failed",
        description: e instanceof Error ? e.message : "Unknown error",
      });
    }
  };

  const handleDeleteAccount = async (acc: AccountRow) => {
    try {
      const res = await fetch(`/api/gateway/accounts/${acc.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete");
      toast({ title: "Account removed", description: acc.label });
      fetchAccounts();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Delete failed",
        description: e instanceof Error ? e.message : "Unknown error",
      });
    }
  };

  if (!provider) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-[var(--noc-border)] bg-[var(--noc-panel)] text-foreground sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[15px] font-bold text-white">
            <Users className="h-4 w-4 text-[var(--noc-cyan)]" />
            {provider.name}
            <span className="ml-1 rounded border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--muted-foreground)]">
              {accounts.length} account{accounts.length === 1 ? "" : "s"}
            </span>
          </DialogTitle>
          <DialogDescription className="text-[12px] text-[var(--muted-foreground)]">
            Multi-account load balancing — add multiple keys and the router will distribute across them.
            {provider.baseUrl && (
              <span className="mt-1 block truncate font-mono text-[10px] text-white/55">{provider.baseUrl}</span>
            )}
          </DialogDescription>
        </DialogHeader>

        {/* existing accounts list */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
              Existing accounts
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={fetchAccounts}
              disabled={loading}
              className="h-6 gap-1 px-2 text-[10px] text-[var(--muted-foreground)] hover:bg-[var(--noc-panel-2)] hover:text-white"
            >
              {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Pencil className="h-3 w-3" />}
              Refresh
            </Button>
          </div>

          <div className="max-h-64 space-y-1.5 overflow-y-auto noc-scroll pr-1">
            {loading && accounts.length === 0 ? (
              <div className="flex items-center justify-center gap-2 py-6 text-[11px] text-[var(--muted-foreground)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Loading…
              </div>
            ) : accounts.length === 0 ? (
              <div className="py-6 text-center text-[11px] text-[var(--muted-foreground)]">
                No accounts yet — add the first one below.
              </div>
            ) : (
              accounts.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-3 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{
                        backgroundColor: a.enabled ? "var(--noc-green)" : "var(--noc-amber)",
                      }}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-[12px] font-semibold text-white">{a.label}</div>
                      <div className="font-mono text-[10px] text-[var(--muted-foreground)]">
                        {quotaLabel(a.quotaLimit)}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Switch
                      checked={a.enabled}
                      onCheckedChange={(v) => handleToggleAccount(a, v)}
                      className="data-[state=checked]:bg-[var(--noc-green)] data-[state=unchecked]:bg-white/10"
                    />
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-[var(--noc-red)]/70 hover:bg-[var(--noc-red)]/10 hover:text-[var(--noc-red)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent className="border-[var(--noc-border)] bg-[var(--noc-panel)] sm:max-w-[380px]">
                        <AlertDialogHeader>
                          <AlertDialogTitle className="text-[13px] font-bold text-white">
                            Delete account?
                          </AlertDialogTitle>
                          <AlertDialogDescription className="text-[11px] text-[var(--muted-foreground)]">
                            Remove <span className="font-semibold text-white/80">{a.label}</span> from{" "}
                            <span className="font-mono text-[var(--noc-cyan)]">{provider.name}</span>?
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel className="h-8 border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[11px] text-white/80 hover:bg-[var(--noc-panel-2)] hover:text-white">
                            Cancel
                          </AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => handleDeleteAccount(a)}
                            className="h-8 gap-1.5 bg-[var(--noc-red)]/15 text-[11px] font-semibold text-[var(--noc-red)] hover:bg-[var(--noc-red)]/25 hover:text-[var(--noc-red)]"
                          >
                            <Trash2 className="h-3 w-3" />
                            Delete
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* add account form */}
        <div className="space-y-2.5 rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] p-3">
          <div className="flex items-center gap-1.5">
            <Plus className="h-3 w-3 text-[var(--noc-cyan)]" />
            <span className="text-[10px] font-semibold uppercase tracking-wide text-white">Add another account</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Input
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="Label"
              className="h-8 border-[var(--noc-border)] bg-[var(--noc-panel)] text-[12px]"
            />
            <Input
              value={newQuota}
              onChange={(e) => setNewQuota(e.target.value)}
              type="number"
              min={0}
              placeholder="Quota $"
              className="h-8 border-[var(--noc-border)] bg-[var(--noc-panel)] font-mono text-[12px]"
            />
          </div>
          <Input
            value={newKey}
            onChange={(e) => setNewKey(e.target.value)}
            type="password"
            placeholder="API key (sk-…)"
            autoComplete="off"
            className="h-8 border-[var(--noc-border)] bg-[var(--noc-panel)] font-mono text-[12px]"
          />
          <Button
            onClick={handleAdd}
            disabled={adding}
            className="h-8 w-full gap-1.5 bg-[var(--noc-cyan)]/15 text-[11px] font-semibold text-[var(--noc-cyan)] hover:bg-[var(--noc-cyan)]/25 hover:text-[var(--noc-cyan)]"
          >
            {adding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            {adding ? "Adding…" : "Add account"}
          </Button>
        </div>

        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            className="h-8 border border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[11px] text-white/80 hover:bg-[var(--noc-panel-2)] hover:text-white"
          >
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* =================================================================
   Main view
   ================================================================= */
export function ProviderCatalogView() {
  const { toast } = useToast();
  const [providers, setProviders] = useState<ConnectedProvider[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [connectTarget, setConnectTarget] = useState<CatalogProvider | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);
  const [manageTarget, setManageTarget] = useState<ConnectedProvider | null>(null);
  const [manageOpen, setManageOpen] = useState(false);
  const [disconnecting, setDisconnecting] = useState<string | null>(null);
  const inFlight = useRef(false);

  const fetchProviders = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const res = await fetch("/api/gateway/providers", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load providers");
      const data = (await res.json()) as ConnectedProvider[];
      setProviders(data);
    } catch {
      // silent on poll
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => {
      fetchProviders().catch(() => {
        toast({
          variant: "destructive",
          title: "Failed to load",
          description: "Could not fetch providers.",
        });
      });
    }, 0);
    const t = window.setInterval(fetchProviders, 5000);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(t);
    };
  }, [fetchProviders, toast]);

  /* build a set of connected provider names (case-insensitive) */
  const connectedNames = new Set(providers.map((p) => p.name.toLowerCase().trim()));

  const handleConnect = (c: CatalogProvider) => {
    setConnectTarget(c);
    setConnectOpen(true);
  };

  const handleManageAccounts = (p: ConnectedProvider) => {
    setManageTarget(p);
    setManageOpen(true);
  };

  const handleDisconnect = async (p: ConnectedProvider) => {
    setDisconnecting(p.id);
    try {
      const res = await fetch(`/api/gateway/providers/${p.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to disconnect");
      toast({ title: "Provider disconnected", description: p.name });
      fetchProviders();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Disconnect failed",
        description: e instanceof Error ? e.message : "Unknown error",
      });
    } finally {
      setDisconnecting(null);
    }
  };

  /* filter catalog by search */
  const q = search.trim().toLowerCase();
  const filteredCatalog = q
    ? PROVIDER_CATALOG.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q) ||
          c.baseUrl.toLowerCase().includes(q),
      )
    : PROVIDER_CATALOG;

  /* stats */
  const totalConnected = providers.length;
  const totalAccounts = providers.reduce((s, p) => s + p.accountCount, 0);
  const totalModels = providers.reduce((s, p) => s + p.modelCount, 0);

  /* group filtered catalog by category */
  const grouped: Record<ProviderCategory, CatalogProvider[]> = {
    custom: [],
    oauth: [],
    free: [],
    "api-key": [],
  };
  for (const c of filteredCatalog) {
    grouped[c.category].push(c);
  }

  return (
    <div className="space-y-3">
      <ViewHeader
        icon={Server}
        title="Providers"
        subtitle="Kelola koneksi penyedia AI anda — 60+ providers supported"
        badge={{ text: `${totalConnected} CONNECTED`, tone: totalConnected > 0 ? "green" : "cyan" }}
      />

      {/* ===== stats row ===== */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatMini label="Connected" value={totalConnected} icon={Server} tone="var(--noc-cyan)" />
        <StatMini
          label="Total Accounts"
          value={totalAccounts}
          icon={Users}
          tone={totalAccounts > 0 ? "var(--noc-green)" : undefined}
        />
        <StatMini
          label="Total Models"
          value={totalModels}
          icon={Boxes}
          tone={totalModels > 0 ? "var(--noc-violet)" : undefined}
        />
        <StatMini
          label="Catalog Available"
          value={PROVIDER_CATALOG.length}
          icon={ShieldCheck}
          tone="var(--noc-amber)"
        />
      </div>

      {/* ===== Connected providers section ===== */}
      <section className="space-y-2">
        <div className="flex items-center justify-between border-b border-[var(--noc-border)] pb-1.5">
          <div className="flex items-center gap-2">
            <Server className="h-3.5 w-3.5 text-[var(--noc-green)]" />
            <span className="text-[12px] font-semibold uppercase tracking-wide text-white">
              Connected Providers
            </span>
            <span className="rounded-full border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--muted-foreground)]">
              {totalConnected}
            </span>
          </div>
          {disconnecting && (
            <span className="flex items-center gap-1 font-mono text-[10px] text-[var(--noc-amber)]">
              <Loader2 className="h-3 w-3 animate-spin" /> disconnecting…
            </span>
          )}
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-[12px] text-[var(--muted-foreground)]">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading connected providers…
          </div>
        ) : providers.length === 0 ? (
          <div className="noc-panel flex flex-col items-center justify-center gap-1.5 rounded-lg py-10 text-center">
            <Plug className="h-6 w-6 text-[var(--muted-foreground)]/60" />
            <p className="text-[12px] text-[var(--muted-foreground)]">
              No providers connected yet — browse the catalog below
            </p>
            <p className="text-[10px] text-[var(--muted-foreground)]/70">
              Click <span className="font-mono text-[var(--noc-green)]">Connect</span> on any card to add a
              provider
            </p>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {providers.map((p) => (
              <ConnectedProviderCard
                key={p.id}
                provider={p}
                onManageAccounts={handleManageAccounts}
                onDisconnect={handleDisconnect}
              />
            ))}
          </div>
        )}
      </section>

      {/* ===== Search ===== */}
      <div className="sticky top-0 z-10 -mx-1 flex items-center gap-2 bg-[var(--noc-bg)]/85 px-1 py-2 backdrop-blur">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted-foreground)]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search providers..."
            className="h-9 border-[var(--noc-border)] bg-[var(--noc-panel)] pl-9 text-[13px] text-white placeholder:text-[var(--muted-foreground)] focus-visible:border-[var(--noc-cyan)]/40"
          />
        </div>
        <span className="shrink-0 rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel)] px-2.5 py-1.5 font-mono text-[10px] text-[var(--muted-foreground)]">
          {filteredCatalog.length} / {PROVIDER_CATALOG.length}
        </span>
      </div>

      {/* ===== Catalog (grouped) ===== */}
      <section className="space-y-4">
        {CATEGORY_ORDER.map((cat) => {
          const items = grouped[cat];
          if (items.length === 0) return null;
          const connectedInCat = items.filter((c) => connectedNames.has(c.name.toLowerCase().trim())).length;
          return (
            <div key={cat} className="space-y-2">
              <div className="flex items-center justify-between border-b border-[var(--noc-border-soft)] pb-1.5">
                <div className="flex items-center gap-2">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{
                      backgroundColor:
                        cat === "custom"
                          ? "var(--noc-amber)"
                          : cat === "oauth"
                            ? "var(--noc-violet)"
                            : cat === "free"
                              ? "var(--noc-green)"
                              : "var(--noc-cyan)",
                    }}
                  />
                  <span className="text-[11px] font-bold uppercase tracking-wide text-white">
                    {CATEGORY_LABELS[cat]}
                  </span>
                  <span className="rounded-full border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--muted-foreground)]">
                    {items.length}
                  </span>
                </div>
                {connectedInCat > 0 && (
                  <span className="font-mono text-[10px] text-[var(--noc-green)]">
                    {connectedInCat} connected
                  </span>
                )}
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {items.map((c) => (
                  <CatalogCard
                    key={c.id}
                    catalog={c}
                    connected={connectedNames.has(c.name.toLowerCase().trim())}
                    onConnect={handleConnect}
                  />
                ))}
              </div>
            </div>
          );
        })}

        {filteredCatalog.length === 0 && (
          <div className="noc-panel flex flex-col items-center justify-center gap-1.5 rounded-lg py-12 text-center">
            <Search className="h-6 w-6 text-[var(--muted-foreground)]/60" />
            <p className="text-[12px] text-[var(--muted-foreground)]">
              No providers match <span className="font-mono text-white/80">{search}</span>
            </p>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSearch("")}
              className="h-7 text-[10px] text-[var(--noc-cyan)] hover:bg-[var(--noc-cyan)]/10"
            >
              Clear search
            </Button>
          </div>
        )}
      </section>

      {/* ===== Dialogs ===== */}
      <ConnectDialog
        catalog={connectTarget}
        open={connectOpen}
        onOpenChange={setConnectOpen}
        onConnected={fetchProviders}
      />
      <ManageAccountsDialog provider={manageTarget} open={manageOpen} onOpenChange={setManageOpen} />
    </div>
  );
}
