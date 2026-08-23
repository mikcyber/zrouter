// Z.ROUTER — MITM Proxy Service
// Listens on ports 20129-20131 and forwards IDE traffic to the Z.ROUTER gateway.
// Each port is assigned to a specific IDE tool (Antigravity, GitHub Copilot, Kiro).
// The proxy adds the appropriate API key and routes through Z.ROUTER's load balancer.

const GATEWAY_URL = process.env.GATEWAY_URL || "http://127.0.0.1:3000";
const GATEWAY_API_KEY = process.env.GATEWAY_API_KEY || "zr-local";

interface MitmPort {
  port: number;
  tool: string;
  description: string;
}

const PORTS: MitmPort[] = [
  { port: 20129, tool: "Antigravity", description: "Google Antigravity IDE MITM proxy" },
  { port: 20130, tool: "GitHub Copilot", description: "GitHub Copilot IDE MITM proxy" },
  { port: 20131, tool: "Kiro", description: "Kiro IDE MITM proxy" },
];

async function handleRequest(req: Request, tool: string): Promise<Response> {
  const url = new URL(req.url);
  const targetUrl = `${GATEWAY_URL}${url.pathname}${url.search}`;

  // Clone headers and add Z.ROUTER auth
  const headers = new Headers(req.headers);
  headers.set("Authorization", `Bearer ${GATEWAY_API_KEY}`);
  headers.delete("host");

  // Forward the request to Z.ROUTER gateway
  const resp = await fetch(targetUrl, {
    method: req.method,
    headers,
    body: req.method !== "GET" && req.method !== "HEAD" ? await req.text() : undefined,
  });

  // Clone response headers
  const respHeaders = new Headers(resp.headers);
  respHeaders.set("x-mitm-tool", tool);
  respHeaders.set("x-mitm-routed-to", "z.router");

  // Check if streaming (SSE)
  const contentType = resp.headers.get("content-type") || "";
  if (contentType.includes("text/event-stream") && resp.body) {
    // Pass through streaming response
    return new Response(resp.body, {
      status: resp.status,
      statusText: resp.statusText,
      headers: respHeaders,
    });
  }

  const body = await resp.text();
  return new Response(body, {
    status: resp.status,
    statusText: resp.statusText,
    headers: respHeaders,
  });
}

// Start a server on each port
for (const { port, tool, description } of PORTS) {
  const server = Bun.serve({
    port,
    async fetch(req) {
      const url = new URL(req.url);
      console.log(`[${tool}] ${req.method} ${url.pathname}`);

      try {
        return await handleRequest(req, tool);
      } catch (e: any) {
        console.error(`[${tool}] Error: ${e.message}`);
        return new Response(
          JSON.stringify({ error: `MITM proxy error: ${e.message}` }),
          { status: 502, headers: { "Content-Type": "application/json" } },
        );
      }
    },
  });

  console.log(`✓ ${tool} MITM proxy listening on http://localhost:${port} — ${description}`);
  console.log(`  → forwards to ${GATEWAY_URL}/api/v1/* with key ${GATEWAY_API_KEY}`);
}

console.log(`\nZ.ROUTER MITM Proxy Service running.`);
console.log(`Configure your IDE to use one of the proxy URLs above.`);
console.log(`All traffic is routed through Z.ROUTER's load balancer + fallback chain.\n`);

// Handle graceful shutdown
process.on("SIGINT", () => {
  console.log("\nShutting down MITM proxies...");
  process.exit(0);
});
process.on("SIGTERM", () => {
  console.log("\nShutting down MITM proxies...");
  process.exit(0);
});
