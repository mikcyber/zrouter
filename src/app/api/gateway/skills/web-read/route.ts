// Z.ROUTER — /api/gateway/skills/web-read
// POST: read and extract content from a URL using z-ai-web-dev-sdk functions.invoke("page_reader").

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
    const url: string = body?.url;
    if (!url || typeof url !== "string") {
      return NextResponse.json({ error: "url is required" }, { status: 400 });
    }

    const zai = await getZai();
    const result: any = await zai.functions.invoke("page_reader", { url });

    const title = result?.data?.title ?? "";
    // Strip HTML tags from the content
    const html = result?.data?.html ?? "";
    const content = html
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 8000);

    return NextResponse.json({ ok: true, url, title, content });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }
}
