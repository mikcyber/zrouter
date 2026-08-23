"use client";

import { useNoc } from "@/lib/noc/store";
import { Github, Heart } from "lucide-react";

export function Footer() {
  const online = useNoc((s) => s.online);
  const requests = useNoc((s) => s.requests);
  return (
    <footer className="mt-auto border-t border-[var(--noc-border)] bg-[var(--noc-panel)]/80 px-4 py-2.5 backdrop-blur-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-white/55">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5">
            <span
              className={`noc-pulse h-1.5 w-1.5 rounded-full ${online ? "bg-[var(--noc-green)] text-[var(--noc-green)]" : "bg-[var(--noc-red)] text-[var(--noc-red)]"}`}
            />
            <span className="font-mono">{online ? "all systems operational" : "gateway offline"}</span>
          </span>
          <span className="hidden h-3 w-px bg-[var(--noc-border)] sm:block" />
          <span className="hidden font-mono sm:inline">{requests.toLocaleString("en-US")} req routed</span>
          <span className="hidden h-3 w-px bg-[var(--noc-border)] md:block" />
          <span className="hidden font-mono md:inline">upstream: decolua/9router · synced 2h ago</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="font-mono">SQLite · local mode</span>
          <span className="hidden h-3 w-px bg-[var(--noc-border)] sm:block" />
          <a
            href="https://github.com/decolua/9router"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 transition-colors hover:text-white"
          >
            <Github className="h-3 w-3" /> Z.ROUTER
          </a>
          <span className="flex items-center gap-1">
            built with <Heart className="h-2.5 w-2.5 text-[var(--noc-red)]" /> NOC
          </span>
        </div>
      </div>
    </footer>
  );
}
