"use client";

import { useCallback, useEffect, useState } from "react";
import { BellRing, ExternalLink, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

interface UpdateStatus {
  currentVersion: string;
  latestVersion?: string;
  updateAvailable: boolean;
  releaseUrl?: string;
  releaseName?: string;
  publishedAt?: string;
  error?: string;
}

export function UpdateNotice() {
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [loading, setLoading] = useState(true);

  const checkForUpdate = useCallback(async (force = false) => {
    setLoading(true);
    try {
      const response = await fetch(`/api/gateway/update${force ? "?force=1" : ""}`, { cache: "no-store" });
      const data = await response.json() as UpdateStatus;
      const dismissedVersion = data.latestVersion ? window.localStorage.getItem("zrouter.dismissed-update") : null;
      setDismissed(Boolean(data.latestVersion && dismissedVersion === data.latestVersion));
      setStatus(data);
    } catch {
      // A release-check outage must never degrade the dashboard.
      setStatus(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void checkForUpdate(), 0);
    return () => window.clearTimeout(timer);
  }, [checkForUpdate]);

  const dismiss = () => {
    if (status?.latestVersion) window.localStorage.setItem("zrouter.dismissed-update", status.latestVersion);
    setDismissed(true);
  };

  if (loading || !status?.updateAvailable || dismissed) return null;

  const published = status.publishedAt ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(status.publishedAt)) : null;

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-[var(--noc-cyan)]/35 bg-[var(--noc-cyan)]/10 px-3 py-2.5 shadow-[0_0_24px_rgba(34,211,238,0.06)] sm:flex-row sm:items-center">
      <BellRing className="h-4 w-4 shrink-0 text-[var(--noc-cyan)]" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-[12px] font-semibold text-white">
          Update tersedia: Z.ROUTER v{status.latestVersion}
          <span className="ml-1.5 font-normal text-white/55">(terpasang v{status.currentVersion})</span>
        </p>
        <p className="mt-0.5 text-[10px] text-[var(--muted-foreground)]">
          {status.releaseName || "Rilis baru tersedia"}{published ? ` · diterbitkan ${published}` : ""}. Tinjau release notes sebelum melakukan update.
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {status.releaseUrl && (
          <Button asChild size="sm" className="h-7 bg-[var(--noc-cyan)] px-2.5 text-[10px] font-semibold text-[#061016] hover:bg-[var(--noc-cyan)]/90">
            <a href={status.releaseUrl} target="_blank" rel="noreferrer">
              Release notes <ExternalLink className="ml-1 h-3 w-3" />
            </a>
          </Button>
        )}
        <Button variant="ghost" size="icon" onClick={dismiss} className="h-7 w-7 text-[var(--muted-foreground)] hover:bg-white/10 hover:text-white" title="Dismiss this version" aria-label="Dismiss update notification">
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>
    </section>
  );
}

export function UpdateCheckButton() {
  const { toast } = useToast();
  const [checking, setChecking] = useState(false);

  const check = async () => {
    setChecking(true);
    try {
      const response = await fetch("/api/gateway/update?force=1", { cache: "no-store" });
      const data = await response.json() as UpdateStatus;
      if (data.updateAvailable) {
        window.location.reload();
        return;
      }
      toast({
        title: data.error ? "Update check unavailable" : "Z.ROUTER is up to date",
        description: data.error || `Installed version: v${data.currentVersion}. No newer stable GitHub release was found.`,
      });
    } catch {
      toast({ variant: "destructive", title: "Update check failed", description: "Unable to contact the configured GitHub repository." });
    } finally {
      setChecking(false);
    }
  };

  return (
    <Button variant="ghost" size="sm" onClick={() => void check()} disabled={checking} className="h-7 gap-1.5 px-2 text-[10px] text-[var(--muted-foreground)] hover:text-white" title="Check GitHub for a newer Z.ROUTER release">
      {checking ? <Loader2 className="h-3 w-3 animate-spin" /> : <BellRing className="h-3 w-3" />}
      <span className="hidden xl:inline">Check update</span>
    </Button>
  );
}
