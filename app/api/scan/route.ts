import { NextResponse } from "next/server";
import { scanToken } from "@/lib/scan";
import { recordScan } from "@/lib/record-scan";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let ca = "";
  try {
    const body = (await req.json()) as { ca?: unknown };
    ca = typeof body.ca === "string" ? body.ca.trim() : "";
  } catch {
    return NextResponse.json({ error: "Send a contract address." }, { status: 400 });
  }
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(ca)) {
    return NextResponse.json(
      { error: "That does not look like a Solana contract address. Paste the full address." },
      { status: 400 },
    );
  }
  try {
    const result = await scanToken(ca);
    const recorded = await recordScan(result.ca, result.score, result.verdict);
    return NextResponse.json({ ...result, recorded });
  } catch (e) {
    const code = e instanceof Error ? e.message : "";
    if (code === "NOT_FOUND") {
      return NextResponse.json(
        { error: "Token not found. Check the address and try again." },
        { status: 404 },
      );
    }
    if (code === "NO_HOLDER_DATA") {
      return NextResponse.json(
        { error: "No holder data for this token yet. Try again in a few minutes." },
        { status: 502 },
      );
    }
    return NextResponse.json(
      { error: "Scan failed. The data source did not answer. Try again." },
      { status: 502 },
    );
  }
}
