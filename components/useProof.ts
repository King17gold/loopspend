"use client";

import { useEffect, useState } from "react";
import { useStore } from "@/components/useStore";
import { proofFrom } from "@/lib/store";
import type { LedgerRow, ProofResponse, ProofStats } from "@/lib/records";

export type ProofState = {
  // null while checking, true when global records answered, false when the
  // numbers below are this device's records only.
  global: boolean | null;
  proof: ProofStats;
  ledger: LedgerRow[];
};

// Global proof when shared storage is connected, on-device proof otherwise.
// Numbers always come from real records; nothing is seeded.
export function useProof(): ProofState {
  const store = useStore();
  const [remote, setRemote] = useState<ProofResponse | null>(null);

  useEffect(() => {
    let live = true;
    fetch("/api/proof", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<ProofResponse>) : null))
      .then((data) => {
        if (live && data) setRemote(data);
        else if (live) setRemote({ configured: false });
      })
      .catch(() => {
        if (live) setRemote({ configured: false });
      });
    return () => {
      live = false;
    };
  }, []);

  if (remote?.configured && remote.proof) {
    return { global: true, proof: remote.proof, ledger: remote.ledger ?? [] };
  }
  return {
    global: remote === null ? null : false,
    proof: proofFrom(store),
    ledger: [],
  };
}
