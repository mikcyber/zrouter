"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Settings as SettingsIcon,
  Server,
  Route,
  Database as DatabaseIcon,
  GitBranch,
  Save,
  RotateCcw,
  Loader2,
  CircleDot,
  ShieldCheck,
} from "lucide-react";
import { ViewHeader } from "./view-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";

/* ---------- types & defaults ---------- */
interface SettingsForm {
  gatewayPort: string;
  autopilot: boolean;
  defaultProfile: string;
  "routing.defaultMode": string;
  "routing.maxFallbackDepth": number;
  "routing.costCeiling": number;
  "cache.enabled": boolean;
  "cache.ttlMinutes": number;
  "cache.semanticThreshold": number;
  "upstream.autoMerge": boolean;
  "upstream.cadence": string;
  "upstream.conflictStrategy": string;
}

const DEFAULTS: SettingsForm = {
  gatewayPort: "20128",
  autopilot: true,
  defaultProfile: "default",
  "routing.defaultMode": "balanced",
  "routing.maxFallbackDepth": 3,
  "routing.costCeiling": 10,
  "cache.enabled": true,
  "cache.ttlMinutes": 60,
  "cache.semanticThreshold": 85,
  "upstream.autoMerge": false,
  "upstream.cadence": "manual",
  "upstream.conflictStrategy": "prefer-local",
};

const ROUTING_MODES = [
  { value: "quality", label: "Quality" },
  { value: "balanced", label: "Balanced" },
  { value: "cheap", label: "Cheap" },
  { value: "fast", label: "Fast" },
  { value: "privacy", label: "Privacy" },
  { value: "unlimited", label: "Unlimited" },
];

const CADENCE_OPTIONS = [
  { value: "manual", label: "Manual" },
  { value: "hourly", label: "Hourly" },
  { value: "daily", label: "Daily" },
];

const CONFLICT_OPTIONS = [
  { value: "prefer-local", label: "Prefer local" },
  { value: "prefer-upstream", label: "Prefer upstream" },
  { value: "ask", label: "Ask" },
];

/* ---------- parsers ---------- */
function parseNum(v: string | undefined, def: number): number {
  if (v === undefined || v === "") return def;
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
}

function parseBool(v: string | undefined, def: boolean): boolean {
  if (v === undefined) return def;
  return v === "true";
}

function parseForm(raw: Record<string, string>): SettingsForm {
  return {
    gatewayPort: raw.gatewayPort ?? DEFAULTS.gatewayPort,
    autopilot: parseBool(raw.autopilot, DEFAULTS.autopilot),
    defaultProfile: raw.defaultProfile ?? DEFAULTS.defaultProfile,
    "routing.defaultMode": raw["routing.defaultMode"] ?? DEFAULTS["routing.defaultMode"],
    "routing.maxFallbackDepth": parseNum(
      raw["routing.maxFallbackDepth"],
      DEFAULTS["routing.maxFallbackDepth"],
    ),
    "routing.costCeiling": parseNum(raw["routing.costCeiling"], DEFAULTS["routing.costCeiling"]),
    "cache.enabled": parseBool(raw["cache.enabled"], DEFAULTS["cache.enabled"]),
    "cache.ttlMinutes": parseNum(raw["cache.ttlMinutes"], DEFAULTS["cache.ttlMinutes"]),
    "cache.semanticThreshold": parseNum(
      raw["cache.semanticThreshold"],
      DEFAULTS["cache.semanticThreshold"],
    ),
    "upstream.autoMerge": parseBool(raw["upstream.autoMerge"], DEFAULTS["upstream.autoMerge"]),
    "upstream.cadence": raw["upstream.cadence"] ?? DEFAULTS["upstream.cadence"],
    "upstream.conflictStrategy":
      raw["upstream.conflictStrategy"] ?? DEFAULTS["upstream.conflictStrategy"],
  };
}

function isDirty(a: SettingsForm, b: SettingsForm): boolean {
  return (Object.keys(a) as (keyof SettingsForm)[]).some((k) => a[k] !== b[k]);
}

/* ---------- reusable field wrappers ---------- */
function Section({
  icon: Icon,
  title,
  desc,
  children,
}: {
  icon: typeof Server;
  title: string;
  desc: string;
  children: React.ReactNode;
}) {
  return (
    <div className="noc-panel p-4">
      <div className="mb-3 flex items-start gap-2.5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-[var(--noc-cyan)]/30 bg-[var(--noc-cyan)]/10 text-[var(--noc-cyan)]">
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <h3 className="text-[13px] font-bold tracking-tight text-white">{title}</h3>
          <p className="text-[11px] text-[var(--muted-foreground)]">{desc}</p>
        </div>
      </div>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function Row({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] sm:items-center sm:gap-3">
      <div>
        <Label className="text-[11px] font-medium text-white/85">{label}</Label>
        {hint && <div className="text-[10px] text-[var(--muted-foreground)]">{hint}</div>}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

const selectCls =
  "h-8 border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[12px] text-white/85 hover:bg-[var(--noc-panel-2)]";
const inputCls =
  "h-8 border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[12px] text-white/85 font-mono";

/* =================================================================
   Main view
   ================================================================= */
export function SettingsView() {
  const { toast } = useToast();

  const [original, setOriginal] = useState<SettingsForm>(DEFAULTS);
  const [form, setForm] = useState<SettingsForm>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profileNames, setProfileNames] = useState<string[]>([]);
  const [currentPassword, setCurrentPassword] = useState("");
  const [nextPassword, setNextPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);

  const dirty = useMemo(() => isDirty(original, form), [original, form]);

  const fetchSettings = useCallback(async () => {
    try {
      const res = await fetch("/api/gateway/settings", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load settings");
      const data = (await res.json()) as Record<string, string>;
      const parsed = parseForm(data);
      setOriginal(parsed);
      setForm(parsed);
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Failed to load",
        description: e instanceof Error ? e.message : "Unknown error",
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const fetchProfiles = useCallback(async () => {
    try {
      const res = await fetch("/api/gateway/profiles", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { name: string }[];
      setProfileNames(data.map((p) => p.name));
    } catch {
      // non-fatal
    }
  }, []);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => {
      fetchSettings();
      fetchProfiles();
    }, 0);
    return () => window.clearTimeout(initialLoad);
  }, [fetchSettings, fetchProfiles]);

  const update = <K extends keyof SettingsForm>(key: K, value: SettingsForm[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/gateway/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error ?? "Save failed");
      }
      const data = (await res.json()) as Record<string, string>;
      const parsed = parseForm(data);
      setOriginal(parsed);
      setForm(parsed);
      toast({
        title: "Settings saved",
        description: "Gateway configuration updated.",
      });
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Save failed",
        description: e instanceof Error ? e.message : "Unknown error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setForm(original);
  };

  const handlePasswordChange = async () => {
    setChangingPassword(true);
    try {
      const response = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, nextPassword }),
      });
      const payload = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Password change failed");
      setCurrentPassword("");
      setNextPassword("");
      toast({ title: "Password changed", description: "The default password is no longer active. Network access can now be configured deliberately." });
    } catch (error) {
      toast({ variant: "destructive", title: "Password change failed", description: error instanceof Error ? error.message : "Unknown error" });
    } finally {
      setChangingPassword(false);
    }
  };

  return (
    <div className="space-y-3">
      <ViewHeader
        icon={SettingsIcon}
        title="Settings"
        subtitle="Global gateway configuration"
        badge={
          dirty
            ? { text: "UNSAVED", tone: "amber" }
            : { text: "SYNCED", tone: "green" }
        }
        actions={
          <div className="flex items-center gap-2">
            {dirty && (
              <span className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--noc-amber)]">
                <CircleDot className="h-3 w-3 noc-pulse" style={{ color: "var(--noc-amber)" }} />
                Unsaved changes
              </span>
            )}
            <Button
              variant="ghost"
              size="sm"
              disabled={!dirty || saving}
              onClick={handleReset}
              className="h-8 gap-1.5 border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-2.5 text-[11px] font-semibold text-white/80 hover:bg-[var(--noc-panel-2)] hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
            <Button
              size="sm"
              disabled={!dirty || saving || loading}
              onClick={handleSave}
              className="h-8 gap-1.5 border border-[var(--noc-cyan)]/40 bg-[var(--noc-cyan)]/10 px-3 text-[11px] font-semibold text-[var(--noc-cyan)] hover:bg-[var(--noc-cyan)]/20 hover:text-[var(--noc-cyan)]"
              variant="outline"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Save Changes
            </Button>
          </div>
        }
      />

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-10 text-[12px] text-[var(--muted-foreground)]">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading gateway configuration…
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {/* ===== Administrator Access ===== */}
          <Section
            icon={ShieldCheck}
            title="Administrator Access"
            desc="Change the first-run default password before enabling network access"
          >
            <Row label="Current password" hint="First local installation uses 123456">
              <Input type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} className={inputCls} autoComplete="current-password" />
            </Row>
            <Row label="New password" hint="Minimum 12 characters; default passwords are rejected">
              <Input type="password" value={nextPassword} onChange={(event) => setNextPassword(event.target.value)} className={inputCls} autoComplete="new-password" />
            </Row>
            <Button size="sm" variant="outline" disabled={changingPassword || !currentPassword || nextPassword.length < 12} onClick={handlePasswordChange} className="h-8 w-full border-[var(--noc-green)]/40 bg-[var(--noc-green)]/10 text-[11px] font-semibold text-[var(--noc-green)] hover:bg-[var(--noc-green)]/20 hover:text-[var(--noc-green)]">
              {changingPassword ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />}
              Change administrator password
            </Button>
          </Section>

          {/* ===== Gateway ===== */}
          <Section
            icon={Server}
            title="Gateway"
            desc="Listen configuration and autopilot behavior"
          >
            <Row label="Gateway port" hint="Port the gateway HTTP server binds to">
              <Input
                value={form.gatewayPort}
                onChange={(e) => update("gatewayPort", e.target.value)}
                className={inputCls}
                placeholder="20128"
              />
            </Row>
            <Row label="Autopilot" hint="Let the router pick the best model automatically">
              <div className="flex items-center gap-2">
                <Switch
                  checked={form.autopilot}
                  onCheckedChange={(v) => update("autopilot", v)}
                  className={
                    form.autopilot
                      ? "data-[state=checked]:bg-[var(--noc-green)] data-[state=unchecked]:bg-white/10"
                      : ""
                  }
                />
                <span className="font-mono text-[11px] text-white/70">
                  {form.autopilot ? "enabled" : "disabled"}
                </span>
              </div>
            </Row>
            <Row label="Default profile" hint="Routing preset used when no profile is specified">
              <Select
                value={form.defaultProfile}
                onValueChange={(v) => update("defaultProfile", v)}
              >
                <SelectTrigger className={selectCls + " w-full"}>
                  <SelectValue placeholder="default" />
                </SelectTrigger>
                <SelectContent className="border-[var(--noc-border)] bg-[var(--noc-panel)] text-[12px] text-white/85">
                  {profileNames.length === 0 ? (
                    <SelectItem value="default" className="focus:bg-[var(--noc-panel-2)] focus:text-[var(--noc-cyan)]">
                      default
                    </SelectItem>
                  ) : (
                    profileNames.map((n) => (
                      <SelectItem
                        key={n}
                        value={n}
                        className="focus:bg-[var(--noc-panel-2)] focus:text-[var(--noc-cyan)]"
                      >
                        {n}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </Row>
          </Section>

          {/* ===== Routing Policy ===== */}
          <Section
            icon={Route}
            title="Routing Policy"
            desc="Fallback depth and cost guardrails for the router"
          >
            <Row label="Default mode" hint="Default routing optimization target">
              <Select
                value={form["routing.defaultMode"]}
                onValueChange={(v) => update("routing.defaultMode", v)}
              >
                <SelectTrigger className={selectCls + " w-full"}>
                  <SelectValue placeholder="balanced" />
                </SelectTrigger>
                <SelectContent className="border-[var(--noc-border)] bg-[var(--noc-panel)] text-[12px] text-white/85">
                  {ROUTING_MODES.map((m) => (
                    <SelectItem
                      key={m.value}
                      value={m.value}
                      className="focus:bg-[var(--noc-panel-2)] focus:text-[var(--noc-cyan)]"
                    >
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Row>
            <Row label="Max fallback depth" hint="How many models to try before giving up">
              <Input
                type="number"
                min={1}
                max={10}
                value={form["routing.maxFallbackDepth"]}
                onChange={(e) =>
                  update("routing.maxFallbackDepth", Number(e.target.value) || 0)
                }
                className={inputCls}
              />
            </Row>
            <Row label="Cost ceiling" hint="Hard daily spend cap across all traffic ($/day)">
              <Input
                type="number"
                min={0}
                step={0.5}
                value={form["routing.costCeiling"]}
                onChange={(e) =>
                  update("routing.costCeiling", Number(e.target.value) || 0)
                }
                className={inputCls}
              />
            </Row>
          </Section>

          {/* ===== Cache Policy ===== */}
          <Section
            icon={DatabaseIcon}
            title="Cache Policy"
            desc="Semantic response cache for repeat prompts"
          >
            <Row label="Cache enabled" hint="Store and reuse responses for identical prompts">
              <div className="flex items-center gap-2">
                <Switch
                  checked={form["cache.enabled"]}
                  onCheckedChange={(v) => update("cache.enabled", v)}
                  className={
                    form["cache.enabled"]
                      ? "data-[state=checked]:bg-[var(--noc-cyan)] data-[state=unchecked]:bg-white/10"
                      : ""
                  }
                />
                <span className="font-mono text-[11px] text-white/70">
                  {form["cache.enabled"] ? "enabled" : "disabled"}
                </span>
              </div>
            </Row>
            <Row label="TTL (minutes)" hint="How long cached responses remain valid">
              <Input
                type="number"
                min={0}
                step={5}
                value={form["cache.ttlMinutes"]}
                onChange={(e) =>
                  update("cache.ttlMinutes", Number(e.target.value) || 0)
                }
                className={inputCls}
              />
            </Row>
            <Row
              label="Semantic similarity threshold"
              hint={`Cosine similarity required for a cache hit (current: ${form["cache.semanticThreshold"]}%)`}
            >
              <div className="flex items-center gap-3 pt-1">
                <Slider
                  value={[form["cache.semanticThreshold"]]}
                  onValueChange={(arr) =>
                    update("cache.semanticThreshold", arr[0] ?? 0)
                  }
                  min={0}
                  max={100}
                  step={1}
                  className="flex-1"
                />
                <span className="w-12 shrink-0 text-right font-mono text-[12px] font-bold text-[var(--noc-cyan)]">
                  {form["cache.semanticThreshold"]}%
                </span>
              </div>
            </Row>
          </Section>

          {/* ===== Upstream Sync ===== */}
          <Section
            icon={GitBranch}
            title="Upstream Sync"
            desc="Pull routing rules and model metadata from upstream"
          >
            <Row
              label="Auto-merge from deccolua/9router"
              hint="Periodically pull upstream defaults"
            >
              <div className="flex items-center gap-2">
                <Switch
                  checked={form["upstream.autoMerge"]}
                  onCheckedChange={(v) => update("upstream.autoMerge", v)}
                  className={
                    form["upstream.autoMerge"]
                      ? "data-[state=checked]:bg-[var(--noc-violet)] data-[state=unchecked]:bg-white/10"
                      : ""
                  }
                />
                <span className="font-mono text-[11px] text-white/70">
                  {form["upstream.autoMerge"] ? "enabled" : "disabled"}
                </span>
              </div>
            </Row>
            <Row label="Sync cadence" hint="How often to check for upstream updates">
              <Select
                value={form["upstream.cadence"]}
                onValueChange={(v) => update("upstream.cadence", v)}
              >
                <SelectTrigger className={selectCls + " w-full"}>
                  <SelectValue placeholder="manual" />
                </SelectTrigger>
                <SelectContent className="border-[var(--noc-border)] bg-[var(--noc-panel)] text-[12px] text-white/85">
                  {CADENCE_OPTIONS.map((o) => (
                    <SelectItem
                      key={o.value}
                      value={o.value}
                      className="focus:bg-[var(--noc-panel-2)] focus:text-[var(--noc-cyan)]"
                    >
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Row>
            <Row label="Conflict strategy" hint="How to resolve differences between local and upstream">
              <Select
                value={form["upstream.conflictStrategy"]}
                onValueChange={(v) => update("upstream.conflictStrategy", v)}
              >
                <SelectTrigger className={selectCls + " w-full"}>
                  <SelectValue placeholder="prefer-local" />
                </SelectTrigger>
                <SelectContent className="border-[var(--noc-border)] bg-[var(--noc-panel)] text-[12px] text-white/85">
                  {CONFLICT_OPTIONS.map((o) => (
                    <SelectItem
                      key={o.value}
                      value={o.value}
                      className="focus:bg-[var(--noc-panel-2)] focus:text-[var(--noc-cyan)]"
                    >
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Row>
          </Section>
        </div>
      )}
    </div>
  );
}
