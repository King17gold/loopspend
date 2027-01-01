import { NextResponse } from "next/server";
import { sb, sbCount, supabaseConfigured } from "@/lib/supabase";
import { extendRequestedCampaignRows } from "@/lib/campaign-server";
import { handleKey, normalizeHandle } from "@/lib/campaign";
import {
  PAYOUT_PUBLIC_COLUMNS,
  toPublicPayout,
  type PayoutRow,
} from "@/lib/payout-row";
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
    // Campaign was extended to 7 Jan 2027: move any pre-extension
    // requested rows to the new expiry so they stay fundable.
    await extendRequestedCampaignRows();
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

// Sender funds one campaign request by handle, for when the request link
// from the comments is not at hand. Same trust model as funding by link:
// test-balance intent only, no real USDC moves, sender must be the
// campaign sender. Returns the claim path to send to the requester.
export async function POST(req: Request) {
  if (!supabaseConfigured()) {
    return NextResponse.json({ configured: false }, { status: 503 });
  }
  if (rateLimited(req, "campaign-fund", 10)) {
    return NextResponse.json(
      { error: "Too many attempts. Wait a minute and try again." },
      { status: 429 },
    );
  }
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }
  const senderHandle =
    typeof body.senderHandle === "string" ? body.senderHandle.trim() : "";
  const recipientHandle =
    typeof body.recipientHandle === "string"
      ? normalizeHandle(body.recipientHandle)
      : "";
  if (handleKey(senderHandle) !== handleKey(CAMPAIGN_SENDER)) {
    return NextResponse.json(
      { error: `This campaign is sent by ${CAMPAIGN_SENDER}.` },
      { status: 403 },
    );
  }
  if (!recipientHandle) {
    return NextResponse.json(
      { error: "Enter the requester handle, like @creator." },
      { status: 400 },
    );
  }
  if (campaignClosed()) {
    return NextResponse.json(
      { error: `This campaign ended on ${CAMPAIGN_EXPIRY_LABEL}.` },
      { status: 410 },
    );
  }
  try {
    await extendRequestedCampaignRows();
    const rows = await sb<PayoutRow[]>(
      `payouts?kind=eq.campaign&select=${PAYOUT_PUBLIC_COLUMNS}&limit=100`,
    );
    const row = rows.find(
      (r) => handleKey(r.recipient_name) === handleKey(recipientHandle),
    );
    if (!row) {
      return NextResponse.json(
        { error: "No campaign request found for that handle." },
        { status: 404 },
      );
    }
    if (row.status === "funded" || row.status === "claimed") {
      return NextResponse.json({
        configured: true,
        alreadyFunded: true,
        payout: toPublicPayout(row),
        claimPath: `/claim/${row.id}`,
      });
    }
    const updated = await sb<PayoutRow[]>(
      `payouts?id=eq.${row.id}&status=eq.requested`,
      {
        method: "PATCH",
        prefer: "return=representation",
        body: {
          status: "funded",
          funded_at: new Date().toISOString(),
          expires_at: CAMPAIGN_EXPIRY_ISO,
        },
      },
    );
    if (!updated.length) {
      return NextResponse.json(
        { error: "This request changed just now. Refresh and try again." },
        { status: 409 },
      );
    }
    return NextResponse.json({
      configured: true,
      alreadyFunded: false,
      payout: toPublicPayout(updated[0]),
      claimPath: `/claim/${updated[0].id}`,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not record funding. Try again in a moment." },
      { status: 502 },
    );
  }
}
