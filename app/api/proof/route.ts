import { NextResponse } from "next/server";
import { sb, sbCount, supabaseConfigured } from "@/lib/supabase";
import { rateLimited } from "@/lib/ratelimit";
import { maskEmail, maskName, shortAddress } from "@/lib/mask";
import type { LedgerRow, ProofResponse } from "@/lib/records";

export const dynamic = "force-dynamic";

type ClaimedRow = { claimer_email: string | null; claimer_name: string | null };
type RecentPayout = {
  recipient_name: string;
  amount_usdc: number | string;
  status: "sent" | "claimed";
  created_at: string;
  claimed_at: string | null;
  claimer_name: string | null;
  claimer_email: string | null;
};
type RecentScan = {
  contract_address: string;
  score: number;
  verdict: string;
  created_at: string;
};
type RecentCard = { last4: string | null; status: string; created_at: string };

// Global proof numbers and a masked recent-records ledger. Contact details
// are read only to count distinct claimers and to build masked labels; full
// values never leave this route.
export async function GET(req: Request) {
  if (!supabaseConfigured()) {
    const body: ProofResponse = { configured: false };
    return NextResponse.json(body);
  }
  if (rateLimited(req, "proof", 60)) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }
  try {
    const [
      payoutsCreated,
      payoutsClaimed,
      scansDone,
      cardsIssued,
      claimed,
      recentPayouts,
      recentScans,
      recentCards,
    ] = await Promise.all([
      sbCount("payouts?select=id"),
      sbCount("payouts?select=id&status=eq.claimed"),
      sbCount("scans?select=id"),
      sbCount("cards_issued?select=id"),
      sb<ClaimedRow[]>(
        "payouts?select=claimer_email,claimer_name&status=eq.claimed&limit=5000",
      ),
      sb<RecentPayout[]>(
        "payouts?select=recipient_name,amount_usdc,status,created_at,claimed_at,claimer_name,claimer_email&order=created_at.desc&limit=10",
      ),
      sb<RecentScan[]>(
        "scans?select=contract_address,score,verdict,created_at&order=created_at.desc&limit=5",
      ),
      sb<RecentCard[]>(
        "cards_issued?select=last4,status,created_at&order=created_at.desc&limit=5",
      ),
    ]);

    const users = new Set(
      claimed.map((r) =>
        (r.claimer_email || r.claimer_name || "").trim().toLowerCase(),
      ).filter(Boolean),
    );

    const ledger: LedgerRow[] = [
      ...recentPayouts.map((p): LedgerRow => ({
        kind: "payout",
        at: p.claimed_at ?? p.created_at,
        text:
          p.status === "claimed"
            ? `${Number(p.amount_usdc)} USDC payout claimed by ${maskName(p.claimer_name) || "a creator"}${p.claimer_email ? ` · ${maskEmail(p.claimer_email)}` : ""}`
            : `${Number(p.amount_usdc)} USDC payout sent to ${p.recipient_name}`,
      })),
      ...recentScans.map((s): LedgerRow => ({
        kind: "scan",
        at: s.created_at,
        text: `Token checked ${shortAddress(s.contract_address)} · score ${s.score} · ${s.verdict}`,
      })),
      ...recentCards.map((c): LedgerRow => ({
        kind: "card",
        at: c.created_at,
        text: `Virtual card issued${c.last4 ? ` ···· ${c.last4}` : ""}`,
      })),
    ]
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 12);

    const body: ProofResponse = {
      configured: true,
      proof: {
        usersOnboarded: users.size,
        payoutsCreated,
        payoutsClaimed,
        scansDone,
        cardsIssued,
      },
      ledger,
    };
    return NextResponse.json(body);
  } catch {
    return NextResponse.json(
      { error: "Could not load global records. Try again in a moment." },
      { status: 502 },
    );
  }
}
