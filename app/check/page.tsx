"use client";

import { useState } from "react";
import { loadStore, saveStore } from "@/lib/store";
import type { ScanResult } from "@/lib/scan";


function money(n: number | null): string {
  if (n === null || !Number.isFinite(n)) return "—";
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n.toFixed(2)}`;
}
function pct(n: number | null): string {
  return n === null ? "—" : `${n >= 10 ? n.toFixed(1) : n.toFixed(2)}%`;
}
function short(addr: string): string {
  return addr.length > 12 ? `${addr.slice(0, 6)}…${addr.slice(-6)}` : addr;
}

export default function CheckToken() {
  const [ca, setCa] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ScanResult | null>(null);

  async function scan(address: string) {
    const trimmed = address.trim();
    if (!trimmed) {
      setError("Paste a Solana contract address first.");
      return;
    }
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ca: trimmed }),
      });
      const data = (await res.json()) as ScanResult & {
        error?: string;
        recorded?: boolean;
      };
      if (!res.ok) {
        setError(data.error || "Scan failed. Try again.");
        return;
      }
      setResult(data);
      // The server records the scan in global records when shared storage
      // is connected. Only count on-device when it did not.
      if (!data.recorded) {
        const s = loadStore();
        saveStore({ ...s, scansDone: s.scansDone + 1 });
      }
    } catch {
      setError("Scan failed. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const ring =
    result === null ? "#6c4cf1" : result.score >= 70 ? "#c62f2f" : result.score >= 45 ? "#d97706" : result.score >= 25 ? "#9a5b00" : "#0b7a55";

  return (
    <div>
      <p className="eyebrow">Check token</p>
      <h1 className="page-title">Check before you trade</h1>
      <p className="page-sub">Paste a contract address. See if one wallet controls the supply.</p>

      <form className="card" onSubmit={(e) => { e.preventDefault(); scan(ca); }}>
        <label className="field" style={{ marginTop: 0 }}>
          <span>Solana contract address</span>
          <input type="text" placeholder="Paste contract address" value={ca}
            onChange={(e) => setCa(e.target.value)} autoCapitalize="off" autoCorrect="off" />
        </label>
        {error && <div className="notice notice-err">{error}</div>}
        <div className="row mt">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? <><span className="spinner" /> Checking holders</> : "Check token"}
          </button>
        </div>
        <p className="muted small mt">Live holder data from RugCheck and market data from DexScreener.</p>
      </form>

      {result && (
        <section className="card rise">
          <div className="spread">
            <div>
              <h2 style={{ marginBottom: 2 }}>{result.name} <span className="muted">${result.symbol}</span></h2>
              <p className="mono muted" style={{ margin: 0 }}>{result.ca}</p>
            </div>
            <span className="pill pill-tag">{result.verdict}</span>
          </div>

          <div className="score-wrap">
            <div className="score-ring" style={{ ["--pct" as string]: result.score, ["--ring" as string]: ring }}>
              <div className="inner">
                <div>
                  <div className="num">{result.score}</div>
                  <div className="of">bundle score / 100</div>
                </div>
              </div>
            </div>
            <p className="verdict">
              {result.plainVerdict}
            </p>
          </div>

          <div className="kv">
            <div><div className="k">Top wallet</div><div className="v">{pct(result.topWalletPct)}</div></div>
            <div><div className="k">Creator / dev</div><div className="v">{pct(result.creatorPct)}</div></div>
            <div><div className="k">Pool</div><div className="v">{pct(result.poolPct)}</div></div>
            <div><div className="k">Top 10 wallets</div><div className="v">{pct(result.top10Pct)}</div></div>
            <div><div className="k">Market cap</div><div className="v">{money(result.marketCap)}</div></div>
            <div><div className="k">Liquidity</div><div className="v">{money(result.liquidityUsd)}</div></div>
            <div><div className="k">Holders</div><div className="v">{result.totalHolders ?? "—"}</div></div>
            <div><div className="k">Insider wallets</div><div className="v">{result.insiderWallets}</div></div>
          </div>

          {result.signals.length > 0 ? (
            <>
              <h3 className="mt">Why this score</h3>
              {result.signals.map((s, i) => (
                <div key={i} className="list-item spread">
                  <span>{s.label}</span>
                  <strong>+{s.points}</strong>
                </div>
              ))}
            </>
          ) : (
            <div className="notice notice-ok">No bundle signals found in the holder data.</div>
          )}

          <h3 className="mt">Top holders</h3>
          {result.holders.map((h) => (
            <div key={h.owner} className="list-item spread">
              <span className="mono">{short(h.owner)}</span>
              <span className="row">
                <span className="pill pill-tag">{h.label}</span>
                <strong>{pct(h.pct)}</strong>
              </span>
            </div>
          ))}

          <div className="row mt">
            <a className="btn btn-primary" href="https://vibed.cards/hackathon" target="_blank" rel="noreferrer">
              Trade on Vibed
            </a>
            {result.dexUrl && (
              <a className="btn btn-ghost btn-sm" href={result.dexUrl} target="_blank" rel="noreferrer">DexScreener</a>
            )}
            <a className="btn btn-ghost" href={`https://rugcheck.xyz/tokens/${result.ca}`} target="_blank" rel="noreferrer">RugCheck</a>
            <a className="btn btn-ghost" href={`https://solscan.io/token/${result.ca}`} target="_blank" rel="noreferrer">Solscan</a>
          </div>
          <p className="muted small mt">
            Checked {new Date(result.checkedAt).toLocaleString()}. A low score is not a
            promise of safety. Trade only what you can lose.
          </p>
        </section>
      )}
    </div>
  );
}
