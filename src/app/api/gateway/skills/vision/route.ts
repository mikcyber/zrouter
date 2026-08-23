// Z.ROUTER — /api/gateway/skills/vision
// POST: analyze an image (screenshot, diagram) using VLM.

import { NextRequest, NextResponse } from "next/server";
import ZAI from "z-ai-web-dev-sdk";

export const runtime = "nodejs";
export const maxDuration = 60;

let zaiPromise: Promise<any> | null = null;
async function getZai() {
  if (!zaiPromise) zaiPromise = ZAI.create();
  return zaiPromise;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const image: string = body?.image; // URL or base64 data URI
    const prompt: string = body?.prompt ?? "Describe this image in detail, including any UI elements, code, or text visible.";

    if (!image || typeof image !== "string") {
      return NextResponse.json({ error: "image (URL or base64) is required" }, { status: 400 });
    }

    const zai = await getZai();

    let analysis = "";
    try {
      const resp = await (zai as any).chat.completions.createVision({
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: prompt },
              { type: "image_url", image_url: { url: image } },
            ],
          },
        ],
        thinking: { type: "disabled" },
      });
      analysis = resp?.choices?.[0]?.message?.content ?? "";
    } catch (e: any) {
      return NextResponse.json({ ok: false, error: `Vision unavailable: ${e.message}` }, { status: 501 });
    }

    return NextResponse.json({ ok: true, prompt, analysis });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }
}
