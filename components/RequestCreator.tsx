"use client";

import { useEffect, useState } from "react";
import { encodeClaim, loadStore, saveStore, type Payout } from "@/lib/store";
import type { PublicPayout } from "@/lib/records";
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

// Reverse request creator. General mode: creator sets amount + sender.
// Campaign mode: fixed $10 test balance, sender prefilled, one per handle,
// 20 spots, ends 31 Dec 2026 Lagos time. Sandbox test balance only.
export default function RequestCreator({
  mode,
}: {
  mode: "request" | "campaign";
}) {
  const campaign = mode === "campaign";
  const [amount, setAmount] = useState(campaign ? String(CAMPAIGN_AMOUNT) : "");
  const [creator, setCreator] = useState("");
  const [sender, setSender] = useState(campaign ? CAMPAIGN_SENDER : "");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [global, setGlobal] = useState<boolean | null>(null);
  const [lastLink, setLastLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [spots, setSpots] = useState<{
    taken: number;
    spotsLeft: number;
    global: boolean;
  } | null>(null);
  const closed = campaign && campaignClosed();

  useEffect(() => {
    fetch("/api/payouts", { cache: "no-store" })
      .then((r) => r.json() as Promise<{ configured?: boolean }>)
      .then((d) => setGlobal(Boolean(d.configured)))
      .catch(() => setGlobal(false));
    if (campaign) {
      fetch("/api/campaign", { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => {
          if (d?.configured && typeof d.taken === "number") {
            setSpots({ taken: d.taken, spotsLeft: d.spotsLeft, global: true });
          } else {
            const taken = loadStore().payouts.filter(
              (p) => p.kind === "campaign",
            ).length;
            setSpots({
              taken,
              spotsLeft: Math.max(0, CAMPAIGN_MAX_SPOTS - taken),
              global: false,
            });
          }
        })
        .catch(() => setSpots(null));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function localCampaignBlock(handle: string): string {
    const mine = loadStore().payouts.filter((p) => p.kind === "campaign");
    if (mine.some((p) => handleKey(p.creator) === handleKey(handle))) {
      return "That handle already has a campaign request on this device. One spot per handle.";
    }
    if (mine.length >= CAMPAIGN_MAX_SPOTS) {
      return "All 20 test spots are taken on this device.";
    }
    return "";
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const amt = campaign ? CAMPAIGN_AMOUNT : Number(amount);
    const handle = normalizeHandle(creator);
    if (closed) {
      setError(`This campaign ended on ${CAMPAIGN_EXPIRY_LABEL}.`);
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      setError("Enter an amount above 0.");
      return;
    }
    if (!handle || handle.length < 2) {
      setError("Enter your handle, like @creator.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/payouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: mode,
          amountUsdc: amt,
          creator: handle,
          senderName: campaign ? CAMPAIGN_SENDER : sender.trim(),
          note: note.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        configured?: boolean;
        payout?: PublicPayout;
        requestPath?: string;
        error?: string;
      };
      if (res.ok && data.payout && data.requestPath) {
        setGlobal(true);
        const record: Payout = {
          id: data.payout.id,
          amountUsdc: data.payout.amountUsdc,
          creator: data.payout.recipient,
          sender: data.payout.senderName ?? undefined,
          note: data.payout.note,
          kind: mode,
          status: data.payout.status,
          createdAt: data.payout.createdAt,
          expiresAt: data.payout.expiresAt ?? undefined,
          global: true,
        };
        const s = loadStore();
        saveStore({ ...s, payouts: [record, ...s.payouts] });
        setLastLink(`${window.location.origin}${data.requestPath}`);
        if (campaign) {
          setSpots((prev) =>
            prev
              ? {
                  taken: prev.taken + 1,
                  spotsLeft: Math.max(0, prev.spotsLeft - 1),
                  global: true,
                }
              : prev,
          );
        }
      } else if (data.configured === false) {
        // Shared storage not connected: honest on-device fallback.
        if (campaign) {
          const block = localCampaignBlock(handle);
          if (block) {
            setError(block);
            return;
          }
        }
        setGlobal(false);
        const record: Payout = {
          id: crypto.randomUUID().slice(0, 8),
          amountUsdc: amt,
          creator: handle,
          sender: campaign ? CAMPAIGN_SENDER : sender.trim() || undefined,
          note: note.trim(),
          kind: mode,
          status: "requested",
          createdAt: new Date().toISOString(),
          expiresAt: campaign ? CAMPAIGN_EXPIRY_ISO : undefined,
        };
        const s = loadStore();
        saveStore({ ...s, payouts: [record, ...s.payouts] });
        setLastLink(
          `${window.location.origin}/request/${record.id}?d=${encodeClaim(record)}`,
        );
        if (campaign) {
          const taken = loadStore().payouts.filter(
            (p) => p.kind === "campaign",
          ).length;
          setSpots({
            taken,
            spotsLeft: Math.max(0, CAMPAIGN_MAX_SPOTS - taken),
            global: false,
          });
        }
      } else {
        setError(data.error || "Could not create the request. Try again.");
        return;
      }
      setCreator("");
      setNote("");
      if (!campaign) setAmount("");
    } catch {
      setError("Could not create the request. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(lastLink);
      setCopied(true);
    } catch {
      setError("Copy failed. Long-press the link to copy it.");
    }
  }

  return (
    <>
      {campaign && (
        <div className="notice notice-info" style={{ marginTop: 0 }}>
          Test mode: $10 sandbox test balance, not real money. Selected
          mutuals get funded in test mode and can try the virtual card flow.
          {spots
            ? ` ${spots.taken}/${CAMPAIGN_MAX_SPOTS} spots taken, ${spots.spotsLeft} left${spots.global ? "" : " on this device"}.`
            : ""}
        </div>
      )}
      {closed && (
        <div className="notice notice-err">
          This campaign ended on {CAMPAIGN_EXPIRY_LABEL}. New requests are
          closed.
        </div>
      )}
      <form className="card" onSubmit={create}>
        <h2>{campaign ? "Request your $10 test spot" : "New payment request"}</h2>
        <label className="field">
          <span>Amount (test USDC)</span>
          <input
            type="number"
            min="0"
            step="0.01"
            inputMode="decimal"
            placeholder="10"
            value={amount}
            disabled={campaign}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Your handle</span>
          <input
            type="text"
            placeholder="@creator"
            value={creator}
            onChange={(e) => setCreator(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Sender username{campaign ? "" : " (optional)"}</span>
          <input
            type="text"
            placeholder="@sender"
            value={sender}
            disabled={campaign}
            onChange={(e) => setSender(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Note</span>
          <textarea
            placeholder={
              campaign
                ? "Last day of 2026, testing LoopSpend with my mutuals."
                : "For the clips this week, thanks."
            }
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        {error && <div className="notice notice-err">{error}</div>}
        <button
          type="submit"
          className="btn btn-primary btn-block mt"
          disabled={busy || closed}
        >
          {busy ? (
            <>
              <span className="spinner" /> Creating link
            </>
          ) : closed ? (
            "Campaign closed"
          ) : campaign ? (
            "Create my request link"
          ) : (
            "Create request link"
          )}
        </button>
        <p className="muted small mt">
          Sandbox test balance only, no real USDC moves. The sender opens
          your link and funds the request in test mode, then you claim and
          try the virtual card.
          {global === true
            ? " Requests are saved in global records, so status syncs across devices."
            : global === false
              ? " Shared storage is not connected yet, so records stay on this device and cross-device status is not proven yet."
              : ""}
        </p>
      </form>

      {lastLink && (
        <section className="card">
          <h3>Request link ready</h3>
          <p className="mono">{lastLink}</p>
          <p className="muted small">
            {campaign
              ? "Comment this link below the campaign post so the sender can fund your spot in test mode."
              : "Send this link to the sender. They fund it in test mode, then you claim."}
          </p>
          <button type="button" className="btn btn-primary" onClick={copy}>
            {copied ? "Copied" : "Copy request link"}
          </button>
        </section>
      )}
    </>
  );
}
