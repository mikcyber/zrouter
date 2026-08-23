// Z.ROUTER — /api/gateway/skills/web-search
// POST: search the web. Uses z-ai CLI via spawn (safe, non-blocking).
// If the CLI is unavailable or fails, returns empty results gracefully.

import { NextRequest, NextResponse } from "next/server";
import { spawn } from "child_process";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const query: string = body?.query;
    if (!query || typeof query !== "string") {
      return NextResponse.json({ error: "query is required" }, { status: 400 });
    }

    const args = JSON.stringify({ query: query.slice(0, 200), num: 8 });

    const result = await new Promise<string>((resolve, reject) => {
      const child = spawn("z-ai", ["function", "-n", "web_search", "-a", args], {
        timeout: 30_000,
        stdio: ["pipe", "pipe", "pipe"],
      });
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (d) => (stdout += d.toString()));
      child.stderr.on("data", (d) => (stderr += d.toString()));
      child.on("error", (e) => reject(e));
      child.on("close", (code) => {
        if (code !== 0) reject(new Error(`z-ai exited ${code}: ${stderr.slice(0, 200)}`));
        else resolve(stdout);
      });
      // Ensure child is cleaned up if the request is aborted
      req.signal.addEventListener("abort", () => child.kill("SIGTERM"));
    });

    const arrayStart = result.indexOf("[");
    const arrayEnd = result.lastIndexOf("]");
    if (arrayStart === -1 || arrayEnd === -1) {
      return NextResponse.json({ ok: true, query, results: [] });
    }
    const jsonText = result.slice(arrayStart, arrayEnd + 1);
    const results = JSON.parse(jsonText);

    const normalized = (Array.isArray(results) ? results : []).map((r: any) => ({
      title: r.name ?? r.title ?? "",
      url: r.url ?? "",
      snippet: r.snippet ?? "",
      host: r.host_name ?? "",
      date: r.date ?? "",
    }));

    return NextResponse.json({ ok: true, query, results: normalized });
  } catch (e: any) {
    // Graceful failure — don't crash the server
    return NextResponse.json({ ok: false, error: e.message, results: [] }, { status: 500 });
  }
}
