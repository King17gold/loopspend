import { NextResponse } from "next/server";
import { sb, supabaseConfigured } from "@/lib/supabase";
import { rateLimited } from "@/lib/ratelimit";
import {
  PAYOUT_PUBLIC_COLUMNS,
  isPayoutId,
  toPublicPayout,
  type PayoutRow,
} from "@/lib/payout-row";

export const dynamic = "force-dynamic";

// Claim a payout or a funded request. The update only matches rows in
// "sent" (payout) or "funded" (request) status, so a second claim changes
// nothing and returns the already-claimed state. A request that is still
// "requested" cannot be claimed until the sender funds it.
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
      { error: "This claim link is not complete. Ask the sender to send the full link again." },
      { status: 404 },
    );
  }
  if (rateLimited(req, "payout-claim", 10)) {
    return NextResponse.json(
      { error: "Too many claim attempts. Wait a minute and try again." },
      { status: 429 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const wallet = typeof body.wallet === "string" ? body.wallet.trim() : "";

  if (!name || name.length > 80) {
    return NextResponse.json({ error: "Enter your name." }, { status: 400 });
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid email." }, { status: 400 });
  }
  if (!/^\+[0-9 ()-]{7,20}$/.test(phone)) {
    return NextResponse.json(
      { error: "Enter your phone in international format, like +234..." },
      { status: 400 },
    );
  }
  if (wallet && !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(wallet)) {
    return NextResponse.json(
      { error: "That Solana wallet address does not look right. Fix it or leave it empty." },
      { status: 400 },
    );
  }

  try {
    // No select projection on the PATCH: return=representation gives the
    // updated row, and toPublicPayout strips claimer contact fields.
    const updated = await sb<PayoutRow[]>(
      `payouts?id=eq.${id}&status=in.(sent,funded)`,
      {
        method: "PATCH",
        prefer: "return=representation",
        body: {
          status: "claimed",
          claimed_at: new Date().toISOString(),
          claimer_name: name,
          claimer_email: email.toLowerCase(),
          claimer_phone: phone,
          claimer_wallet: wallet || null,
        },
      },
    );
    if (updated.length) {
      return NextResponse.json({
        configured: true,
        alreadyClaimed: false,
        payout: toPublicPayout(updated[0]),
      });
    }
    // Nothing updated: either the payout does not exist or it was claimed.
    // claimer_email is read server-side only to tell a retry by the same
    // person (success) from a claim by someone else (already claimed).
    const rows = await sb<PayoutRow[]>(
      `payouts?id=eq.${id}&select=${PAYOUT_PUBLIC_COLUMNS},claimer_email&limit=1`,
    );
    if (!rows.length) {
      return NextResponse.json(
        { error: "This payout was not found. Ask the sender to check the link." },
        { status: 404 },
      );
    }
    if (rows[0].status === "requested") {
      return NextResponse.json(
        {
          error:
            "This request is not funded yet. The sender funds it first, then you can claim.",
        },
        { status: 409 },
      );
    }
    const sameClaimer =
      (rows[0].claimer_email ?? "").toLowerCase() === email.toLowerCase();
    return NextResponse.json({
      configured: true,
      alreadyClaimed: !sameClaimer,
      payout: toPublicPayout(rows[0]),
    });
  } catch {
    return NextResponse.json(
      { error: "Could not save your claim. Try again in a moment." },
      { status: 502 },
    );
  }
}
