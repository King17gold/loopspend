// Shared shapes for global records. Safe for browser code: no secrets here.

export type PublicPayout = {
  id: string;
  amountUsdc: number;
  recipient: string;
  senderName: string | null;
  note: string;
  status: "sent" | "claimed";
  createdAt: string;
  claimedAt: string | null;
};

export type ProofStats = {
  usersOnboarded: number;
  payoutsCreated: number;
  payoutsClaimed: number;
  scansDone: number;
  cardsIssued: number;
};

export type LedgerRow = {
  kind: "payout" | "scan" | "card";
  text: string;
  at: string;
};

export type ProofResponse = {
  configured: boolean;
  proof?: ProofStats;
  ledger?: LedgerRow[];
};
