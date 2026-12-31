import type { PublicPayout } from "@/lib/records";

// Database row shape for payouts. Server routes only: claimer contact
// fields must never be sent to the browser.
export type PayoutRow = {
  id: string;
  sender_name: string | null;
  recipient_name: string;
  amount_usdc: number | string;
  note: string | null;
  status: "sent" | "claimed";
  created_at: string;
  claimed_at: string | null;
  claimer_name?: string | null;
  claimer_email?: string | null;
  claimer_phone?: string | null;
  claimer_wallet?: string | null;
};

export const PAYOUT_PUBLIC_COLUMNS =
  "id,sender_name,recipient_name,amount_usdc,note,status,created_at,claimed_at";

export function toPublicPayout(row: PayoutRow): PublicPayout {
  return {
    id: row.id,
    amountUsdc: Number(row.amount_usdc),
    recipient: row.recipient_name,
    senderName: row.sender_name,
    note: row.note ?? "",
    status: row.status,
    createdAt: row.created_at,
    claimedAt: row.claimed_at,
  };
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isPayoutId(id: string): boolean {
  return UUID_RE.test(id);
}
