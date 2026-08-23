// Z.ROUTER — Tools Catalog
// CLI coding tools + MITM IDE integrations that can connect to Z.ROUTER.
// Each tool has: detect command (check if installed), config method (env vars / config file), and connect instructions.

export type ToolCategory = "cli" | "mitm";
export type ToolStatus = "installed" | "not-configured" | "not-installed" | "unknown";

export interface ToolDef {
  id: string;
  name: string;
  category: ToolCategory;
  description: string;
  // command to check if installed (run on server)
  detectCommand: string;
  // how to configure (env vars or config file path)
  configType: "env" | "config-file" | "mitm-proxy";
  envVars?: { key: string; value: string; description: string }[];
  configFilePath?: string;
  configContent?: (baseUrl: string, apiKey: string) => string;
  // MITM proxy settings
  mitmProxyPort?: number;
  // docs URL
  docsUrl?: string;
  // install hint
  installHint?: string;
}

const GATEWAY_URL = "http://localhost:20128/api/v1";
const GATEWAY_KEY = "zr-local";

export const TOOLS_CATALOG: ToolDef[] = [
  // ---------- CLI Tools ----------
  {
    id: "claude-code",
    name: "Claude Code",
    category: "cli",
    description: "Anthropic's official CLI coding agent",
    detectCommand: "claude --version",
    configType: "env",
    envVars: [
      { key: "ANTHROPIC_BASE_URL", value: GATEWAY_URL, description: "Point Claude Code at Z.ROUTER" },
      { key: "ANTHROPIC_API_KEY", value: GATEWAY_KEY, description: "Any string (or real Z.ROUTER API key)" },
    ],
    docsUrl: "https://docs.anthropic.com/en/docs/claude-code",
    installHint: "npm install -g @anthropic-ai/claude-code",
  },
  {
    id: "open-claw",
    name: "Open Claw",
    category: "cli",
    description: "Open-source Claude Code alternative",
    detectCommand: "openclaw --version",
    configType: "env",
    envVars: [
      { key: "ANTHROPIC_BASE_URL", value: GATEWAY_URL, description: "Point Open Claw at Z.ROUTER" },
      { key: "ANTHROPIC_API_KEY", value: GATEWAY_KEY, description: "Any string" },
    ],
    installHint: "npm install -g open-claw",
  },
  {
    id: "openai-codex-cli",
    name: "OpenAI Codex CLI / App",
    category: "cli",
    description: "OpenAI's official Codex CLI",
    detectCommand: "codex --version",
    configType: "env",
    envVars: [
      { key: "OPENAI_BASE_URL", value: GATEWAY_URL, description: "Point Codex at Z.ROUTER" },
      { key: "OPENAI_API_KEY", value: GATEWAY_KEY, description: "Any string" },
    ],
    docsUrl: "https://github.com/openai/codex",
    installHint: "npm install -g @openai/codex",
  },
  {
    id: "opencode",
    name: "OpenCode",
    category: "cli",
    description: "Open-source AI coding agent",
    detectCommand: "opencode version",
    configType: "env",
    envVars: [
      { key: "OPENCODE_BASE_URL", value: GATEWAY_URL, description: "Point OpenCode at Z.ROUTER" },
      { key: "OPENCODE_API_KEY", value: GATEWAY_KEY, description: "Any string" },
    ],
    installHint: "curl -fsSL https://opencode.ai/install | bash",
  },
  {
    id: "claude-cowork",
    name: "Claude Cowork",
    category: "cli",
    description: "Collaborative Claude coding tool",
    detectCommand: "claude-cowork --version",
    configType: "env",
    envVars: [
      { key: "ANTHROPIC_BASE_URL", value: GATEWAY_URL, description: "Point at Z.ROUTER" },
      { key: "ANTHROPIC_API_KEY", value: GATEWAY_KEY, description: "Any string" },
    ],
  },
  {
    id: "hermes-agent",
    name: "Hermes Agent",
    category: "cli",
    description: "Multi-model coding agent",
    detectCommand: "hermes --version",
    configType: "env",
    envVars: [
      { key: "OPENAI_BASE_URL", value: GATEWAY_URL, description: "Point Hermes at Z.ROUTER" },
      { key: "OPENAI_API_KEY", value: GATEWAY_KEY, description: "Any string" },
    ],
  },
  {
    id: "factory-droid",
    name: "Factory Droid",
    category: "cli",
    description: "Factory.ai's Droid CLI",
    detectCommand: "droid --version",
    configType: "env",
    envVars: [
      { key: "OPENAI_BASE_URL", value: GATEWAY_URL, description: "Point Droid at Z.ROUTER" },
      { key: "OPENAI_API_KEY", value: GATEWAY_KEY, description: "Any string" },
    ],
    installHint: "npm install -g @factory-ai/droid",
  },
  {
    id: "cursor",
    name: "Cursor",
    category: "cli",
    description: "Cursor IDE — set base URL in settings",
    detectCommand: "cursor --version",
    configType: "config-file",
    configFilePath: "~/.cursor/config.json",
    configContent: (baseUrl, apiKey) => JSON.stringify({
      openai: { baseUrl, apiKey },
    }, null, 2),
    docsUrl: "https://cursor.sh/settings",
    installHint: "Download from https://cursor.sh",
  },
  {
    id: "cline",
    name: "Cline",
    category: "cli",
    description: "VS Code AI coding extension",
    detectCommand: "code --list-extensions | grep cline",
    configType: "env",
    envVars: [
      { key: "OPENAI_BASE_URL", value: GATEWAY_URL, description: "Point Cline at Z.ROUTER" },
      { key: "OPENAI_API_KEY", value: GATEWAY_KEY, description: "Any string" },
    ],
    installHint: "Install from VS Code marketplace: cline.cline",
  },
  {
    id: "kilo-code",
    name: "Kilo Code",
    category: "cli",
    description: "VS Code AI coding extension",
    detectCommand: "code --list-extensions | grep kilo-code",
    configType: "env",
    envVars: [
      { key: "OPENAI_BASE_URL", value: GATEWAY_URL, description: "Point Kilo at Z.ROUTER" },
      { key: "OPENAI_API_KEY", value: GATEWAY_KEY, description: "Any string" },
    ],
    installHint: "Install from VS Code marketplace: kilo.kilo-code",
  },
  {
    id: "roo",
    name: "Roo",
    category: "cli",
    description: "Roo Code VS Code extension",
    detectCommand: "code --list-extensions | grep rooveterinary",
    configType: "env",
    envVars: [
      { key: "OPENAI_BASE_URL", value: GATEWAY_URL, description: "Point Roo at Z.ROUTER" },
      { key: "OPENAI_API_KEY", value: GATEWAY_KEY, description: "Any string" },
    ],
    installHint: "Install from VS Code marketplace: rooveterinaryinc.roo-cline",
  },
  {
    id: "continue",
    name: "Continue",
    category: "cli",
    description: "Open-source AI coding assistant for VS Code / JetBrains",
    detectCommand: "code --list-extensions | grep continue",
    configType: "config-file",
    configFilePath: "~/.continue/config.json",
    configContent: (baseUrl, apiKey) => JSON.stringify({
      models: [{
        title: "Z.ROUTER",
        provider: "openai",
        model: "zai-glm-4.6",
        apiBase: baseUrl,
        apiKey,
      }],
    }, null, 2),
    docsUrl: "https://continue.dev",
    installHint: "Install from VS Code marketplace: continue.continue",
  },
  {
    id: "amp-cli",
    name: "Amp CLI",
    category: "cli",
    description: "Sourcegraph Amp coding agent",
    detectCommand: "amp --version",
    configType: "env",
    envVars: [
      { key: "OPENAI_BASE_URL", value: GATEWAY_URL, description: "Point Amp at Z.ROUTER" },
      { key: "OPENAI_API_KEY", value: GATEWAY_KEY, description: "Any string" },
    ],
    installHint: "npm install -g @sourcegraph/amp",
  },
  {
    id: "qwen-code",
    name: "Qwen Code",
    category: "cli",
    description: "Alibaba Qwen coding CLI",
    detectCommand: "qwen-code --version",
    configType: "env",
    envVars: [
      { key: "OPENAI_BASE_URL", value: GATEWAY_URL, description: "Point Qwen Code at Z.ROUTER" },
      { key: "OPENAI_API_KEY", value: GATEWAY_KEY, description: "Any string" },
    ],
    installHint: "npm install -g @qwen-code/qwen-code",
  },
  {
    id: "deepseek-tui",
    name: "DeepSeek TUI",
    category: "cli",
    description: "DeepSeek terminal UI",
    detectCommand: "deepseek-tui --version",
    configType: "env",
    envVars: [
      { key: "OPENAI_BASE_URL", value: GATEWAY_URL, description: "Point DeepSeek TUI at Z.ROUTER" },
      { key: "OPENAI_API_KEY", value: GATEWAY_KEY, description: "Any string" },
    ],
  },
  {
    id: "jcode",
    name: "jcode",
    category: "cli",
    description: "JCode AI coding CLI",
    detectCommand: "jcode --version",
    configType: "env",
    envVars: [
      { key: "OPENAI_BASE_URL", value: GATEWAY_URL, description: "Point jcode at Z.ROUTER" },
      { key: "OPENAI_API_KEY", value: GATEWAY_KEY, description: "Any string" },
    ],
  },
  {
    id: "grok-build",
    name: "Grok Build",
    category: "cli",
    description: "xAI Grok Build CLI",
    detectCommand: "grok-build --version",
    configType: "env",
    envVars: [
      { key: "OPENAI_BASE_URL", value: GATEWAY_URL, description: "Point Grok Build at Z.ROUTER" },
      { key: "OPENAI_API_KEY", value: GATEWAY_KEY, description: "Any string" },
    ],
  },
  {
    id: "devin-cli",
    name: "Devin CLI",
    category: "cli",
    description: "Cognition Devin CLI",
    detectCommand: "devin --version",
    configType: "env",
    envVars: [
      { key: "OPENAI_BASE_URL", value: GATEWAY_URL, description: "Point Devin at Z.ROUTER" },
      { key: "OPENAI_API_KEY", value: GATEWAY_KEY, description: "Any string" },
    ],
    installHint: "npm install -g @cognition/devin",
  },
  {
    id: "opendesign",
    name: "OpenDesign",
    category: "cli",
    description: "Open-source design AI",
    detectCommand: "opendesign --version",
    configType: "env",
    envVars: [
      { key: "OPENAI_BASE_URL", value: GATEWAY_URL, description: "Point OpenDesign at Z.ROUTER" },
      { key: "OPENAI_API_KEY", value: GATEWAY_KEY, description: "Any string" },
    ],
  },

  // ---------- MITM Tools ----------
  {
    id: "antigravity",
    name: "Antigravity",
    category: "mitm",
    description: "Google Antigravity IDE with MITM proxy",
    detectCommand: "which antigravity",
    configType: "mitm-proxy",
    mitmProxyPort: 20129,
    docsUrl: "https://antigravity.google.com",
    installHint: "Download from https://antigravity.google.com",
  },
  {
    id: "github-copilot",
    name: "GitHub Copilot",
    category: "mitm",
    description: "GitHub Copilot IDE with MITM proxy",
    detectCommand: "code --list-extensions | grep github.copilot",
    configType: "mitm-proxy",
    mitmProxyPort: 20130,
    docsUrl: "https://github.com/features/copilot",
    installHint: "Install GitHub Copilot extension in VS Code",
  },
  {
    id: "kiro",
    name: "Kiro",
    category: "mitm",
    description: "Kiro IDE with MITM proxy",
    detectCommand: "which kiro",
    configType: "mitm-proxy",
    mitmProxyPort: 20131,
    docsUrl: "https://kiro.dev",
    installHint: "Download from https://kiro.dev",
  },
];

export const TOOL_CATEGORY_LABELS: Record<ToolCategory, string> = {
  cli: "CLI Tools",
  mitm: "MITM Tools",
};

export const STATUS_LABELS: Record<ToolStatus, string> = {
  installed: "Terhubung",
  "not-configured": "Not configured",
  "not-installed": "Not installed",
  unknown: "Unknown",
};

export const STATUS_COLORS: Record<ToolStatus, string> = {
  installed: "var(--noc-green)",
  "not-configured": "var(--noc-amber)",
  "not-installed": "var(--noc-red)",
  unknown: "var(--muted-foreground)",
};
