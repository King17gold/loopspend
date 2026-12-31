"use client";

// On-device records. When shared storage (Supabase) is connected on the
// server, pages use the global API instead and this store only keeps the
// sender's own payout list. When it is not connected, this store is the
// honest fallback and the UI labels records as on this device.

export type Payout = {
  id: string;
  amountUsdc: number;
  creator: string;
  sender?: string;
  note: string;
  // payout = sender creates claim link. request/campaign = creator asks
  // first, sender funds (records test-balance intent), creator claims.
  kind?: "payout" | "request" | "campaign";
  status: "sent" | "requested" | "funded" | "claimed";
  createdAt: string;
  fundedAt?: string;
  expiresAt?: string;
  claimedAt?: string;
  claimName?: string;
  claimEmail?: string;
  claimPhone?: string;
  claimWallet?: string;
  // True when this payout lives in global records; its claim link is the
  // id only, with no payout data encoded in the URL.
  global?: boolean;
};

export type Store = {
  payouts: Payout[];
  scansDone: number;
  cardsIssued: number;
  cardId: string | null;
};

const KEY = "loopspend.v1";
const empty: Store = { payouts: [], scansDone: 0, cardsIssued: 0, cardId: null };

export function loadStore(): Store {
  if (typeof window === "undefined") return empty;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<Store>;
    return {
      payouts: Array.isArray(parsed.payouts) ? parsed.payouts : [],
      scansDone: typeof parsed.scansDone === "number" ? parsed.scansDone : 0,
      cardsIssued: typeof parsed.cardsIssued === "number" ? parsed.cardsIssued : 0,
      cardId: typeof parsed.cardId === "string" ? parsed.cardId : null,
    };
  } catch {
    return empty;
  }
}

export function saveStore(store: Store) {
  window.localStorage.setItem(KEY, JSON.stringify(store));
  window.dispatchEvent(new Event("loopspend-store"));
}

export function proofFrom(store: Store) {
  const claimed = store.payouts.filter((p) => p.status === "claimed");
  const users = new Set(
    claimed.map((p) => (p.claimEmail || p.claimName || p.id).toLowerCase()),
  );
  const requests = store.payouts.filter(
    (p) => p.kind === "request" || p.kind === "campaign",
  );
  const campaign = store.payouts.filter((p) => p.kind === "campaign");
  const funded = (list: Payout[]) =>
    list.filter((p) => p.status === "funded" || p.status === "claimed").length;
  return {
    usersOnboarded: users.size,
    payoutsCreated: store.payouts.filter((p) => !p.kind || p.kind === "payout").length,
    payoutsClaimed: claimed.length,
    scansDone: store.scansDone,
    cardsIssued: store.cardsIssued,
    requestsCreated: requests.length,
    requestsFunded: funded(requests),
    campaignRequests: campaign.length,
    campaignFunded: funded(campaign),
  };
}

export function encodeClaim(p: Payout): string {
  const data = {
    a: p.amountUsdc,
    c: p.creator,
    n: p.note,
    s: p.sender ?? "",
    k: p.kind ?? "payout",
    st: p.status,
    x: p.expiresAt ?? "",
  };
  const json = JSON.stringify(data);
  const b64 = btoa(unescape(encodeURIComponent(json)));
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export type DecodedClaim = {
  amountUsdc: number;
  creator: string;
  note: string;
  sender: string;
  kind: "payout" | "request" | "campaign";
  status: "sent" | "requested" | "funded" | "claimed";
  expiresAt: string;
};

export function decodeClaim(d: string): DecodedClaim | null {
  try {
    const b64 = d.replace(/-/g, "+").replace(/_/g, "/");
    const json = decodeURIComponent(escape(atob(b64)));
    const data = JSON.parse(json) as { a?: unknown; c?: unknown; n?: unknown; s?: unknown; k?: unknown; st?: unknown; x?: unknown };
    if (typeof data.a !== "number" || !(data.a > 0)) return null;
    return {
      amountUsdc: data.a,
      creator: typeof data.c === "string" ? data.c : "",
      note: typeof data.n === "string" ? data.n : "",
      sender: typeof data.s === "string" ? data.s : "",
      kind: data.k === "request" || data.k === "campaign" ? data.k : "payout",
      status:
        data.st === "requested" || data.st === "funded" || data.st === "claimed"
          ? data.st
          : "sent",
      expiresAt: typeof data.x === "string" ? data.x : "",
    };
  } catch {
    return null;
  }
}
