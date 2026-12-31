import { NextResponse } from "next/server";
import { sbCount, supabaseConfigured } from "@/lib/supabase";
import { rateLimited } from "@/lib/ratelimit";
import {
  CAMPAIGN_AMOUNT,
  CAMPAIGN_EXPIRY_ISO,
  CAMPAIGN_EXPIRY_LABEL,
  CAMPAIGN_MAX_SPOTS,
  CAMPAIGN_SENDER,
  campaignClosed,
} from "@/lib/campaign";

export const dynamic = "force-dynamic";

// Campaign state for the $10 test-balance campaign. Counts are real records
// only; when shared storage is not connected, taken is null and the UI
// labels spots from this device instead.
export async function GET(req: Request) {
  const base = {
    amount: CAMPAIGN_AMOUNT,
    maxSpots: CAMPAIGN_MAX_SPOTS,
    sender: CAMPAIGN_SENDER,
    expiresAt: CAMPAIGN_EXPIRY_ISO,
    expiresLabel: CAMPAIGN_EXPIRY_LABEL,
    closed: campaignClosed(),
    testMode: true,
  };
  if (!supabaseConfigured()) {
    return NextResponse.json({ configured: false, taken: null, ...base });
  }
  if (rateLimited(req, "campaign", 60)) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }
  try {
    const [taken, funded] = await Promise.all([
      sbCount("payouts?select=id&kind=eq.campaign"),
      sbCount("payouts?select=id&kind=eq.campaign&status=in.(funded,claimed)"),
    ]);
    return NextResponse.json({
      configured: true,
      taken,
      funded,
      spotsLeft: Math.max(0, CAMPAIGN_MAX_SPOTS - taken),
      ...base,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not load campaign spots. Try again in a moment." },
      { status: 502 },
    );
  }
}
