import { NextResponse } from "next/server";
import { supabaseConfigured } from "@/lib/supabase";
import { rateLimited } from "@/lib/ratelimit";
import { recordScan } from "@/lib/record-scan";

export const dynamic = "force-dynamic";

// Records a finished scan. The check page's scan route records server-side
// itself; this endpoint exists for clients that already hold a result.
export async function POST(req: Request) {
  if (!supabaseConfigured()) {
    return NextResponse.json({ configured: false, recorded: false }, { status: 503 });
  }
  if (rateLimited(req, "scan-record", 30)) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }
  const ca = typeof body.contractAddress === "string" ? body.contractAddress.trim() : "";
  const score = Number(body.score);
  const verdict = typeof body.verdict === "string" ? body.verdict.trim() : "";
  if (
    !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(ca) ||
    !Number.isFinite(score) ||
    score < 0 ||
    score > 100 ||
    !verdict ||
    verdict.length > 80
  ) {
    return NextResponse.json({ error: "Invalid scan record." }, { status: 400 });
  }
  const recorded = await recordScan(ca, score, verdict);
  return NextResponse.json({ configured: true, recorded }, { status: recorded ? 201 : 502 });
}
