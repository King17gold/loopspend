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

  useEffect(() => {
    setCardId(loadStore().cardId);
    fetch("/api/card")
      .then((r) => r.json())
      .then((d: { connected: boolean; mode: string | null }) => {
        setConnected(d.connected);
        setMode(d.mode);
      })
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
      if (!res.ok) {
        setError(data.error || "Card action failed.");
        return null;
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
    const data = await call("topup", { amount: Number(topup) });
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

  return (
    <div>
      <p className="eyebrow">My virtual card</p>
      <h1 className="page-title">Spend anywhere</h1>
      <p className="page-sub">Load USDC on Solana. Pay anywhere cards work.</p>

      {connected === null && <div className="notice notice-info">Checking card connection…</div>}

      {connected === false && (
        <>
          <section className="vcard" aria-label="Virtual card preview">
            <div className="spread">
              <span className="brand">LoopSpend</span>
              <span className="powered">Powered by Vibed</span>
            </div>
            <div className="bal-lab" style={{ marginTop: "auto" }}>Balance</div>
            <div className="bal" style={{ marginTop: 0 }}>—</div>
            <div className="last4">•••• •••• •••• ••••</div>
            <div className="status">Not issued yet</div>
          </section>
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

          <section className="vcard">
            <div className="spread">
              <span className="brand">LoopSpend</span>
              <span className="powered">Powered by Vibed</span>
            </div>
            {cardId ? (
              <>
                <div className="bal">
                  {card?.balance_usd !== undefined ? `$${card.balance_usd.toFixed(2)}` : "—"}
                </div>
                <div className="last4">
                  {card?.last4 ? `•••• ${card.last4}` : "•••• •••• •••• ••••"}
                  {card?.expiry ? `  ·  ${card.expiry}` : ""}
                </div>
                <p style={{ margin: "10px 0 0", color: "#cfc6ff", fontWeight: 700 }}>
                  {card?.activation_pending
                    ? "Switching on… top up at least $10, then wait a few minutes."
                    : card?.frozen
                      ? "Frozen"
                      : card?.status || "Active"}
                </p>
                {card?.number && (
                  <p className="mono" style={{ marginTop: 12 }}>
                    {card.number} · CVV {card.cvv} · {card.expiry}
                  </p>
                )}
              </>
            ) : (
              <>
                <div className="bal">No card yet</div>
                <div className="last4">Issue your virtual card below</div>
              </>
            )}
          </section>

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
                  <input type="number" min="9" step="1" inputMode="decimal" value={topup}
                    onChange={(e) => setTopup(e.target.value)} />
                </label>
                <p className="muted small">Minimum $9. First top-up minimum $10. Vibed adds a 3% top-up fee.</p>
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
