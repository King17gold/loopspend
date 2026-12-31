// Shared shapes for global records. Safe for browser code: no secrets here.

export type RecordKind = "payout" | "request" | "campaign";
export type RecordStatus = "sent" | "requested" | "funded" | "claimed";

export type PublicPayout = {
  id: string;
  amountUsdc: number;
  recipient: string;
  senderName: string | null;
  note: string;
  kind: RecordKind;
  status: RecordStatus;
  createdAt: string;
  claimedAt: string | null;
  fundedAt: string | null;
  expiresAt: string | null;
};

export type ProofStats = {
  usersOnboarded: number;
  payoutsCreated: number;
  payoutsClaimed: number;
  scansDone: number;
  cardsIssued: number;
  requestsCreated: number;
  requestsFunded: number;
  campaignRequests: number;
  campaignFunded: number;
};

export type LedgerRow = {
  kind: "payout" | "request" | "campaign" | "scan" | "card";
  text: string;
  at: string;
};

export type ProofResponse = {
  configured: boolean;
  proof?: ProofStats;
  ledger?: LedgerRow[];
};
