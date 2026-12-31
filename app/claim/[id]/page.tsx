"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { decodeClaim, loadStore, saveStore } from "@/lib/store";
import type { PublicPayout } from "@/lib/records";

type LoadState =
  | { kind: "loading" }
  | { kind: "global"; payout: PublicPayout }
  | { kind: "local" }
  | { kind: "invalid"; message: string };

function ClaimInner() {
  const params = useParams();
  const search = useSearchParams();
  const id = String(params.id ?? "");
  const legacy = useMemo(() => decodeClaim(search.get("d") ?? ""), [search]);
  const existing = useMemo(
    () => loadStore().payouts.find((p) => p.id === id) ?? null,
    [id],
  );
  const [load, setLoad] = useState<LoadState>({ kind: "loading" });
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [wallet, setWallet] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [alreadyClaimed, setAlreadyClaimed] = useState(false);

  useEffect(() => {
    let live = true;
    fetch(`/api/payouts/${encodeURIComponent(id)}`, { cache: "no-store" })
      .then(async (r) => {
        const data = (await r.json().catch(() => ({}))) as {
          configured?: boolean;
          payout?: PublicPayout;
          error?: string;
        };
        if (!live) return;
        if (r.ok && data.payout) {
          setLoad({ kind: "global", payout: data.payout });
          if (data.payout.status === "claimed") {
            setDone(true);
            setAlreadyClaimed(true);
          }
        } else if (data.configured === false || legacy || existing) {
          // Shared storage not connected, or an older link that carries its
          // payout details: use the on-device flow.
          setLoad({ kind: "local" });
          if (existing?.status === "claimed") setDone(true);
        } else {
          setLoad({
            kind: "invalid",
            message:
              data.error ||
              "This claim link is not complete. Ask the sender to send the full link again.",
          });
        }
      })
      .catch(() => {
        if (!live) return;
        if (legacy || existing) {
          setLoad({ kind: "local" });
          if (existing?.status === "claimed") setDone(true);
        } else {
          setLoad({
            kind: "invalid",
            message: "Could not load this payout. Check your connection and try again.",
          });
        }
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const payout = load.kind === "global" ? load.payout : null;
  const amount = payout?.amountUsdc ?? legacy?.amountUsdc ?? existing?.amountUsdc;
  const creator = payout?.recipient || legacy?.creator || existing?.creator || "";
  const note = payout?.note || legacy?.note || existing?.note || "";
  const senderName = payout?.senderName || legacy?.sender || existing?.sender || "";
  const recordKind = payout?.kind || legacy?.kind || existing?.kind || "payout";
  const recordStatus = payout?.status || existing?.status || legacy?.status || "sent";
  const waitingFunding =
    recordKind !== "payout" && recordStatus === "requested" && !done;

  async function claim(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError("Enter your name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      return setError("Enter a valid email.");
    if (!phone.trim().startsWith("+"))
      return setError("Enter your phone in international format, like +234...");
    if (wallet.trim() && !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(wallet.trim()))
      return setError("That Solana wallet address does not look right. Fix it or leave it empty.");
    setError("");

    if (load.kind === "global") {
      setBusy(true);
      try {
        const res = await fetch(`/api/payouts/${encodeURIComponent(id)}/claim`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim(),
            phone: phone.trim(),
            wallet: wallet.trim(),
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          alreadyClaimed?: boolean;
          payout?: PublicPayout;
          error?: string;
        };
        if (!res.ok) {
          setError(data.error || "Could not save your claim. Try again.");
          return;
        }
        if (data.payout) setLoad({ kind: "global", payout: data.payout });
        setAlreadyClaimed(Boolean(data.alreadyClaimed));
        setDone(true);
      } catch {
        setError("Could not save your claim. Check your connection and try again.");
      } finally {
        setBusy(false);
      }
      return;
    }

    // On-device fallback claim.
    const s = loadStore();
    const found = s.payouts.find((p) => p.id === id);
    const record = {
      id,
      amountUsdc: amount ?? 0,
      creator,
      sender: senderName || undefined,
      note,
      kind: recordKind,
      status: "claimed" as const,
      fundedAt: found?.fundedAt,
      expiresAt: found?.expiresAt || legacy?.expiresAt || undefined,
      createdAt: found?.createdAt ?? new Date().toISOString(),
      claimedAt: new Date().toISOString(),
      claimName: name.trim(),
      claimEmail: email.trim(),
      claimPhone: phone.trim(),
      claimWallet: wallet.trim() || undefined,
    };
    saveStore({
      ...s,
      payouts: found
        ? s.payouts.map((p) => (p.id === id ? record : p))
        : [record, ...s.payouts],
    });
    setDone(true);
  }

  if (load.kind === "loading") {
    return (
      <div>
        <p className="eyebrow">Claim payout</p>
        <h1 className="page-title">Claim payout</h1>
        <p className="page-sub">Loading your payout…</p>
      </div>
    );
  }

  if (load.kind === "invalid" || amount === undefined) {
    return (
      <div>
        <p className="eyebrow">Claim payout</p>
        <h1 className="page-title">Claim payout</h1>
        <div className="notice notice-err">
          {load.kind === "invalid"
            ? load.message
            : "This claim link is not complete. Ask the sender to send the full link again."}
        </div>
        <p className="mt"><Link href="/" className="btn btn-primary">Go to LoopSpend home</Link></p>
      </div>
    );
  }

  return (
    <div>
      <p className="eyebrow">{recordKind === "payout" ? "You got paid" : "Test balance request"}</p>
      <h1 className="page-title">{creator ? `${creator}, this is yours` : "This payout is yours"}</h1>
      <section className="card" style={{ marginTop: 4 }}>
        <p className="eyebrow" style={{ marginBottom: 4 }}>Payout amount</p>
        <div className="amount-hero">{recordKind === "payout" ? `${amount} USDC` : `$${amount} test USDC`}</div>
        {note && <p className="muted" style={{ margin: "8px 0 0" }}>“{note}”</p>}
        {senderName && (
          <div className="ledger" style={{ marginTop: 10 }}><span className="k">From</span><span className="v">{senderName}</span></div>
        )}
        <div className="ledger" style={senderName ? undefined : { marginTop: 10 }}><span className="k">Network</span><span className="v">Solana</span></div>
        <div className="ledger"><span className="k">Status</span><span className="v">{done ? "Claimed" : waitingFunding ? "Waiting for sender to fund" : recordStatus === "funded" ? "Funded in test mode" : "Ready to claim"}</span></div>
      </section>

      {waitingFunding ? (
        <section className="card">
          <h2>Not funded yet</h2>
          <p>
            The sender funds this request in sandbox test mode first, then
            this page opens for claiming. No real USDC moves in this flow.
          </p>
          <div className="row">
            <Link href={`/request/${id}`} className="btn btn-primary">
              Open request page
            </Link>
            <Link href="/check" className="btn btn-ghost">
              Check a token
            </Link>
          </div>
        </section>
      ) : done ? (
        <section className="card">
          <h2>{alreadyClaimed ? "Already claimed" : "Payout recorded"}</h2>
          <p>
            {alreadyClaimed
              ? "This payout was already claimed. If that was not you, tell the sender."
              : recordKind === "payout"
                ? "Your claim is saved. No real USDC has moved yet, and LoopSpend will not pretend it has."
                : "Your test balance claim is saved. This is sandbox test balance, not real money. Try the virtual card flow next."}
          </p>
          <p className="muted">Next steps in your loop:</p>
          <div className="row">
            <Link href="/check" className="btn btn-primary">Check a token</Link>
            <Link href="/card" className="btn btn-soft">My virtual card</Link>
          </div>
        </section>
      ) : (
        <form className="card" onSubmit={claim}>
          <h2>Claim it</h2>
          <label className="field">
            <span>Your name</span>
            <input type="text" autoComplete="name" value={name}
              onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="field">
            <span>Email</span>
            <input type="email" autoComplete="email" value={email}
              onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="field">
            <span>Phone (international format)</span>
            <input type="tel" autoComplete="tel" placeholder="+234..." value={phone}
              onChange={(e) => setPhone(e.target.value)} />
          </label>
          <label className="field">
            <span>Solana wallet (optional)</span>
            <input type="text" placeholder="Paste wallet address if you have one" value={wallet}
              onChange={(e) => setWallet(e.target.value)} />
          </label>
          {error && <div className="notice notice-err">{error}</div>}
          <button type="submit" className="btn btn-primary btn-block mt" disabled={busy}>
            {busy ? <><span className="spinner" /> Saving claim</> : "Claim payout"}
          </button>
          <p className="muted small mt">
            Claiming records your payout and your details for the card step. It does
            not move USDC by itself.
            {load.kind === "local"
              ? " Shared storage is not connected yet, so this claim is saved on this device."
              : ""}
          </p>
        </form>
      )}
    </div>
  );
}

export default function ClaimPage() {
  return (
    <Suspense fallback={<p className="page-sub">Loading claim…</p>}>
      <ClaimInner />
    </Suspense>
  );
}
