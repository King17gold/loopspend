"use client";

import { useCallback, useEffect, useState } from "react";
import { loadStore, saveStore } from "@/lib/store";

type CardInfo = {
  id?: string;
  status?: string;
  last4?: string;
  expiry?: string;
  balance_usd?: number;
  frozen?: boolean;
  activation_pending?: boolean;
  number?: string;
  cvv?: string;
  details_url?: string;
  card?: CardInfo;
  mode?: string;
};
type Tx = { id?: string; description?: string; amount_usd?: number; status?: string; date?: string };
type Code = { code?: string; kind?: string; received_at?: string };

function BalanceRow({ balance }: { balance?: number }) {
  const [show, setShow] = useState(true);
  return (
    <div className="balrow">
      <div>
        <div className="k">Card balance</div>
        <div className="v">{balance === undefined ? "—" : show ? `$${balance.toFixed(2)}` : "••••"}</div>
      </div>
      <button type="button" className="eye" aria-label={show ? "Hide balance" : "Show balance"}
        onClick={() => setShow((s) => !s)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" /><circle cx="12" cy="12" r="3" />
          {!show && <path d="M4 4l16 16" />}
        </svg>
      </button>
    </div>
  );
}

function VCard({ last4, status, frozen }: { last4?: string; status: string; frozen?: boolean }) {
  return (
    <section className="vcard" aria-label="LoopSpend virtual card">
      <div className="top">
        <div className="brand">
          <span className="mark">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
              <path d="M20 12a8 8 0 1 1-2.3-5.6" /><path d="M20 3v4h-4" />
            </svg>
          </span>
          LoopSpend
        </div>
        <svg className="waves" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-label="Contactless">
          <path d="M6 8.5a5 5 0 0 1 0 7" /><path d="M9.5 6a9 9 0 0 1 0 12" /><path d="M13 3.5a13 13 0 0 1 0 17" />
        </svg>
      </div>
      <div className="chiprow"><div className="chip" /></div>
      <div className="spacer" />
      <div className="num">••••&nbsp;&nbsp;••••&nbsp;&nbsp;••••&nbsp;&nbsp;{last4 || "••••"}</div>
      <div className="bottom">
        <div className="holder">
          <div className="k">STATUS</div>
          <div className={`v${frozen ? " frozen" : ""}`}><i />{status}</div>
        </div>
        <div className="right">
          <div className="k">POWERED BY</div>
          <div className="v">VIBED</div>
        </div>
      </div>
    </section>
  );
}

export default function MyCard() {
  const [connected, setConnected] = useState<boolean | null>(null);
  const [mode, setMode] = useState<string | null>(null);
  const [cardId, setCardId] = useState<string | null>(null);
  const [card, setCard] = useState<CardInfo | null>(null);
  const [txs, setTxs] = useState<Tx[]>([]);
  const [codes, setCodes] = useState<Code[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [topup, setTopup] = useState("10");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [apiBalance, setApiBalance] = useState<number | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    setCardId(loadStore().cardId);
    fetch("/api/card")
      .then((r) => r.json())
      .then(
        (d: {
          connected: boolean;
          mode: string | null;
          apiBalanceUsd?: number | null;
        }) => {
          setConnected(d.connected);
          setMode(d.mode);
          if (typeof d.apiBalanceUsd === "number") setApiBalance(d.apiBalanceUsd);
        },
      )
      .catch(() => setConnected(false));
  }, []);

  const call = useCallback(async (action: string, extra: Record<string, unknown> = {}) => {
    setBusy(action);
    setError("");
    try {
      const res = await fetch("/api/card", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, cardId, ...extra }),
      });
      const data = (await res.json()) as CardInfo & {
        error?: string;
        data?: Tx[];
        codes?: Code[];
        wallet_link?: string;
        status?: string;
      };
      const bal = (data as { apiBalanceUsd?: number }).apiBalanceUsd;
      if (typeof bal === "number") setApiBalance(bal);
      if (!res.ok) {
        const raw = data.error || "Card action failed.";
        setError(
          /\b(GET|POST|PUT|PATCH|DELETE)\b.*\//.test(raw)
            ? "Your test balance is too low for that amount. Top up a smaller amount, or reset the sandbox balance below."
            : raw,
        );
        return null;
      }
      if (typeof data.balance_usd === "number" && action !== "get" && action !== "reveal") {
        setApiBalance(data.balance_usd);
      }
      return data;
    } catch {
      setError("Could not reach the card service. Try again.");
      return null;
    } finally {
      setBusy("");
    }
  }, [cardId]);

  const refresh = useCallback(async () => {
    if (!cardId || !connected) return;
    const data = await call("get");
    if (data) setCard(data.card ?? data);
  }, [cardId, connected, call]);

  useEffect(() => {
    if (cardId && connected) refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardId, connected]);

  async function issue(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError("Enter your name.");
    if (!phone.trim().startsWith("+"))
      return setError("Enter your phone in international format, like +234...");
    const data = await call("issue", {
      name: name.trim(),
      email: email.trim() || undefined,
      phone: phone.trim(),
      clientRef: email.trim() || name.trim(),
    });
    const issued = data?.card ?? data;
    if (issued?.id) {
      const s = loadStore();
      saveStore({ ...s, cardId: issued.id, cardsIssued: s.cardsIssued + 1 });
      setCardId(issued.id);
      setCard(issued);
      setNotice(
        mode === "test"
          ? "Test card issued. Top up at least $10 to switch it on."
          : "Virtual card issued. Top up at least $10 to switch it on.",
      );
    }
  }

  async function doTopup(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(topup);
    if (!Number.isFinite(amt) || amt < 9) {
      setError("Top-up minimum is $9. First top-up minimum is $10.");
      return;
    }
    if (amt > 500) {
      setError(
        mode === "test"
          ? "Top up at most $500 at a time in test mode. Your sandbox starts with $1,000 in test funds."
          : "Top up at most $500 at a time.",
      );
      return;
    }
    if (apiBalance !== null && amt * 1.03 > apiBalance) {
      setError(
        mode === "test"
          ? `Your test balance is $${apiBalance.toFixed(2)}, so $${amt} plus the 3% fee is too much. Top up less, or reset the sandbox balance below to get a fresh $1,000 in test funds.`
          : `Your API balance is $${apiBalance.toFixed(2)}, so $${amt} plus the 3% fee is too much. Add funds or top up less.`,
      );
      return;
    }
    const data = await call("topup", { amount: amt });
    if (data) {
      setNotice("Top-up sent to Vibed. It can take a few minutes to land on the card.");
      refresh();
    }
  }

  async function toggleFreeze() {
    const data = await call(card?.frozen ? "unfreeze" : "freeze");
    if (data) {
      setNotice(card?.frozen ? "Card unfrozen." : "Card frozen. New payments are blocked.");
      refresh();
    }
  }

  async function loadCodes() {
    const data = await call("codes");
    if (data) {
      setCodes(data.codes ?? []);
      if (!data.codes?.length) {
        const note = (data as { sandbox_note?: string }).sandbox_note;
        setNotice(note || "No verification codes yet. Codes appear here when a payment asks for one.");
      }
    }
  }
  async function loadTxs() {
    const data = await call("transactions");
    if (data) setTxs(data.data ?? []);
  }
  async function reveal() {
    const data = await call("reveal");
    if (data?.details_url) {
      window.open(data.details_url, "_blank", "noreferrer");
    } else if (data) {
      setCard((c) => ({ ...(c ?? {}), ...(data.card ?? data) }));
    }
  }
  async function wallet() {
    const data = await call("wallet");
    if (data?.wallet_link) window.open(data.wallet_link, "_blank", "noreferrer");
    else if (data) setNotice("Add this card by hand in Apple Wallet or Google Wallet using Show card details.");
  }

  async function resetSandbox() {
    const data = await call("resetSandbox");
    setConfirmReset(false);
    if (data) {
      if (typeof data.balance_usd !== "number") setApiBalance(1000);
      setNotice(
        "Sandbox reset done. You have a fresh $1,000 in test funds. Issue or top up a test card to keep testing.",
      );
      refresh();
    }
  }

  const topupAmt = Number(topup);
  const topupTooMuch =
    apiBalance !== null &&
    Number.isFinite(topupAmt) &&
    topupAmt > 0 &&
    topupAmt * 1.03 > apiBalance;

  return (
    <div>
      <p className="eyebrow">My virtual card</p>
      <h1 className="page-title">Spend anywhere</h1>
      <p className="page-sub">Load USDC on Solana. Pay anywhere cards work.</p>

      {connected === null && <div className="notice notice-info">Checking card connection…</div>}

      {connected === false && (
        <>
          <BalanceRow />
          <VCard status="Not issued yet" />
          <section className="card">
            <h2>Vibed test key not connected yet</h2>
            <p className="muted" style={{ marginTop: 0 }}>
              Card actions are wired to the Vibed Cards API on the server. No key is
              connected yet, so there is no card or balance to show.
            </p>
            <div className="ledger"><span className="k">1. Issue</span><span className="v">Name, email, phone</span></div>
            <div className="ledger"><span className="k">2. First top-up</span><span className="v">$10 minimum</span></div>
            <div className="ledger"><span className="k">3. Top-up fee</span><span className="v">3% by Vibed</span></div>
            <div className="ledger"><span className="k">4. Controls</span><span className="v">Freeze, codes, wallet pay</span></div>
            <div className="notice notice-warn">
              Next step: create a free Vibed developer account, make a test key, and
              add it as VIBED_API_KEY on the server. Never paste the key in chat.
            </div>
            <button type="button" className="btn btn-primary btn-block mt" disabled>
              Issue my virtual card
            </button>
          </section>
        </>
      )}

      {connected && (
        <>
          <div className="notice notice-info">
            {mode === "test"
              ? "Test mode is on. Cards and money here are Vibed test funds, not real money."
              : "Live mode is on. Issuing a card and topping up spend real USDC."}
          </div>

          {mode === "test" && (
            <section className="card" style={{ marginTop: 12 }}>
              <div className="spread">
                <div>
                  <h3 style={{ margin: 0 }}>Sandbox test balance</h3>
                  <p className="muted small" style={{ margin: "4px 0 0" }}>
                    {apiBalance !== null
                      ? `$${apiBalance.toFixed(2)} in test funds left. Test cards and top-ups spend from this, not real money.`
                      : "Test cards and top-ups spend sandbox test funds, not real money."}
                  </p>
                </div>
                {!confirmReset ? (
                  <button
                    type="button"
                    className="btn btn-soft btn-sm"
                    onClick={() => setConfirmReset(true)}
                    disabled={busy === "resetSandbox"}
                  >
                    Reset sandbox balance
                  </button>
                ) : (
                  <div className="row">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={resetSandbox}
                      disabled={busy === "resetSandbox"}
                    >
                      {busy === "resetSandbox" ? "Resetting…" : "Yes, reset to $1,000"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setConfirmReset(false)}
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
              {confirmReset && (
                <p className="muted small" style={{ margin: "10px 0 0" }}>
                  This starts the sandbox over with a fresh $1,000 in test
                  funds. Old test cards may stop working. No real money is
                  involved.
                </p>
              )}
            </section>
          )}

          <BalanceRow balance={cardId ? card?.balance_usd : undefined} />
          <VCard
            last4={cardId ? card?.last4 : undefined}
            frozen={card?.frozen}
            status={
              !cardId
                ? "No card yet"
                : card?.activation_pending
                  ? "Switching on"
                  : card?.frozen
                    ? "Frozen"
                    : card?.status || "Active"
            }
          />
          {cardId && card?.activation_pending && (
            <div className="notice notice-info">
              Switching on. Top up at least $10, then wait a few minutes.
            </div>
          )}
          {card?.number && (
            <p className="mono" style={{ marginTop: 12 }}>
              {card.number} · CVV {card.cvv} · {card.expiry}
            </p>
          )}

          {error && <div className="notice notice-err">{error}</div>}
          {notice && <div className="notice notice-ok">{notice}</div>}

          {!cardId && (
            <form className="card" onSubmit={issue}>
              <h2>Issue my virtual card</h2>
              <label className="field">
                <span>Your name</span>
                <input type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
              </label>
              <label className="field">
                <span>Email</span>
                <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </label>
              <label className="field">
                <span>Phone (international format)</span>
                <input type="tel" autoComplete="tel" placeholder="+234..." value={phone} onChange={(e) => setPhone(e.target.value)} />
              </label>
              <button type="submit" className="btn btn-primary btn-block mt" disabled={busy === "issue"}>
                {busy === "issue" ? "Issuing…" : "Issue virtual card"}
              </button>
              <p className="muted small mt">
                {mode === "test"
                  ? "Test card. No real money moves."
                  : "A new live card costs $20.10 from the API balance, plus your first top-up."}
              </p>
            </form>
          )}

          {cardId && (
            <>
              <form className="card" onSubmit={doTopup}>
                <h2>Top up</h2>
                <label className="field">
                  <span>Amount (USD)</span>
                  <input type="number" min="9" max="500" step="1" inputMode="decimal" value={topup}
                    onChange={(e) => setTopup(e.target.value)} />
                </label>
                <p className="muted small">
                  Minimum $9, maximum $500 at a time. First top-up minimum $10.
                  Vibed adds a 3% top-up fee.
                  {apiBalance !== null
                    ? ` ${mode === "test" ? "Test balance" : "API balance"} left: $${apiBalance.toFixed(2)}.`
                    : ""}
                </p>
                {topupTooMuch && (
                  <div className="notice notice-warn">
                    That is more than your {mode === "test" ? "test" : "API"}{" "}
                    balance with the 3% fee. Top up less
                    {mode === "test"
                      ? ", or reset the sandbox balance above to get a fresh $1,000 in test funds."
                      : " or add funds first."}
                  </div>
                )}
                <button type="submit" className="btn btn-primary btn-block mt" disabled={busy === "topup"}>
                  {busy === "topup" ? "Topping up…" : "Top up card"}
                </button>
              </form>

              <section className="card">
                <h2>Card controls</h2>
                <div className="row">
                  <button type="button" className="btn btn-ghost" onClick={refresh} disabled={busy === "get"}>Refresh balance</button>
                  <button type="button" className="btn btn-ghost" onClick={toggleFreeze}>
                    {card?.frozen ? "Unfreeze card" : "Freeze card"}
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={reveal}>Show card details</button>
                  <button type="button" className="btn btn-ghost" onClick={wallet}>Add to Apple / Google Pay</button>
                  <button type="button" className="btn btn-ghost" onClick={loadCodes}>Verification codes</button>
                  <button type="button" className="btn btn-ghost" onClick={loadTxs}>Transactions</button>
                </div>
                {codes.length > 0 && (
                  <>
                    <h3 className="mt">Verification codes</h3>
                    {codes.map((c, i) => (
                      <div key={i} className="list-item spread">
                        <strong className="mono">{c.code}</strong>
                        <span className="muted small">{c.kind} · {c.received_at ? new Date(c.received_at).toLocaleTimeString() : ""}</span>
                      </div>
                    ))}
                  </>
                )}
                {txs.length > 0 && (
                  <>
                    <h3 className="mt">Transactions</h3>
                    {txs.map((t, i) => (
                      <div key={t.id ?? i} className="list-item spread">
                        <span>{t.description || "Card transaction"}<br />
                          <span className="muted small">{t.status} {t.date ? `· ${new Date(t.date).toLocaleString()}` : ""}</span>
                        </span>
                        <strong>{t.amount_usd !== undefined ? `$${t.amount_usd.toFixed(2)}` : ""}</strong>
                      </div>
                    ))}
                  </>
                )}
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}
