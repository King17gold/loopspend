"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { decodeClaim, encodeClaim, loadStore, saveStore } from "@/lib/store";
import type { PublicPayout } from "@/lib/records";
import { CAMPAIGN_EXPIRY_LABEL } from "@/lib/campaign";

type LoadState =
  | { kind: "loading" }
  | { kind: "global"; payout: PublicPayout }
  | { kind: "local" }
  | { kind: "invalid"; message: string };

function statusLabel(s: string) {
  if (s === "requested") return "Requested";
  if (s === "funded") return "Funded in test mode";
  if (s === "claimed") return "Claimed";
  return s;
}

function RequestInner() {
  const params = useParams();
  const search = useSearchParams();
  const id = String(params.id ?? "");
  const legacy = useMemo(() => decodeClaim(search.get("d") ?? ""), [search]);
  const existing = useMemo(
    () => loadStore().payouts.find((p) => p.id === id) ?? null,
    [id],
  );
  const [load, setLoad] = useState<LoadState>({ kind: "loading" });
  const [localStatus, setLocalStatus] = useState<string>(
    existing?.status ?? legacy?.status ?? "requested",
  );
  const [senderHandle, setSenderHandle] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState("");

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
        } else if (data.configured === false || legacy || existing) {
          setLoad({ kind: "local" });
        } else {
          setLoad({
            kind: "invalid",
            message:
              data.error ||
              "This request link is not complete. Ask the creator to send the full link again.",
          });
        }
      })
      .catch(() => {
        if (!live) return;
        if (legacy || existing) setLoad({ kind: "local" });
        else
          setLoad({
            kind: "invalid",
            message: "Could not load this request. Check your connection and try again.",
          });
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const payout = load.kind === "global" ? load.payout : null;
  const amount = payout?.amountUsdc ?? legacy?.amountUsdc ?? existing?.amountUsdc;
  const creator = payout?.recipient || legacy?.creator || existing?.creator || "";
  const sender = payout?.senderName || legacy?.sender || existing?.sender || "";
  const note = payout?.note || legacy?.note || existing?.note || "";
  const kind = payout?.kind || legacy?.kind || existing?.kind || "request";
  const status = payout?.status || localStatus;
  const expiresAt = payout?.expiresAt || legacy?.expiresAt || existing?.expiresAt || "";
  const expired =
    status === "requested" &&
    Boolean(expiresAt) &&
    new Date(expiresAt).getTime() < Date.now();

  function claimLink() {
    if (typeof window === "undefined") return "";
    if (load.kind === "global") return `${window.location.origin}/claim/${id}`;
    const record = {
      id,
      amountUsdc: amount ?? 0,
      creator,
      sender: sender || undefined,
      note,
      kind: kind as "request" | "campaign",
      status: "funded" as const,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      expiresAt: expiresAt || undefined,
    };
    return `${window.location.origin}/claim/${id}?d=${encodeClaim(record)}`;
  }

  async function copy(text: string, tag: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(tag);
    } catch {
      setError("Copy failed. Long-press the link to copy it.");
    }
  }

  async function fund(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (load.kind === "global") {
      setBusy(true);
      try {
        const res = await fetch(`/api/payouts/${encodeURIComponent(id)}/fund`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ senderHandle: senderHandle.trim() }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          payout?: PublicPayout;
          error?: string;
        };
        if (!res.ok || !data.payout) {
          setError(data.error || "Could not record funding. Try again.");
          return;
        }
        setLoad({ kind: "global", payout: data.payout });
      } catch {
        setError("Could not record funding. Check your connection and try again.");
      } finally {
        setBusy(false);
      }
      return;
    }
    // On-device fallback funding: records intent on this device only.
    const s = loadStore();
    const found = s.payouts.find((p) => p.id === id);
    const record = {
      id,
      amountUsdc: amount ?? 0,
      creator,
      sender: sender || senderHandle.trim() || undefined,
      note,
      kind: kind as "request" | "campaign",
      status: "funded" as const,
      createdAt: found?.createdAt ?? new Date().toISOString(),
      fundedAt: new Date().toISOString(),
      expiresAt: expiresAt || undefined,
    };
    saveStore({
      ...s,
      payouts: found
        ? s.payouts.map((p) => (p.id === id ? { ...p, ...record } : p))
        : [record, ...s.payouts],
    });
    setLocalStatus("funded");
  }

  if (load.kind === "loading") {
    return (
      <div>
        <p className="eyebrow">Payment request</p>
        <h1 className="page-title">Payment request</h1>
        <p className="page-sub">Loading request…</p>
      </div>
    );
  }
  if (load.kind === "invalid" || amount === undefined) {
    return (
      <div>
        <p className="eyebrow">Payment request</p>
        <h1 className="page-title">Payment request</h1>
        <div className="notice notice-err">
          {load.kind === "invalid"
            ? load.message
            : "This request link is not complete. Ask the creator to send the full link again."}
        </div>
        <p className="mt">
          <Link href="/" className="btn btn-primary">
            Go to LoopSpend home
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div>
      <p className="eyebrow">
        {kind === "campaign" ? "$10 test campaign" : "Payment request"} · Test mode
      </p>
      <h1 className="page-title">Pay {creator} in test balance</h1>
      <p className="page-sub">
        Sandbox test balance only. Funding records test-mode intent, no real
        USDC moves.
      </p>
      <section className="card" style={{ marginTop: 4 }}>
        <p className="eyebrow" style={{ marginBottom: 4 }}>
          Requested amount
        </p>
        <div className="amount-hero">${amount} test USDC</div>
        {note && <p className="muted" style={{ margin: "8px 0 0" }}>“{note}”</p>}
        <div className="ledger" style={{ marginTop: 10 }}>
          <span className="k">Creator</span>
          <span className="v">{creator}</span>
        </div>
        {sender && (
          <div className="ledger">
            <span className="k">Sender</span>
            <span className="v">{sender}</span>
          </div>
        )}
        <div className="ledger">
          <span className="k">Status</span>
          <span className="v">{expired ? "Expired" : statusLabel(status)}</span>
        </div>
        {expiresAt && (
          <div className="ledger">
            <span className="k">Ends</span>
            <span className="v">{CAMPAIGN_EXPIRY_LABEL}</span>
          </div>
        )}
        <div className="ledger">
          <span className="k">Flow</span>
          <span className="v">Requested → Funded → Claimed</span>
        </div>
      </section>

      {status === "requested" && !expired && (
        <form className="card" onSubmit={fund}>
          <h2>Fund this request</h2>
          <p className="muted small" style={{ margin: 0 }}>
            Sender step. This records that you funded {creator} in sandbox
            test mode. It does not send real money.
            {load.kind === "local"
              ? " Shared storage is not connected yet, so funding is recorded on this device. Send the claim link below to the creator after funding."
              : ""}
          </p>
          {!sender && (
            <label className="field">
              <span>Your username</span>
              <input
                type="text"
                placeholder="@sender"
                value={senderHandle}
                onChange={(e) => setSenderHandle(e.target.value)}
              />
            </label>
          )}
          {error && <div className="notice notice-err">{error}</div>}
          <button
            type="submit"
            className="btn btn-primary btn-block mt"
            disabled={busy}
          >
            {busy ? (
              <>
                <span className="spinner" /> Recording funding
              </>
            ) : (
              `Fund $${amount} in test mode`
            )}
          </button>
        </form>
      )}

      {expired && (
        <section className="card">
          <h2>Campaign closed</h2>
          <p>
            This request expired on {CAMPAIGN_EXPIRY_LABEL} and can no longer
            be funded.
          </p>
          <Link href="/request" className="btn btn-primary">
            Create a general request
          </Link>
        </section>
      )}

      {(status === "funded" || status === "claimed") && (
        <section className="card">
          <h2>
            {status === "claimed"
              ? "Claimed"
              : "Funded in test mode"}
          </h2>
          <p>
            {status === "claimed"
              ? `${creator} already claimed this test balance.`
              : `${creator} can now claim the test balance and try the virtual card flow. No real USDC has moved.`}
          </p>
          {error && <div className="notice notice-err">{error}</div>}
          <div className="row">
            <Link href={claimLink()} className="btn btn-primary">
              Open claim page
            </Link>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => copy(claimLink(), "claim")}
            >
              {copied === "claim" ? "Copied" : "Copy claim link"}
            </button>
            <Link href="/card" className="btn btn-soft">
              My virtual card
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}

export default function RequestDetailPage() {
  return (
    <Suspense fallback={<p className="page-sub">Loading request…</p>}>
      <RequestInner />
    </Suspense>
  );
}
