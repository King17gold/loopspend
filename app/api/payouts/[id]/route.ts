import { NextResponse } from "next/server";
import { sb, supabaseConfigured } from "@/lib/supabase";
import {
  PAYOUT_PUBLIC_COLUMNS,
  isPayoutId,
  toPublicPayout,
  type PayoutRow,
} from "@/lib/payout-row";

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
    return NextResponse.json({ configured: true, payout: toPublicPayout(rows[0]) });
  } catch {
    return NextResponse.json(
      { error: "Could not load this payout. Try again in a moment." },
      { status: 502 },
    );
  }
}
