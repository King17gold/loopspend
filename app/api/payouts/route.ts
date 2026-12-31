import { NextResponse } from "next/server";
import { sb, supabaseConfigured } from "@/lib/supabase";
import { rateLimited } from "@/lib/ratelimit";
import { toPublicPayout, type PayoutRow } from "@/lib/payout-row";

export const dynamic = "force-dynamic";

// Lets the UI know whether global records are connected, without secrets.
export async function GET() {
  return NextResponse.json({ configured: supabaseConfigured() });
}

export async function POST(req: Request) {
  if (!supabaseConfigured()) {
    return NextResponse.json(
      { configured: false, error: "Shared storage is not connected yet." },
      { status: 503 },
    );
  }
  if (rateLimited(req, "payout-create", 10)) {
    return NextResponse.json(
      { error: "Too many payouts created. Wait a minute and try again." },
      { status: 429 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }

  const amount = Number(body.amountUsdc);
  const recipient =
    typeof body.creator === "string" ? body.creator.trim() : "";
  const senderName =
    typeof body.senderName === "string" ? body.senderName.trim() : "";
  const note = typeof body.note === "string" ? body.note.trim() : "";

  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) {
    return NextResponse.json(
      { error: "Enter a payout amount above 0 USDC." },
      { status: 400 },
    );
  }
  if (!recipient || recipient.length > 80) {
    return NextResponse.json(
      { error: "Enter the creator name or handle." },
      { status: 400 },
    );
  }
  if (senderName.length > 80 || note.length > 280) {
    return NextResponse.json(
      { error: "That text is too long. Shorten it and try again." },
      { status: 400 },
    );
  }

  try {
    const rows = await sb<PayoutRow[]>("payouts", {
      method: "POST",
      prefer: "return=representation",
      body: {
        sender_name: senderName || null,
        recipient_name: recipient,
        amount_usdc: Math.round(amount * 100) / 100,
        note: note || null,
        status: "sent",
      },
    });
    const payout = toPublicPayout(rows[0]);
    return NextResponse.json(
      { configured: true, payout, claimPath: `/claim/${payout.id}` },
      { status: 201 },
    );
  } catch {
    return NextResponse.json(
      { error: "Could not save the payout. Try again in a moment." },
      { status: 502 },
    );
  }
}
