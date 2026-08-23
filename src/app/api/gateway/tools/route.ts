// Z.ROUTER — /api/gateway/tools
// GET: detect which CLI/MITM tools are installed on the server.
// POST: configure a tool (write config file or save env vars).

import { NextRequest, NextResponse } from "next/server";
import { exec } from "child_process";
import { promisify } from "util";
import { TOOLS_CATALOG, type ToolStatus } from "@/lib/noc/tools-catalog";

const execAsync = promisify(exec);

export const runtime = "nodejs";
export const maxDuration = 30;

interface ToolDetectResult {
  id: string;
  name: string;
  status: ToolStatus;
  version?: string;
}

async function detectTool(command: string): Promise<{ installed: boolean; version?: string }> {
  try {
    const { stdout } = await execAsync(command, { timeout: 5000, shell: "/bin/bash" });
    const version = stdout.trim().split("\n")[0].slice(0, 100);
    return { installed: true, version };
  } catch {
    return { installed: false };
  }
}

export async function GET() {
  try {
    const results: ToolDetectResult[] = [];
    for (const tool of TOOLS_CATALOG) {
      const { installed, version } = await detectTool(tool.detectCommand);
      results.push({
        id: tool.id,
        name: tool.name,
        status: installed ? "installed" : "not-installed",
        version,
      });
    }
    return NextResponse.json({ ok: true, tools: results });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message, tools: [] }, { status: 500 });
  }
}

// POST: get connect instructions for a specific tool (env vars or config content)
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const toolId: string = body?.toolId;
    const apiKey: string = body?.apiKey || "zr-local";
    const baseUrl: string = body?.baseUrl || "http://localhost:20128/api/v1";

    const tool = TOOLS_CATALOG.find((t) => t.id === toolId);
    if (!tool) {
      return NextResponse.json({ error: "Tool not found" }, { status: 404 });
    }

    const instructions: any = {
      id: tool.id,
      name: tool.name,
      configType: tool.configType,
    };

    if (tool.configType === "env") {
      instructions.envVars = tool.envVars?.map((e) => ({
        ...e,
        value: e.key.includes("BASE_URL") ? baseUrl : apiKey,
      }));
      instructions.shellCommand = tool.envVars
        ?.map((e) => `export ${e.key}="${e.key.includes("BASE_URL") ? baseUrl : apiKey}"`)
        .join("\n");
      instructions.powershellCommand = tool.envVars
        ?.map((e) => `$env:${e.key}="${e.key.includes("BASE_URL") ? baseUrl : apiKey}"`)
        .join("\n");
    } else if (tool.configType === "config-file" && tool.configContent) {
      instructions.configFilePath = tool.configFilePath;
      instructions.configContent = tool.configContent(baseUrl, apiKey);
    } else if (tool.configType === "mitm-proxy") {
      instructions.mitmProxyPort = tool.mitmProxyPort;
      instructions.proxyUrl = `http://localhost:${tool.mitmProxyPort}`;
    }

    return NextResponse.json({ ok: true, instructions });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
