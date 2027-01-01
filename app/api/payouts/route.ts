import { NextResponse } from "next/server";
import { sb, sbCount, supabaseConfigured } from "@/lib/supabase";
import { rateLimited } from "@/lib/ratelimit";
import { toPublicPayout, type PayoutRow } from "@/lib/payout-row";
import {
  CAMPAIGN_AMOUNT,
  CAMPAIGN_EXPIRY_ISO,
  CAMPAIGN_EXPIRY_LABEL,
  CAMPAIGN_MAX_SPOTS,
  CAMPAIGN_SENDER,
  campaignClosed,
  handleKey,
  normalizeHandle,
} from "@/lib/campaign";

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

  const kind =
    body.kind === "request" || body.kind === "campaign" ? body.kind : "payout";
  const isCampaign = kind === "campaign";
  const amount = isCampaign ? CAMPAIGN_AMOUNT : Number(body.amountUsdc);
  const recipientRaw =
    typeof body.creator === "string" ? body.creator.trim() : "";
  const recipient = kind === "payout" ? recipientRaw : normalizeHandle(recipientRaw);
  const senderName = isCampaign
    ? CAMPAIGN_SENDER
    : typeof body.senderName === "string"
      ? body.senderName.trim()
      : "";
  const note = typeof body.note === "string" ? body.note.trim() : "";

  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) {
    return NextResponse.json(
      { error: "Enter a payout amount above 0 USDC." },
      { status: 400 },
    );
  }
  if (!recipient || recipient.length > 80) {
    return NextResponse.json(
      { error: "Enter the creator handle, like @creator." },
      { status: 400 },
    );
  }
  if (senderName.length > 80 || note.length > 280) {
    return NextResponse.json(
      { error: "That text is too long. Shorten it and try again." },
      { status: 400 },
    );
  }

  if (isCampaign && campaignClosed()) {
    return NextResponse.json(
      { error: `This campaign ended on ${CAMPAIGN_EXPIRY_LABEL}.` },
      { status: 410 },
    );
  }

  try {
    if (isCampaign) {
      const [existing, taken] = await Promise.all([
        sb<PayoutRow[]>(
          "payouts?select=id,recipient_name&kind=eq.campaign&limit=100",
        ),
        sbCount("payouts?select=id&kind=eq.campaign"),
      ]);
      if (existing.some((r) => handleKey(r.recipient_name) === handleKey(recipient))) {
        return NextResponse.json(
          { error: "That handle already has a campaign request. One spot per handle." },
          { status: 409 },
        );
      }
      if (taken >= CAMPAIGN_MAX_SPOTS) {
        return NextResponse.json(
          { error: "All 20 test spots are taken." },
          { status: 409 },
        );
      }
    }
    const rows = await sb<PayoutRow[]>("payouts", {
      method: "POST",
      prefer: "return=representation",
      body: {
        sender_name: senderName || null,
        recipient_name: recipient,
        amount_usdc: Math.round(amount * 100) / 100,
        note: note || null,
        kind,
        status: kind === "payout" ? "sent" : "requested",
        expires_at: isCampaign ? CAMPAIGN_EXPIRY_ISO : null,
      },
    });
    const payout = toPublicPayout(rows[0]);
    return NextResponse.json(
      {
        configured: true,
        payout,
        claimPath: `/claim/${payout.id}`,
        requestPath: `/request/${payout.id}`,
      },
      { status: 201 },
    );
  } catch (err) {
    // Unique index on campaign handle is the hard duplicate guard.
    if (isCampaign && err instanceof Error && err.message.includes("(409)")) {
      return NextResponse.json(
        { error: "That handle already has a campaign request. One spot per handle." },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: "Could not save the payout. Try again in a moment." },
      { status: 502 },
    );
  }
}
