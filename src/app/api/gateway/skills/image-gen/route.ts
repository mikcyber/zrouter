// Z.ROUTER — /api/gateway/skills/image-gen
// POST: generate an image from a text description using z-ai-web-dev-sdk images.generations.create.

import { NextRequest, NextResponse } from "next/server";
import ZAI from "z-ai-web-dev-sdk";

export const runtime = "nodejs";
export const maxDuration = 120;

let zaiPromise: Promise<any> | null = null;
async function getZai() {
  if (!zaiPromise) zaiPromise = ZAI.create();
  return zaiPromise;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const prompt: string = body?.prompt;
    if (!prompt || typeof prompt !== "string") {
      return NextResponse.json({ error: "prompt is required" }, { status: 400 });
    }
    const size = body?.size ?? "1024x1024";

    const zai = await getZai();
    const resp: any = await zai.images.generations.create({ prompt, size });

    const imageUrl = resp?.data?.[0]?.url ?? resp?.url ?? resp?.image_url ?? "";

    if (!imageUrl) {
      return NextResponse.json({ ok: false, error: "No image URL returned" }, { status: 500 });
    }

    return NextResponse.json({ ok: true, prompt, imageUrl });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }
}
