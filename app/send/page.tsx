"use client";

import { useEffect, useState } from "react";
import { useStore } from "@/components/useStore";
import { encodeClaim, loadStore, saveStore, type Payout } from "@/lib/store";
import type { PublicPayout } from "@/lib/records";

export default function SendPayout() {
  const store = useStore();
  const [amount, setAmount] = useState("");
  const [creator, setCreator] = useState("");
  const [sender, setSender] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [global, setGlobal] = useState<boolean | null>(null);
  const [lastLink, setLastLink] = useState("");
  const [copied, setCopied] = useState("");

  useEffect(() => {
    fetch("/api/payouts", { cache: "no-store" })
      .then((r) => r.json() as Promise<{ configured?: boolean }>)
      .then((d) => setGlobal(Boolean(d.configured)))
      .catch(() => setGlobal(false));
  }, []);

  // Refresh claimed status for payouts saved in global records, so the
  // sender sees the claim land without the creator's device.
  useEffect(() => {
    const globals = loadStore().payouts.filter((p) => p.global && p.status === "sent" && (!p.kind || p.kind === "payout"));
    if (!globals.length) return;
    let live = true;
    Promise.all(
      globals.slice(0, 20).map(async (p) => {
        try {
          const r = await fetch(`/api/payouts/${p.id}`, { cache: "no-store" });
          if (!r.ok) return null;
          const d = (await r.json()) as { payout?: PublicPayout };
          return d.payout ?? null;
        } catch {
          return null;
        }
      }),
    ).then((fresh) => {
      if (!live) return;
      const byId = new Map(fresh.filter(Boolean).map((p) => [p!.id, p!]));
      if (!byId.size) return;
      const s = loadStore();
      saveStore({
        ...s,
        payouts: s.payouts.map((p) => {
          const f = byId.get(p.id);
          return f
            ? { ...p, status: f.status, claimedAt: f.claimedAt ?? undefined }
            : p;
        }),
      });
    });
    return () => {
      live = false;
    };
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError("Enter a payout amount above 0 USDC.");
      return;
    }
    if (!creator.trim()) {
      setError("Enter the creator name or handle.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/payouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountUsdc: amt,
          creator: creator.trim(),
          senderName: sender.trim(),
          note: note.trim(),
        }),
      });
      const data = (await res.json()) as {
        configured?: boolean;
        payout?: PublicPayout;
        claimPath?: string;
        error?: string;
      };
      if (res.ok && data.payout && data.claimPath) {
        // Global record: the claim link carries the id only.
        setGlobal(true);
        const payout: Payout = {
          id: data.payout.id,
          amountUsdc: data.payout.amountUsdc,
          creator: data.payout.recipient,
          note: data.payout.note,
          status: data.payout.status,
          createdAt: data.payout.createdAt,
          global: true,
        };
        const s = loadStore();
        saveStore({ ...s, payouts: [payout, ...s.payouts] });
        setLastLink(`${window.location.origin}${data.claimPath}`);
      } else if (data.configured === false) {
        // Shared storage not connected: honest on-device fallback. The link
        // carries the payout details so it still opens on their device.
        setGlobal(false);
        const payout: Payout = {
          id: crypto.randomUUID().slice(0, 8),
          amountUsdc: amt,
          creator: creator.trim(),
          note: note.trim(),
          status: "sent",
          createdAt: new Date().toISOString(),
        };
        const s = loadStore();
        saveStore({ ...s, payouts: [payout, ...s.payouts] });
        setLastLink(
          `${window.location.origin}/claim/${payout.id}?d=${encodeClaim(payout)}`,
        );
      } else {
        setError(data.error || "Could not create the payout. Try again.");
        return;
      }
      setAmount("");
      setCreator("");
      setNote("");
    } catch {
      setError("Could not create the payout. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function copy(text: string, tag: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(tag);
    } catch {
      setCopied("");
      setError("Copy failed. Long-press the link to copy it.");
    }
  }

  function claimUrl(p: Payout) {
    if (typeof window === "undefined") return "";
    return p.global
      ? `${window.location.origin}/claim/${p.id}`
      : `${window.location.origin}/claim/${p.id}?d=${encodeClaim(p)}`;
  }

  return (
    <div>
      <p className="eyebrow">Send payout</p>
      <h1 className="page-title">Pay a creator in USDC</h1>
      <p className="page-sub">Create a claim link. They open it, claim, and join Solana.</p>

      <form className="card" onSubmit={create}>
        <h2>New payout</h2>
        <label className="field">
          <span>Amount (USDC)</span>
          <input type="number" min="0" step="0.01" inputMode="decimal" placeholder="25"
            value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label className="field">
          <span>Creator name or handle</span>
          <input type="text" placeholder="@creator" value={creator}
            onChange={(e) => setCreator(e.target.value)} />
        </label>
        <label className="field">
          <span>Your name (optional)</span>
          <input type="text" placeholder="Campaign or your name" value={sender}
            onChange={(e) => setSender(e.target.value)} />
        </label>
        <label className="field">
          <span>Note for the creator</span>
          <textarea placeholder="Thanks for the clips this week." value={note}
            onChange={(e) => setNote(e.target.value)} />
        </label>
        {error && <div className="notice notice-err">{error}</div>}
        <button type="submit" className="btn btn-primary btn-block mt" disabled={busy}>
          {busy ? <><span className="spinner" /> Creating link</> : "Create claim link"}
        </button>
        <p className="muted small mt">
          The link records the payout claim. USDC moves to the creator card after the
          Vibed key is connected on the server. LoopSpend never fakes a transfer.
          {global === true
            ? " Payouts are saved in global records, so claimed status syncs to you."
            : global === false
              ? " Shared storage is not connected yet, so records stay on this device."
              : ""}
        </p>
      </form>

      {lastLink && (
        <section className="card">
          <h3>Claim link ready</h3>
          <p className="mono">{lastLink}</p>
          <button type="button" className="btn btn-primary" onClick={() => copy(lastLink, "last")}>
            {copied === "last" ? "Copied" : "Copy link"}
          </button>
        </section>
      )}

      <section className="card">
        <h2>Your payouts</h2>
        {store.payouts.filter((p) => !p.kind || p.kind === "payout").length === 0 ? (
          <div className="empty"><div className="t">No payouts yet</div>Create the first claim link above.</div>
        ) : (
          store.payouts.filter((p) => !p.kind || p.kind === "payout").map((p) => (
            <div key={p.id} className="list-item">
              <div className="spread">
                <strong>{p.amountUsdc} USDC to {p.creator}</strong>
                <span className={`pill ${p.status === "claimed" ? "pill-claimed" : "pill-sent"}`}>
                  {p.status === "claimed" ? "Claimed" : "Sent"}
                </span>
              </div>
              {p.note && <p className="muted" style={{ margin: "6px 0" }}>{p.note}</p>}
              <p className="muted small" style={{ margin: "6px 0" }}>
                Created {new Date(p.createdAt).toLocaleString()}
                {p.claimedAt ? ` · Claimed ${new Date(p.claimedAt).toLocaleString()}` : ""}
              </p>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => copy(claimUrl(p), p.id)}>
                {copied === p.id ? "Copied" : "Copy claim link"}
              </button>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
