import { NextResponse } from "next/server";
import { sb, supabaseConfigured } from "@/lib/supabase";
import { rateLimited } from "@/lib/ratelimit";
import {
  PAYOUT_PUBLIC_COLUMNS,
  isPayoutId,
  toPublicPayout,
  type PayoutRow,
} from "@/lib/payout-row";
import { CAMPAIGN_EXPIRY_LABEL, handleKey } from "@/lib/campaign";
import { extendCampaignRow } from "@/lib/campaign-server";

export const dynamic = "force-dynamic";

// Sender funds a reverse request. This records test-balance funding intent
// only: no real USDC moves. Status requested -> funded, then the creator
// claims. Funding an already-funded request is a safe retry.
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!supabaseConfigured()) {
    return NextResponse.json({ configured: false }, { status: 503 });
  }
  if (!isPayoutId(id)) {
    return NextResponse.json(
      { error: "This request link is not complete. Ask the creator to send the full link again." },
      { status: 404 },
    );
  }
  if (rateLimited(req, "request-fund", 10)) {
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

  try {
    const rows = await sb<PayoutRow[]>(
      `payouts?id=eq.${id}&select=${PAYOUT_PUBLIC_COLUMNS}&limit=1`,
    );
    if (!rows.length) {
      return NextResponse.json(
        { error: "This request was not found. Ask the creator to check the link." },
        { status: 404 },
      );
    }
    const row = await extendCampaignRow(rows[0]);
    if (row.kind === "payout" || !row.kind) {
      return NextResponse.json(
        { error: "This is a payout claim link, not a payment request." },
        { status: 400 },
      );
    }
    if (row.status === "funded" || row.status === "claimed") {
      return NextResponse.json({
        configured: true,
        alreadyFunded: true,
        payout: toPublicPayout(row),
      });
    }
    if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
      return NextResponse.json(
        { error: `This campaign request expired on ${CAMPAIGN_EXPIRY_LABEL}.` },
        { status: 410 },
      );
    }
    if (
      row.sender_name &&
      senderHandle &&
      handleKey(row.sender_name) !== handleKey(senderHandle)
    ) {
      return NextResponse.json(
        { error: `This request is addressed to ${row.sender_name}.` },
        { status: 403 },
      );
    }
    const updated = await sb<PayoutRow[]>(
      `payouts?id=eq.${id}&status=eq.requested`,
      {
        method: "PATCH",
        prefer: "return=representation",
        body: {
          status: "funded",
          funded_at: new Date().toISOString(),
          ...(senderHandle && !row.sender_name
            ? { sender_name: senderHandle }
            : {}),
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
    });
  } catch {
    return NextResponse.json(
      { error: "Could not record funding. Try again in a moment." },
      { status: 502 },
    );
  }
}
