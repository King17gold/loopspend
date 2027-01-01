// Server-only campaign extension migration. The campaign was extended to
// 7 Jan 2027 after the first request was created, so existing requested
// campaign rows still carry the old 31 Dec 2026 expiry in Supabase.
// These helpers move those rows to the new expiry idempotently; rows
// already at (or past) the new expiry are untouched.
import { sb } from "@/lib/supabase";
import { CAMPAIGN_EXPIRY_ISO } from "@/lib/campaign";
import type { PayoutRow } from "@/lib/payout-row";

export async function extendRequestedCampaignRows(): Promise<void> {
  await sb(
    `payouts?kind=eq.campaign&status=eq.requested&expires_at=lt.${encodeURIComponent(CAMPAIGN_EXPIRY_ISO)}`,
    {
      method: "PATCH",
      prefer: "return=minimal",
      body: { expires_at: CAMPAIGN_EXPIRY_ISO },
    },
  );
}

export async function extendCampaignRow(row: PayoutRow): Promise<PayoutRow> {
  if (
    row.kind !== "campaign" ||
    !row.expires_at ||
    new Date(row.expires_at).getTime() >=
      new Date(CAMPAIGN_EXPIRY_ISO).getTime()
  ) {
    return row;
  }
  const updated = await sb<PayoutRow[]>(`payouts?id=eq.${row.id}`, {
    method: "PATCH",
    prefer: "return=representation",
    body: { expires_at: CAMPAIGN_EXPIRY_ISO },
  });
  return updated[0] ?? { ...row, expires_at: CAMPAIGN_EXPIRY_ISO };
}
