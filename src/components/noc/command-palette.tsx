"use client";

import { useEffect } from "react";
import { Command as CommandPrimitive } from "cmdk";
import { useNoc } from "@/lib/noc/store";
import { COMMAND_ACTIONS, PROFILES } from "@/lib/noc/mock-data";
import { ICONS } from "@/lib/noc/icons";
import { Search, CornerDownLeft, ArrowRight } from "lucide-react";

export function CommandPalette() {
  const open = useNoc((s) => s.paletteOpen);
  const setOpen = useNoc((s) => s.setPaletteOpen);
  const toggleAutopilot = useNoc((s) => s.toggleAutopilot);
  const setProfile = useNoc((s) => s.setProfile);

  // global Ctrl/Cmd+K
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(!useNoc.getState().paletteOpen);
      }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [setOpen]);

  const run = (id: string) => {
    if (id === "toggle-autopilot") toggleAutopilot();
    if (id === "switch-profile") {
      // cycle to next profile
      const cur = useNoc.getState().activeProfile;
      const idx = PROFILES.findIndex((p) => p.id === cur);
      setProfile(PROFILES[(idx + 1) % PROFILES.length].id);
    }
    setOpen(false);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-4 pt-[12vh] backdrop-blur-sm"
      onClick={() => setOpen(false)}
    >
      <div
        className="noc-panel w-full max-w-xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <CommandPrimitive
          className="flex flex-col"
          loop
        >
          <div className="flex items-center gap-2.5 border-b border-[var(--noc-border)] px-4 py-3">
            <Search className="h-4 w-4 text-[var(--noc-cyan)]" />
            <CommandPrimitive.Input
              autoFocus
              placeholder="Search or run a command…"
              className="flex-1 bg-transparent text-[14px] text-white placeholder:text-[var(--muted-foreground)] focus:outline-none"
            />
            <kbd className="rounded border border-[var(--noc-border)] bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-[var(--muted-foreground)]">
              ESC
            </kbd>
          </div>
          <CommandPrimitive.List className="noc-scroll max-h-[360px] overflow-y-auto p-2">
            <CommandPrimitive.Empty className="px-3 py-8 text-center text-[12px] text-[var(--muted-foreground)]">
              No matching command.
            </CommandPrimitive.Empty>

            <CommandPrimitive.Group heading="Quick Actions" className="text-[var(--muted-foreground)]">
              {COMMAND_ACTIONS.map((a) => {
                const Icon = ICONS[a.icon] ?? ICONS.settings;
                return (
                  <CommandPrimitive.Item
                    key={a.id}
                    value={`${a.label} ${a.hint}`}
                    onSelect={() => run(a.id)}
                    className="group flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] text-white/90 data-[selected=true]:bg-[var(--noc-cyan)]/10 data-[selected=true]:text-[var(--noc-cyan)]"
                  >
                    <Icon className="h-4 w-4 shrink-0 opacity-80 data-[selected=true]:text-[var(--noc-cyan)]" />
                    <span className="flex-1">{a.label}</span>
                    <span className="rounded bg-white/5 px-1.5 py-0.5 text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">
                      {a.hint}
                    </span>
                    <CornerDownLeft className="h-3 w-3 opacity-0 data-[selected=true]:opacity-100" />
                  </CommandPrimitive.Item>
                );
              })}
            </CommandPrimitive.Group>

            <CommandPrimitive.Group heading="Switch Profile" className="mt-2 text-[var(--muted-foreground)]">
              {PROFILES.map((p) => (
                <CommandPrimitive.Item
                  key={p.id}
                  value={`profile ${p.name} ${p.desc} ${p.mode}`}
                  onSelect={() => {
                    setProfile(p.id);
                    setOpen(false);
                  }}
                  className="flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] text-white/90 data-[selected=true]:bg-[var(--noc-cyan)]/10"
                >
                  <span className="grid h-5 w-5 place-items-center rounded bg-[var(--noc-cyan)]/15 text-[9px] font-bold text-[var(--noc-cyan)]">
                    {p.name.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="flex-1">{p.name}</span>
                  <span className="text-[10px] text-[var(--muted-foreground)]">{p.desc}</span>
                  <ArrowRight className="h-3 w-3 opacity-0 data-[selected=true]:opacity-100" />
                </CommandPrimitive.Item>
              ))}
            </CommandPrimitive.Group>
          </CommandPrimitive.List>
          <div className="flex items-center justify-between border-t border-[var(--noc-border)] px-3 py-2 text-[10px] text-[var(--muted-foreground)]">
            <span className="flex items-center gap-2">
              <kbd className="rounded border border-[var(--noc-border)] bg-white/5 px-1 py-0.5 font-mono">↑↓</kbd> navigate
              <kbd className="rounded border border-[var(--noc-border)] bg-white/5 px-1 py-0.5 font-mono">↵</kbd> select
            </span>
            <span className="text-[var(--noc-cyan)]">Z.ROUTER · Command Center</span>
          </div>
        </CommandPrimitive>
      </div>
    </div>
  );
}
