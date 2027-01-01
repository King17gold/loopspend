import { NextResponse } from "next/server";
import { sb, supabaseConfigured } from "@/lib/supabase";
import {
  PAYOUT_PUBLIC_COLUMNS,
  isPayoutId,
  toPublicPayout,
  type PayoutRow,
} from "@/lib/payout-row";
import { extendCampaignRow } from "@/lib/campaign-server";

export const dynamic = "force-dynamic";

// Public view of one payout for the claim page. Claimer contact details are
// never selected, so they can never leak here.
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!supabaseConfigured()) {
    return NextResponse.json({ configured: false }, { status: 503 });
  }
  if (!isPayoutId(id)) {
    return NextResponse.json(
      { error: "This claim link is not complete. Ask the sender to send the full link again." },
      { status: 404 },
    );
  }
  try {
    const rows = await sb<PayoutRow[]>(
      `payouts?id=eq.${id}&select=${PAYOUT_PUBLIC_COLUMNS}&limit=1`,
    );
    if (!rows.length) {
      return NextResponse.json(
        { error: "This payout was not found. Ask the sender to check the link." },
        { status: 404 },
      );
    }
    const row = await extendCampaignRow(rows[0]);
    return NextResponse.json({ configured: true, payout: toPublicPayout(row) });
  } catch {
    return NextResponse.json(
      { error: "Could not load this payout. Try again in a moment." },
      { status: 502 },
    );
  }
}
