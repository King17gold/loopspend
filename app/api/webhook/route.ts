import { NextResponse } from "next/server";
import crypto from "node:crypto";

// Vibed webhook receiver. Verifies X-Vibed-Signature as hex HMAC-SHA256 of
// the raw body with VIBED_WEBHOOK_SECRET before trusting any event.

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const secret = process.env.VIBED_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: "Webhook secret not connected yet." },
      { status: 503 },
    );
  }
  const raw = await req.text();
  const signature = req.headers.get("x-vibed-signature") ?? "";
  const expected = crypto.createHmac("sha256", secret).update(raw).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return NextResponse.json({ error: "Bad signature." }, { status: 401 });
  }
  let type = "unknown";
  try {
    const parsed = JSON.parse(raw) as { type?: unknown };
    if (typeof parsed.type === "string") type = parsed.type;
  } catch {
    return NextResponse.json({ error: "Bad JSON." }, { status: 400 });
  }
  // Event verified. Card state is read back through GET /cards/{id} in the UI,
  // so no unverified payload data is stored here.
  return NextResponse.json({ ok: true, type });
}
