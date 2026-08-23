// Z.ROUTER — NOC mock data + types
// Visual fixture catalog used only by prototype/estimate views and shared types.
// It is not authoritative application state; production data must come from gateway APIs.

export type HealthState = "healthy" | "degraded" | "critical" | "local" | "offline";

export interface ClientNode {
  id: string;
  name: string;
  icon: string;
  status: "connected" | "idle";
  requests: number;
  tokens: number;
  cost: number;
}

export interface ModelNode {
  id: string;
  name: string;
  provider: string;
  latency: number; // ms
  health: HealthState;
  quota: number; // % remaining
  costPer1M: number;
  active: boolean;
}

export interface ProviderHealth {
  id: string;
  name: string;
  status: HealthState;
  latency: number;
  errorRate: number;
  rate429: number;
  quota: number;
  rpm: number;
  successRatio: number;
  accounts: number;
  circuit: "closed" | "open" | "half-open";
}

export interface RoutingProfile {
  id: string;
  name: string;
  desc: string;
  primary: string;
  fallbacks: string[];
  mode: "quality" | "balanced" | "cheap" | "fast" | "privacy" | "unlimited";
}

export interface TrafficEvent {
  id: string;
  time: string;
  client: string;
  task: string;
  model: string;
  latency: number;
  tokens: number;
  cost: number;
  status: "ok" | "fallback" | "cached" | "error";
  note?: string;
}

export interface StatSnapshot {
  requests: number;
  tokens: number;
  savedPct: number;
  cost: number;
  successPct: number;
  rpm: number;
  cacheHitPct: number;
}

export const CLIENTS: ClientNode[] = [
  { id: "cursor", name: "Cursor", icon: "cursor", status: "connected", requests: 8291, tokens: 18_400_000, cost: 7.91 },
  { id: "claude-code", name: "Claude Code", icon: "terminal", status: "connected", requests: 2104, tokens: 6_120_000, cost: 2.4 },
  { id: "codex", name: "Codex", icon: "code", status: "connected", requests: 1567, tokens: 4_010_000, cost: 1.62 },
  { id: "cline", name: "Cline", icon: "bot", status: "idle", requests: 540, tokens: 1_240_000, cost: 0.51 },
  { id: "copilot", name: "Copilot", icon: "github", status: "connected", requests: 389, tokens: 2_030_000, cost: 0.38 },
];

export const MODELS: ModelNode[] = [
  { id: "claude-opus", name: "Claude Opus", provider: "Anthropic", latency: 34, health: "healthy", quota: 78, costPer1M: 15, active: true },
  { id: "gpt-codex", name: "GPT Codex", provider: "OpenAI", latency: 52, health: "healthy", quota: 64, costPer1M: 10, active: true },
  { id: "gemini-pro", name: "Gemini Pro", provider: "Google", latency: 41, health: "healthy", quota: 88, costPer1M: 3.5, active: true },
  { id: "gemini-flash", name: "Gemini Flash", provider: "Google", latency: 18, health: "healthy", quota: 92, costPer1M: 0.75, active: true },
  { id: "deepseek", name: "DeepSeek V3", provider: "DeepSeek", latency: 88, health: "healthy", quota: 71, costPer1M: 0.9, active: true },
  { id: "openrouter", name: "OpenRouter Mix", provider: "OpenRouter", latency: 380, health: "degraded", quota: 40, costPer1M: 2.1, active: false },
  { id: "ollama", name: "qwen3-coder", provider: "Ollama · Local", latency: 11, health: "local", quota: 100, costPer1M: 0, active: true },
];

export const PROVIDERS: ProviderHealth[] = [
  { id: "anthropic", name: "Claude / Anthropic", status: "healthy", latency: 34, errorRate: 0.2, rate429: 0.1, quota: 78, rpm: 142, successRatio: 99.6, accounts: 3, circuit: "closed" },
  { id: "openai", name: "OpenAI", status: "healthy", latency: 51, errorRate: 0.4, rate429: 0.3, quota: 64, rpm: 98, successRatio: 99.1, accounts: 2, circuit: "closed" },
  { id: "gemini", name: "Google Gemini", status: "healthy", latency: 42, errorRate: 0.1, rate429: 0.0, quota: 88, rpm: 120, successRatio: 99.8, accounts: 2, circuit: "closed" },
  { id: "openrouter", name: "OpenRouter", status: "degraded", latency: 380, errorRate: 3.1, rate429: 2.4, quota: 40, rpm: 31, successRatio: 94.2, accounts: 1, circuit: "half-open" },
  { id: "deepseek", name: "DeepSeek", status: "healthy", latency: 82, errorRate: 0.6, rate429: 0.2, quota: 71, rpm: 64, successRatio: 98.9, accounts: 1, circuit: "closed" },
  { id: "ollama", name: "Ollama · Local GPU", status: "local", latency: 11, errorRate: 0.0, rate429: 0.0, quota: 100, rpm: 22, successRatio: 100, accounts: 1, circuit: "closed" },
];

export const PROFILES: RoutingProfile[] = [
  { id: "coding-extreme", name: "Coding Extreme", desc: "Max quality for hard coding", primary: "claude-opus", fallbacks: ["gpt-codex", "gemini-pro", "deepseek"], mode: "quality" },
  { id: "balanced", name: "Balanced", desc: "Quality vs cost tradeoff", primary: "gpt-codex", fallbacks: ["gemini-pro", "deepseek"], mode: "balanced" },
  { id: "cheap-coding", name: "Cheap Coding", desc: "Lowest cost per token", primary: "deepseek", fallbacks: ["gemini-flash", "ollama"], mode: "cheap" },
  { id: "fastest", name: "Fastest", desc: "Minimum latency", primary: "gemini-flash", fallbacks: ["ollama", "deepseek"], mode: "fast" },
  { id: "privacy", name: "Privacy Mode", desc: "Local-only, zero cloud", primary: "ollama", fallbacks: [], mode: "privacy" },
  { id: "long-context", name: "Long Context", desc: "100K+ context routing", primary: "gemini-pro", fallbacks: ["claude-opus"], mode: "quality" },
];

export const TASK_TYPES = [
  "Coding",
  "Architecture",
  "Debugging",
  "Simple Question",
  "Long Context",
  "Reasoning",
  "Cheap Task",
  "Private Data",
] as const;

export const SEED_TRAFFIC: TrafficEvent[] = [
  { id: "t1", time: "08:32:14", client: "Cursor", task: "Coding", model: "Claude Opus", latency: 34, tokens: 8421, cost: 0.13, status: "ok" },
  { id: "t2", time: "08:32:11", client: "Claude Code", task: "Architecture", model: "Claude Opus", latency: 41, tokens: 12204, cost: 0.18, status: "ok" },
  { id: "t3", time: "08:32:08", client: "Codex", task: "Coding", model: "GPT Codex", latency: 52, tokens: 6110, cost: 0.06, status: "ok" },
  { id: "t4", time: "08:32:05", client: "Cursor", task: "Simple Question", model: "Gemini Flash", latency: 18, tokens: 980, cost: 0.0, status: "cached", note: "cache hit" },
  { id: "t5", time: "08:32:01", client: "Cursor", task: "Coding", model: "DeepSeek V3", latency: 88, tokens: 4210, cost: 0.01, status: "fallback", note: "claude quota > 90%" },
  { id: "t6", time: "08:31:58", client: "Copilot", task: "Long Context", model: "Gemini Pro", latency: 41, tokens: 184_220, cost: 0.64, status: "ok" },
  { id: "t7", time: "08:31:54", client: "Cline", task: "Reasoning", model: "GPT Codex", latency: 64, tokens: 9920, cost: 0.09, status: "ok" },
];

export const SIDEBAR_NAV = [
  {
    group: "Overview",
    items: [
      { id: "dashboard", label: "Dashboard", icon: "layout-dashboard" },
      { id: "live-traffic", label: "Live Traffic", icon: "activity", badge: "LIVE" },
      { id: "ai-network", label: "AI Network", icon: "share-2" },
    ],
  },
  {
    group: "Vibe Coding",
    items: [
      { id: "vibe-coding", label: "Vibe Coding", icon: "sparkles", badge: "NEW" },
    ],
  },
  {
    group: "Routing",
    items: [
      { id: "router-studio", label: "Router Studio", icon: "workflow", badge: "NEW" },
      { id: "profiles", label: "Profiles", icon: "layers" },
      { id: "models", label: "Models", icon: "cpu" },
      { id: "combos", label: "Combos", icon: "combine" },
      { id: "load-balancer", label: "Load Balancer", icon: "scale" },
    ],
  },
  {
    group: "AI",
    items: [
      { id: "providers", label: "Providers", icon: "server" },
      { id: "accounts", label: "Accounts", icon: "users" },
      { id: "tools", label: "Tools", icon: "terminal", badge: "NEW" },
      { id: "local-ai", label: "Local AI", icon: "hard-drive" },
      { id: "benchmark", label: "Benchmark", icon: "gauge" },
    ],
  },
  {
    group: "Observability",
    items: [
      { id: "requests", label: "Requests", icon: "list" },
      { id: "traces", label: "Traces", icon: "route" },
      { id: "analytics", label: "Analytics", icon: "bar-chart-3" },
      { id: "costs", label: "Costs", icon: "dollar-sign" },
      { id: "token-savings", label: "Token Savings", icon: "coins" },
    ],
  },
  {
    group: "Developer",
    items: [
      { id: "api-keys", label: "API Keys", icon: "key-round" },
      { id: "clients", label: "Clients", icon: "monitor-smartphone" },
      { id: "playground", label: "Playground", icon: "flask-conical" },
      { id: "prompt-inspector", label: "Prompt Inspector", icon: "scan-search" },
    ],
  },
  {
    group: "System",
    items: [
      { id: "security", label: "Security", icon: "shield-check" },
      { id: "database", label: "Database", icon: "database" },
      { id: "backup", label: "Backup", icon: "archive" },
      { id: "logs", label: "Logs", icon: "scroll-text" },
      { id: "settings", label: "Settings", icon: "settings" },
      { id: "manual", label: "Manual Book", icon: "book-open", badge: "GUIDE" },
    ],
  },
] as const;

export const COMMAND_ACTIONS = [
  { id: "switch-profile", label: "Switch routing profile", hint: "Routing", icon: "layers" },
  { id: "add-provider", label: "Add provider", hint: "AI", icon: "server" },
  { id: "claude-quota", label: "Show Claude quota", hint: "AI", icon: "gauge" },
  { id: "restart-router", label: "Restart router", hint: "System", icon: "rotate-cw" },
  { id: "test-gemini", label: "Test Gemini connection", hint: "AI", icon: "zap" },
  { id: "open-request", label: "Open request #8127", hint: "Developer", icon: "list" },
  { id: "disable-deepseek", label: "Disable DeepSeek", hint: "AI", icon: "ban" },
  { id: "toggle-autopilot", label: "Toggle AI Autopilot", hint: "Routing", icon: "plane" },
  { id: "open-studio", label: "Open Visual Routing Studio", hint: "Routing", icon: "workflow" },
  { id: "run-benchmark", label: "Run model benchmark", hint: "AI", icon: "gauge" },
  { id: "clear-cache", label: "Flush response cache", hint: "System", icon: "eraser" },
  { id: "export-logs", label: "Export gateway logs", hint: "System", icon: "download" },
];

// 24-point cost sparkline (simulated daily burn)
export const COST_SERIES = [
  0.6, 0.8, 0.5, 0.4, 0.3, 0.2, 0.3, 0.5, 0.9, 1.2, 1.1, 1.4, 1.6, 1.3, 1.5, 1.8, 2.1, 1.9, 2.4, 2.2, 2.8, 2.5, 3.1, 3.4,
];

export const TOKEN_SERIES = [
  120, 180, 90, 70, 60, 40, 80, 140, 220, 310, 280, 360, 420, 380, 440, 520, 610, 560, 690, 640, 780, 720, 860, 940,
];

export const healthColor = (h: HealthState): string => {
  switch (h) {
    case "healthy":
      return "var(--noc-green)";
    case "degraded":
      return "var(--noc-amber)";
    case "critical":
    case "offline":
      return "var(--noc-red)";
    case "local":
      return "var(--noc-cyan)";
  }
};

export const healthLabel = (h: HealthState): string => {
  switch (h) {
    case "healthy":
      return "HEALTHY";
    case "degraded":
      return "DEGRADED";
    case "critical":
      return "CRITICAL";
    case "local":
      return "LOCAL";
    case "offline":
      return "OFFLINE";
  }
};
