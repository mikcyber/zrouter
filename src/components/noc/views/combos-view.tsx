"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Combine,
  Plus,
  Star,
  Flag,
  ArrowRight,
  Pencil,
  Trash2,
  Check,
  Loader2,
  X,
  GripVertical,
  AlertCircle,
} from "lucide-react";
import { ViewHeader } from "./view-header";
import { useNoc } from "@/lib/noc/store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";

/* ---------- types ---------- */
interface ChainModel {
  id: string;
  name: string;
  providerName: string | null;
}
interface Combo {
  id: string;
  name: string;
  description: string;
  mode: string;
  chain: string[];
  chainModels: ChainModel[];
  active: boolean;
}
interface GatewayModel {
  id: string;
  name: string;
  alias: string | null;
  providerName: string;
  providerId: string;
}

/* ---------- helpers ---------- */
const STEP_LABELS = ["Primary", "Fallback 1", "Fallback 2", "Emergency"];

function stepLabel(i: number, total: number): string {
  if (i === 0) return STEP_LABELS[0];
  if (i === total - 1 && total > 1) return STEP_LABELS[3];
  return STEP_LABELS[Math.min(i, STEP_LABELS.length - 1)] ?? `Step ${i + 1}`;
}

const MODE_TONE: Record<string, { color: string; label: string }> = {
  quality: { color: "var(--noc-violet)", label: "QUALITY" },
  balanced: { color: "var(--noc-cyan)", label: "BALANCED" },
  cheap: { color: "var(--noc-green)", label: "CHEAP" },
  fast: { color: "var(--noc-amber)", label: "FAST" },
  privacy: { color: "var(--noc-cyan)", label: "PRIVACY" },
  unlimited: { color: "var(--noc-violet)", label: "UNLIMITED" },
};

/* =================================================================
   Combo card
   ================================================================= */
function ComboCard({
  combo,
  onActivate,
  onEdit,
  onDelete,
  activating,
  deleting,
}: {
  combo: Combo;
  onActivate: () => void;
  onEdit: () => void;
  onDelete: () => void;
  activating: boolean;
  deleting: boolean;
}) {
  const tone = MODE_TONE[combo.mode] ?? MODE_TONE.balanced;
  const chain = combo.chainModels;

  return (
    <div
      className={`noc-panel flex flex-col p-4 transition-colors ${
        combo.active
          ? "glow-green border-[var(--noc-green)]/40"
          : "hover:border-[var(--noc-cyan)]/30"
      }`}
    >
      {/* header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-[14px] font-bold tracking-tight text-white">
              {combo.name}
            </h3>
            <span
              className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide"
              style={{
                backgroundColor: `color-mix(in oklch, ${tone.color} 14%, transparent)`,
                color: tone.color,
              }}
            >
              {tone.label}
            </span>
          </div>
          <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--muted-foreground)]">
            {combo.description || "No description"}
          </p>
        </div>
        {combo.active && (
          <span className="flex shrink-0 items-center gap-1 rounded border border-[var(--noc-green)]/40 bg-[var(--noc-green)]/10 px-1.5 py-0.5 text-[9px] font-bold text-[var(--noc-green)]">
            <span className="noc-pulse h-1.5 w-1.5 rounded-full bg-[var(--noc-green)]" />
            ACTIVE
          </span>
        )}
      </div>

      {/* visual chain */}
      <div className="mt-3">
        <div className="mb-1.5 text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">
          Routing chain · {chain.length} steps
        </div>
        <div className="space-y-1.5">
          {chain.map((m, i) => {
            const isPrimary = i === 0;
            const isEmergency = i === chain.length - 1 && chain.length > 1;
            const label = stepLabel(i, chain.length);
            return (
              <div key={`${m.id}-${i}`} className="flex items-center gap-2">
                {i > 0 && (
                  <ArrowRight className="h-3 w-3 shrink-0 text-[var(--muted-foreground)]" />
                )}
                {i === 0 && <Star className="h-3 w-3 shrink-0 fill-[var(--noc-cyan)] text-[var(--noc-cyan)]" />}
                {i > 0 && !isEmergency && (
                  <span className="grid h-3 w-3 shrink-0 place-items-center text-[var(--muted-foreground)]">
                    <span className="h-1 w-1 rounded-full bg-current" />
                  </span>
                )}
                {isEmergency && <Flag className="h-3 w-3 shrink-0 text-[var(--noc-amber)]" />}
                <span
                  className={`flex flex-1 items-center justify-between gap-2 rounded border px-2 py-1 text-[11px] ${
                    isPrimary
                      ? "border-[var(--noc-cyan)]/40 bg-[var(--noc-cyan)]/10 text-[var(--noc-cyan)]"
                      : isEmergency
                      ? "border-[var(--noc-amber)]/40 bg-[var(--noc-amber)]/10 text-[var(--noc-amber)]"
                      : "border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-white/75"
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{m.name || m.id}</span>
                    {m.providerName && (
                      <span className="block text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">
                        {m.providerName}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 rounded bg-black/30 px-1 py-0.5 text-[8px] font-bold uppercase tracking-wide text-current/80">
                    {label}
                  </span>
                </span>
              </div>
            );
          })}
          {chain.length === 0 && (
            <div className="rounded border border-dashed border-[var(--noc-border)] px-2 py-2 text-[10px] italic text-[var(--muted-foreground)]">
              Empty chain — add models to define routing order
            </div>
          )}
        </div>
      </div>

      {/* metadata strip */}
      <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[var(--noc-border)] pt-3 text-center">
        <div>
          <div className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">Steps</div>
          <div className="mt-0.5 font-mono text-[12px] font-bold text-white">{chain.length}</div>
        </div>
        <div>
          <div className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">Fallbacks</div>
          <div className="mt-0.5 font-mono text-[12px] font-bold text-white">{Math.max(0, chain.length - 1)}</div>
        </div>
        <div>
          <div className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">Providers</div>
          <div className="mt-0.5 font-mono text-[12px] font-bold text-white">
            {new Set(chain.map((c) => c.providerName)).size}
          </div>
        </div>
      </div>

      {/* actions */}
      <div className="mt-3 flex items-center gap-2">
        <Button
          size="sm"
          variant="ghost"
          disabled={combo.active || activating}
          onClick={onActivate}
          className={`h-7 flex-1 gap-1.5 rounded-md text-[11px] font-semibold ${
            combo.active
              ? "border border-[var(--noc-green)]/40 bg-[var(--noc-green)]/15 text-[var(--noc-green)]"
              : "bg-[var(--noc-cyan)]/15 text-[var(--noc-cyan)] hover:bg-[var(--noc-cyan)]/25"
          }`}
        >
          {activating ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : combo.active ? (
            <>
              <Check className="h-3 w-3" /> Activated
            </>
          ) : (
            "Activate"
          )}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={onEdit}
          className="h-7 gap-1.5 rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[11px] font-medium text-white/80 hover:border-[var(--noc-cyan)]/30 hover:text-white"
        >
          <Pencil className="h-3 w-3" />
          Edit
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={deleting}
          onClick={onDelete}
          className="h-7 gap-1.5 rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[11px] font-medium text-white/70 hover:border-[var(--noc-red)]/40 hover:bg-[var(--noc-red)]/10 hover:text-[var(--noc-red)]"
          aria-label="Delete combo"
        >
          {deleting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
        </Button>
      </div>
    </div>
  );
}

/* =================================================================
   New Combo Dialog with chain builder
   ================================================================= */
function NewComboDialog({
  open,
  onOpenChange,
  onCreated,
  models,
  modelsLoading,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
  models: GatewayModel[];
  modelsLoading: boolean;
}) {
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [chain, setChain] = useState<string[]>([""]);
  const [submitting, setSubmitting] = useState(false);

  // Reset form when dialog opens
  useEffect(() => {
    if (!open) return;
    queueMicrotask(() => {
      setName("");
      setDescription("");
      setChain([""]);
    });
  }, [open]);

  const validChain = useMemo(() => chain.filter((id) => id.trim() !== ""), [chain]);

  const updateStep = (i: number, value: string) => {
    setChain((c) => c.map((id, idx) => (idx === i ? value : id)));
  };
  const removeStep = (i: number) => {
    setChain((c) => (c.length === 1 ? c : c.filter((_, idx) => idx !== i)));
  };
  const addStep = () => {
    setChain((c) => [...c, ""]);
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      toast({ variant: "destructive", title: "Name required", description: "Give your combo a name." });
      return;
    }
    if (validChain.length < 2) {
      toast({
        variant: "destructive",
        title: "Chain too short",
        description: "A combo needs at least 2 models (primary + fallback).",
      });
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/gateway/profiles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          mode: "balanced",
          chain: validChain,
          active: false,
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error ?? "Create failed");
      }
      toast({
        title: "Combo created",
        description: `${name.trim()} — ${validChain.length} step chain saved.`,
      });
      onCreated();
      onOpenChange(false);
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Failed to create",
        description: e instanceof Error ? e.message : "Unknown error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-[var(--noc-border)] bg-[var(--noc-panel)] text-foreground sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[15px] font-bold text-white">
            <Combine className="h-4 w-4 text-[var(--noc-cyan)]" />
            New Custom Combo
          </DialogTitle>
          <DialogDescription className="text-[11px]">
            Chain two or more models. The router walks the chain on each failure — primary first, emergency last.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {/* name */}
          <div className="space-y-1.5">
            <Label className="text-[11px] font-medium text-white/85">Combo name</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Coding · Reasoning Fallback"
              className="h-8 border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[12px] text-white"
            />
          </div>

          {/* description */}
          <div className="space-y-1.5">
            <Label className="text-[11px] font-medium text-white/85">Description</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="When to use this combo…"
              rows={2}
              className="resize-none border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[12px] text-white"
            />
          </div>

          {/* chain builder */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-[11px] font-medium text-white/85">Chain (in order)</Label>
              <span className="text-[10px] text-[var(--muted-foreground)]">
                {validChain.length} step{validChain.length === 1 ? "" : "s"}
              </span>
            </div>
            <div className="space-y-2">
              {chain.map((id, i) => {
                const isPrimary = i === 0;
                const isEmergency = i === chain.length - 1 && chain.length > 1;
                const label = stepLabel(i, chain.length);
                return (
                  <div key={i} className="flex items-center gap-2">
                    <GripVertical className="h-3.5 w-3.5 shrink-0 text-[var(--muted-foreground)]" />
                    <span
                      className={`w-20 shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-center ${
                        isPrimary
                          ? "bg-[var(--noc-cyan)]/15 text-[var(--noc-cyan)]"
                          : isEmergency
                          ? "bg-[var(--noc-amber)]/15 text-[var(--noc-amber)]"
                          : "bg-[var(--noc-panel-2)] text-[var(--muted-foreground)]"
                      }`}
                    >
                      {label}
                    </span>
                    <Select value={id} onValueChange={(v) => updateStep(i, v)}>
                      <SelectTrigger className="h-8 flex-1 border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[12px] text-white">
                        <SelectValue placeholder={modelsLoading ? "Loading models…" : "Select a model"} />
                      </SelectTrigger>
                      <SelectContent className="border-[var(--noc-border)] bg-[var(--noc-panel)] text-[12px] text-white">
                        {models.map((m) => (
                          <SelectItem key={m.id} value={m.id} className="text-[12px]">
                            <span className="font-medium text-white">{m.name}</span>
                            <span className="ml-2 text-[10px] text-[var(--muted-foreground)]">
                              · {m.providerName}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => removeStep(i)}
                      disabled={chain.length === 1}
                      className="h-8 w-8 shrink-0 border border-[var(--noc-border)] bg-[var(--noc-panel-2)] p-0 text-white/60 hover:border-[var(--noc-red)]/40 hover:text-[var(--noc-red)]"
                      aria-label="Remove step"
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                );
              })}
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={addStep}
              disabled={modelsLoading || models.length === 0}
              className="h-7 gap-1.5 rounded-md border border-dashed border-[var(--noc-border)] bg-transparent text-[11px] font-medium text-[var(--muted-foreground)] hover:border-[var(--noc-cyan)]/40 hover:text-[var(--noc-cyan)]"
            >
              <Plus className="h-3 w-3" />
              Add Step
            </Button>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            className="h-8 border border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[12px] text-white/80"
          >
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={handleSubmit}
            disabled={submitting}
            className="h-8 gap-1.5 rounded-md bg-[var(--noc-cyan)] text-[12px] font-semibold text-black hover:bg-[var(--noc-cyan)]/80"
          >
            {submitting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />}
            Create Combo
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* =================================================================
   Empty state
   ================================================================= */
function EmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="noc-panel flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-full border border-[var(--noc-cyan)]/30 bg-[var(--noc-cyan)]/10 text-[var(--noc-cyan)]">
        <Combine className="h-6 w-6" />
      </span>
      <div>
        <h3 className="text-[14px] font-bold text-white">No combos yet</h3>
        <p className="mt-1 max-w-sm text-[11px] text-[var(--muted-foreground)]">
          A combo chains multiple models into a single unit. Primary model first, fallbacks in order, emergency model last.
        </p>
      </div>
      <Button
        size="sm"
        onClick={onCreate}
        className="h-8 gap-1.5 rounded-md bg-[var(--noc-cyan)] text-[12px] font-semibold text-black hover:bg-[var(--noc-cyan)]/80"
      >
        <Plus className="h-3.5 w-3.5" />
        Create your first combo
      </Button>
    </div>
  );
}

/* =================================================================
   Main view
   ================================================================= */
export function CombosView() {
  const { toast } = useToast();
  const setView = useNoc((s) => s.setView);

  const [combos, setCombos] = useState<Combo[]>([]);
  const [models, setModels] = useState<GatewayModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [modelsLoading, setModelsLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [activatingId, setActivatingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Combo | null>(null);

  // Only combos (2+ models in chain) are shown
  const validCombos = useMemo(() => combos.filter((c) => c.chain.length >= 2), [combos]);

  const fetchCombos = useCallback(async () => {
    try {
      const res = await fetch("/api/gateway/profiles", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load combos");
      const data = (await res.json()) as Combo[];
      setCombos(data);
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

  const fetchModels = useCallback(async () => {
    try {
      const res = await fetch("/api/gateway/models", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load models");
      const data = (await res.json()) as GatewayModel[];
      setModels(data);
    } catch {
      // non-fatal
    } finally {
      setModelsLoading(false);
    }
  }, []);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => {
      fetchCombos();
      fetchModels();
    }, 0);
    return () => window.clearTimeout(initialLoad);
  }, [fetchCombos, fetchModels]);

  const handleActivate = async (combo: Combo) => {
    setActivatingId(combo.id);
    try {
      const res = await fetch(`/api/gateway/profiles/${combo.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: true }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error ?? "Activate failed");
      }
      toast({
        title: "Combo activated",
        description: `${combo.name} is now the live routing preset.`,
      });
      await fetchCombos();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Activation failed",
        description: e instanceof Error ? e.message : "Unknown error",
      });
    } finally {
      setActivatingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeletingId(deleteTarget.id);
    try {
      const res = await fetch(`/api/gateway/profiles/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error ?? "Delete failed");
      }
      toast({
        title: "Combo deleted",
        description: `${deleteTarget.name} removed.`,
      });
      setDeleteTarget(null);
      await fetchCombos();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Delete failed",
        description: e instanceof Error ? e.message : "Unknown error",
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-3">
      <ViewHeader
        icon={Combine}
        title="Custom Combos"
        subtitle="Chain models into reusable multi-step combinations"
        badge={{
          text: `${validCombos.length} COMBO${validCombos.length === 1 ? "" : "S"}`,
          tone: "cyan",
        }}
        actions={
          <Button
            size="sm"
            onClick={() => setDialogOpen(true)}
            className="h-7 gap-1.5 rounded-md border border-[var(--noc-cyan)]/30 bg-[var(--noc-cyan)]/10 text-[11px] font-semibold text-[var(--noc-cyan)] hover:bg-[var(--noc-cyan)]/20"
          >
            <Plus className="h-3.5 w-3.5" />
            New Combo
          </Button>
        }
      />

      {/* legend */}
      <div className="noc-panel-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg px-3 py-2 text-[10px] text-[var(--muted-foreground)]">
        <span className="flex items-center gap-1.5">
          <Star className="h-2.5 w-2.5 fill-[var(--noc-cyan)] text-[var(--noc-cyan)]" /> Primary model
        </span>
        <span className="flex items-center gap-1.5">
          <ArrowRight className="h-2.5 w-2.5" /> Failover arrow
        </span>
        <span className="flex items-center gap-1.5">
          <Flag className="h-2.5 w-2.5 text-[var(--noc-amber)]" /> Emergency fallback
        </span>
        <span className="ml-auto">
          Activating a combo deactivates all others ·{" "}
          <button
            onClick={() => setView("router-studio")}
            className="font-mono text-[var(--noc-cyan)] hover:underline"
          >
            Open Router Studio →
          </button>
        </span>
      </div>

      {/* content */}
      {loading ? (
        <div className="noc-panel grid place-items-center py-12 text-[12px] text-[var(--muted-foreground)]">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--noc-cyan)]" />
          <span className="mt-2">Loading combos…</span>
        </div>
      ) : validCombos.length === 0 ? (
        <EmptyState onCreate={() => setDialogOpen(true)} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {validCombos.map((combo) => (
            <ComboCard
              key={combo.id}
              combo={combo}
              activating={activatingId === combo.id}
              deleting={deletingId === combo.id}
              onActivate={() => handleActivate(combo)}
              onEdit={() => setView("router-studio")}
              onDelete={() => setDeleteTarget(combo)}
            />
          ))}
          {/* dashed new combo card */}
          <button
            onClick={() => setDialogOpen(true)}
            className="flex min-h-[260px] flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-[var(--noc-border)] bg-transparent p-4 text-[var(--muted-foreground)] transition-colors hover:border-[var(--noc-cyan)]/40 hover:bg-[var(--noc-cyan)]/[0.03] hover:text-[var(--noc-cyan)]"
          >
            <span className="grid h-12 w-12 place-items-center rounded-full border border-[var(--noc-border)] bg-[var(--noc-panel-2)]">
              <Plus className="h-5 w-5" />
            </span>
            <span className="text-[12px] font-semibold">New Combo</span>
            <span className="text-[10px]">Chain models into a single routing unit</span>
          </button>
        </div>
      )}

      {/* profiles with <2 models info */}
      {!loading && combos.length > validCombos.length && (
        <div className="noc-panel flex items-center gap-2 border-[var(--noc-amber)]/30 px-3 py-2 text-[11px] text-[var(--muted-foreground)]">
          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[var(--noc-amber)]" />
          <span>
            {combos.length - validCombos.length} profile
            {combos.length - validCombos.length === 1 ? "" : "s"} with fewer than 2 models hidden. Add a fallback in{" "}
            <button onClick={() => setView("router-studio")} className="font-mono text-[var(--noc-cyan)] hover:underline">
              Router Studio
            </button>{" "}
            to promote them to combos.
          </span>
        </div>
      )}

      {/* new combo dialog */}
      <NewComboDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onCreated={fetchCombos}
        models={models}
        modelsLoading={modelsLoading}
      />

      {/* delete confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent className="border-[var(--noc-border)] bg-[var(--noc-panel)] text-foreground">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-[14px] font-bold text-white">
              <Trash2 className="h-4 w-4 text-[var(--noc-red)]" />
              Delete combo?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[12px] text-[var(--muted-foreground)]">
              {deleteTarget?.name} will be permanently removed. This action cannot be undone.
              {deleteTarget?.active && (
                <span className="mt-2 block rounded border border-[var(--noc-amber)]/40 bg-[var(--noc-amber)]/10 px-2 py-1 text-[11px] text-[var(--noc-amber)]">
                  ⚠ This is the currently active combo — deleting it will leave no active preset.
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-8 border border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[12px] text-white/80">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="h-8 gap-1.5 rounded-md bg-[var(--noc-red)] text-[12px] font-semibold text-white hover:bg-[var(--noc-red)]/80"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Combo
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
