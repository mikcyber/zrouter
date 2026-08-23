"use client";
import { useRouter } from "next/navigation";
import { useNoc } from "@/lib/noc/store";
import { AnimatedNumber } from "./animated-number";
import { UpdateCheckButton } from "./update-notice";
import { DeveloperProfile } from "./developer-profile";
import {
  Search,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  Plane,
  ChevronDown,
  CircleDot,
  Command,
  LogOut,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

interface TopbarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onMobileOpen: () => void;
}

const MODE_LABEL: Record<string, string> = {
  quality: "Maximum Quality",
  balanced: "Balanced",
  cheap: "Cheapest",
  fast: "Fastest",
  privacy: "Privacy",
  unlimited: "Unlimited Coding",
};

export function Topbar({ collapsed, onToggleCollapse, onMobileOpen }: TopbarProps) {
  const router = useRouter();
  const { online, autopilot, toggleAutopilot, activeProfile, setProfile, clock, rpm, setPaletteOpen, profiles } = useNoc();
  const profile = profiles.find((p) => p.id === activeProfile);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  async function handleProfileMode(mode: string) {
    const target = profiles.find((item) => item.mode === mode);
    if (!target || target.id === activeProfile) return;
    const response = await fetch(`/api/gateway/profiles/${target.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: true }),
    });
    if (response.ok) setProfile(target.id);
  }

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-[var(--noc-border)] bg-[var(--noc-bg)]/85 px-4 backdrop-blur-md">
      <button
        onClick={onMobileOpen}
        className="grid h-8 w-8 place-items-center rounded-md text-[var(--muted-foreground)] transition-colors hover:bg-white/5 hover:text-white lg:hidden"
        aria-label="Open menu"
      >
        <Menu className="h-4 w-4" />
      </button>
      <button
        onClick={onToggleCollapse}
        className="hidden h-8 w-8 place-items-center rounded-md text-[var(--muted-foreground)] transition-colors hover:bg-white/5 hover:text-white lg:grid"
        aria-label="Toggle sidebar"
      >
        {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
      </button>

      {/* Gateway status */}
      <div className="flex items-center gap-2">
        <div
          className={`flex items-center gap-2 rounded-md border px-2.5 py-1 ${
            online
              ? "border-[var(--noc-green)]/30 bg-[var(--noc-green)]/10"
              : "border-[var(--noc-red)]/30 bg-[var(--noc-red)]/10"
          }`}
        >
          <span
            className={`noc-pulse h-2 w-2 rounded-full ${online ? "bg-[var(--noc-green)] text-[var(--noc-green)]" : "bg-[var(--noc-red)] text-[var(--noc-red)]"}`}
          />
          <span className={`text-[11px] font-bold tracking-wide ${online ? "text-[var(--noc-green)]" : "text-[var(--noc-red)]"}`}>
            GATEWAY ONLINE
          </span>
        </div>
        <div className="hidden items-center gap-1.5 rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-2.5 py-1 sm:flex">
          <CircleDot className="h-3 w-3 text-[var(--noc-cyan)]" />
          <span className="font-mono text-[11px] text-white/70">localhost:20128</span>
          <span className="mx-1 h-3 w-px bg-[var(--noc-border)]" />
          <span className="font-mono text-[11px] text-[var(--muted-foreground)]">
            <AnimatedNumber value={rpm} /> rpm
          </span>
        </div>
      </div>

      <div className="ml-auto flex items-center gap-2">
        {/* Search trigger */}
        <button
          onClick={() => setPaletteOpen(true)}
          className="group hidden items-center gap-2 rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-2.5 py-1.5 text-[var(--muted-foreground)] transition-colors hover:border-[var(--noc-cyan)]/40 hover:text-white md:flex"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="text-[12px]">Search or run commandâ€¦</span>
          <kbd className="ml-6 flex items-center gap-0.5 rounded border border-[var(--noc-border)] bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-[var(--muted-foreground)]">
            <Command className="h-2.5 w-2.5" />K
          </kbd>
        </button>
        <button
          onClick={() => setPaletteOpen(true)}
          className="grid h-8 w-8 place-items-center rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[var(--muted-foreground)] hover:text-white md:hidden"
          aria-label="Search"
        >
          <Search className="h-4 w-4" />
        </button>

        <DeveloperProfile />
        <UpdateCheckButton />

        {/* Profile selector */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex items-center gap-2 rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-2.5 py-1.5 text-left transition-colors hover:border-[var(--noc-cyan)]/40">
              <span className="grid h-5 w-5 place-items-center rounded bg-[var(--noc-cyan)]/15 text-[10px] font-bold text-[var(--noc-cyan)]">
                {(profile?.name ?? "--").slice(0, 2).toUpperCase()}
              </span>
              <span className="hidden flex-col leading-tight sm:flex">
                <span className="text-[11px] font-semibold text-white">{profile?.name ?? "No active profile"}</span>
                <span className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">
                  {profile ? MODE_LABEL[profile.mode] ?? profile.mode : "Not configured"}
                </span>
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-[var(--muted-foreground)]" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60 border-[var(--noc-border)] bg-[var(--noc-panel)]">
            <DropdownMenuLabel className="text-[11px] uppercase tracking-wide text-[var(--muted-foreground)]">
              Routing Profile
            </DropdownMenuLabel>
            <DropdownMenuSeparator className="bg-[var(--noc-border)]" />
            {profiles.map((p) => (
              <DropdownMenuItem
                key={p.id}
                onSelect={() => void handleProfileMode(p.mode)}
                className={`flex items-start gap-2 py-2 ${activeProfile === p.id ? "bg-[var(--noc-cyan)]/10" : ""}`}
              >
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded bg-white/5 text-[9px] font-bold text-white/80">
                  {p.name.slice(0, 2).toUpperCase()}
                </span>
                <span className="flex flex-col">
                  <span className="text-[12px] font-medium text-white">{p.name}</span>
                  <span className="text-[10px] text-[var(--muted-foreground)]">{p.description}</span>
                </span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Autopilot toggle */}
        <button
          onClick={toggleAutopilot}
          className={`relative flex items-center gap-2 overflow-hidden rounded-md border px-3 py-1.5 font-bold transition-all ${
            autopilot
              ? "border-[var(--noc-cyan)]/50 bg-[var(--noc-cyan)]/15 text-[var(--noc-cyan)] glow-cyan"
              : "border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[var(--muted-foreground)]"
          }`}
          aria-pressed={autopilot}
        >
          <Plane className={`h-3.5 w-3.5 ${autopilot ? "-rotate-45" : ""} transition-transform`} />
          <span className="text-[11px] tracking-wide">{autopilot ? "AUTOPILOT" : "MANUAL"}</span>
          {autopilot && <span className="noc-scan absolute inset-0 pointer-events-none" />}
        </button>

        <button
          onClick={handleLogout}
          className="grid h-8 w-8 place-items-center rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[var(--muted-foreground)] transition-colors hover:border-red-400/40 hover:text-red-200"
          aria-label="Sign out"
          title="Sign out"
        >
          <LogOut className="h-3.5 w-3.5" />
        </button>

        {/* Clock */}
        <div className="hidden flex-col items-end leading-none lg:flex">
          <span className="font-mono text-[14px] font-semibold tabular-nums text-white">{clock}</span>
          <span className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">Asia/Jakarta</span>
        </div>
      </div>
    </header>
  );
}
