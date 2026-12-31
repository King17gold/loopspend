"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { loadStore, saveStore } from "@/lib/store";
import type { ScanResult } from "@/lib/scan";

type SearchHit = {
  ca: string;
  name: string;
  symbol: string;
  priceUsd: number | null;
  priceChange24h: number | null;
  liquidityUsd: number | null;
  marketCap: number | null;
};

type WatchItem = { ca: string; name: string; symbol: string };
const WATCH_KEY = "loopspend-watchlist-v1";

function money(n: number | null): string {
  if (n === null || !Number.isFinite(n)) return "—";
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n.toFixed(2)}`;
}
function price(n: number | null): string {
  if (n === null || !Number.isFinite(n)) return "—";
  if (n >= 1) return `$${n.toFixed(4)}`;
  if (n >= 0.01) return `$${n.toFixed(5)}`;
  return `$${n.toPrecision(3)}`;
}
function pct(n: number | null): string {
  return n === null ? "—" : `${n >= 10 ? n.toFixed(1) : n.toFixed(2)}%`;
}
function change(n: number | null): string {
  if (n === null) return "—";
  return `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;
}
function short(addr: string): string {
  return addr.length > 12 ? `${addr.slice(0, 6)}…${addr.slice(-6)}` : addr;
}
const CA_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export default function Terminal() {
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [watch, setWatch] = useState<WatchItem[]>([]);
  const [sweep, setSweep] = useState("50");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(WATCH_KEY);
      if (raw) setWatch(JSON.parse(raw) as WatchItem[]);
    } catch { /* watchlist is optional */ }
    const ca = new URLSearchParams(window.location.search).get("ca");
    if (ca && CA_RE.test(ca.trim())) {
      setQuery(ca.trim());
      void loadToken(ca.trim());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function saveWatch(next: WatchItem[]) {
    setWatch(next);
    try { localStorage.setItem(WATCH_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  }

  async function loadToken(ca: string) {
    setBusy(true);
    setError("");
    setHits([]);
    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ca }),
      });
      const data = (await res.json()) as ScanResult & { error?: string; recorded?: boolean };
      if (!res.ok) {
        setError(data.error || "Could not load this token. Try again.");
        setResult(null);
        return;
      }
      setResult(data);
      if (!data.recorded) {
        const s = loadStore();
        saveStore({ ...s, scansDone: s.scansDone + 1 });
      }
    } catch {
      setError("Could not load this token. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q) { setError("Search a name or symbol, or paste a contract address."); return; }
    setError("");
    if (CA_RE.test(q)) { void loadToken(q); return; }
    setSearching(true);
    setHits([]);
    try {
      const res = await fetch(`/api/terminal/search?q=${encodeURIComponent(q)}`);
      const data = (await res.json()) as { results?: SearchHit[]; error?: string };
      if (!res.ok) { setError(data.error || "Search failed. Paste the contract address instead."); return; }
      if (!data.results || data.results.length === 0) {
        setError("No Solana token found for that search. Check the spelling or paste the contract address.");
        return;
      }
      setHits(data.results);
    } catch {
      setError("Search failed. Paste the contract address instead.");
    } finally {
      setSearching(false);
    }
  }

  const ring =
    result === null ? "#6c4cf1" : result.score >= 70 ? "#c62f2f" : result.score >= 45 ? "#d97706" : result.score >= 25 ? "#9a5b00" : "#0b7a55";
  const verdictClass =
    result === null ? "notice-info" : result.score >= 45 ? "notice-err" : result.score >= 25 ? "notice-warn" : "notice-ok";
  const watched = result ? watch.some((w) => w.ca === result.ca) : false;
  const sweepNum = Number(sweep);
  const sweepValid = Number.isFinite(sweepNum) && sweepNum > 0;

  return (
    <div>
      <p className="eyebrow">Trading terminal</p>
      <h1 className="page-title">Check first. Then trade.</h1>
      <p className="page-sub">
        Search a memecoin or paste its contract address. See the bundle score
        before any trade link. Trades run from your Solana wallet, not your card.
      </p>

      <form className="card" onSubmit={onSubmit}>
        <label className="field" style={{ marginTop: 0 }}>
          <span>Token name, symbol or contract address</span>
          <input type="text" placeholder="BONK, or paste contract address" value={query}
            onChange={(e) => setQuery(e.target.value)} autoCapitalize="off" autoCorrect="off" />
        </label>
        {error && <div className="notice notice-err">{error}</div>}
        <div className="row mt">
          <button type="submit" className="btn btn-primary" disabled={busy || searching}>
            {busy ? <><span className="spinner" /> Checking holders</>
              : searching ? <><span className="spinner" /> Searching</> : "Load token"}
          </button>
        </div>
        <p className="muted small mt">Live market data from DexScreener. Holder data from RugCheck.</p>
      </form>

      {hits.length > 0 && (
        <section className="card rise">
          <h2 style={{ marginTop: 0 }}>Pick the right token</h2>
          <p className="muted small">Same symbol can have many copies. Check liquidity and the address.</p>
          {hits.map((h) => (
            <button key={h.ca} type="button" className="term-hit" onClick={() => { setQuery(h.ca); void loadToken(h.ca); }}>
              <span className="term-hit-main">
                <strong>{h.name} <span className="muted">${h.symbol}</span></strong>
                <span className="mono muted">{short(h.ca)}</span>
              </span>
              <span className="term-hit-side">
                <strong>{price(h.priceUsd)}</strong>
                <span className={h.priceChange24h !== null && h.priceChange24h < 0 ? "down" : "up"}>
                  {change(h.priceChange24h)} 24h
                </span>
                <span className="muted">Liq {money(h.liquidityUsd)}</span>
              </span>
            </button>
          ))}
        </section>
      )}

      {watch.length > 0 && !result && (
        <section className="card">
          <h2 style={{ marginTop: 0 }}>Watchlist</h2>
          <p className="muted small">Saved on this device only.</p>
          {watch.map((w) => (
            <div key={w.ca} className="list-item spread">
              <button type="button" className="term-watch" onClick={() => { setQuery(w.ca); void loadToken(w.ca); }}>
                <strong>{w.name} <span className="muted">${w.symbol}</span></strong>
                <span className="mono muted"> {short(w.ca)}</span>
              </button>
              <button type="button" className="btn btn-ghost btn-sm"
                onClick={() => saveWatch(watch.filter((x) => x.ca !== w.ca))}>Remove</button>
            </div>
          ))}
        </section>
      )}

      {result && (
        <section className="card rise">
          <div className="spread">
            <div>
              <h2 style={{ marginBottom: 2 }}>{result.name} <span className="muted">${result.symbol}</span></h2>
              <p className="mono muted" style={{ margin: 0 }}>{result.ca}</p>
            </div>
            <span className="pill pill-tag">{result.verdict}</span>
          </div>

          <div className="term-price">
            <div>
              <div className="k">Price</div>
              <div className="v">{price(result.priceUsd)}</div>
            </div>
            <div>
              <div className="k">24h change</div>
              <div className={`v ${result.priceChange24h !== null && result.priceChange24h < 0 ? "down" : "up"}`}>
                {change(result.priceChange24h)}
              </div>
            </div>
            <div>
              <div className="k">Market cap</div>
              <div className="v">{money(result.marketCap)}</div>
            </div>
            <div>
              <div className="k">Liquidity</div>
              <div className="v">{money(result.liquidityUsd)}</div>
            </div>
          </div>

          {result.pairAddress ? (
            <div className="term-chart">
              <iframe
                title={`${result.symbol} chart on DexScreener`}
                src={`https://dexscreener.com/solana/${result.pairAddress}?embed=1&theme=light&trades=0&info=0`}
                loading="lazy"
              />
              <p className="tiny" style={{ margin: "8px 12px" }}>
                Chart by DexScreener. Blank chart?{" "}
                <a href={`https://dexscreener.com/solana/${result.pairAddress}`} target="_blank" rel="noreferrer">Open full chart</a>
              </p>
            </div>
          ) : (
            <div className="notice notice-info">No chart pair found for this token yet.</div>
          )}

          <div className={`notice ${verdictClass}`}>
            Bundle score {result.score}/100. {result.plainVerdict}
          </div>

          <div className="score-wrap">
            <div className="score-ring" style={{ ["--pct" as string]: result.score, ["--ring" as string]: ring }}>
              <div className="inner"><div>
                <div className="num">{result.score}</div>
                <div className="of">bundle score / 100</div>
              </div></div>
            </div>
            <div className="kv" style={{ flex: 1, marginTop: 0 }}>
              <div><div className="k">Top wallet</div><div className="v">{pct(result.topWalletPct)}</div></div>
              <div><div className="k">Creator / dev</div><div className="v">{pct(result.creatorPct)}</div></div>
              <div><div className="k">Top 10 wallets</div><div className="v">{pct(result.top10Pct)}</div></div>
              <div><div className="k">Insider wallets</div><div className="v">{result.insiderWallets}</div></div>
            </div>
          </div>

          {result.signals.length > 0 && (
            <>
              <h3 className="mt">Why this score</h3>
              {result.signals.map((s, i) => (
                <div key={i} className="list-item spread"><span>{s.label}</span><strong>+{s.points}</strong></div>
              ))}
            </>
          )}

          <h3 className="mt">Trade from your wallet</h3>
          <p className="muted small">
            LoopSpend does not hold your funds and your card does not fund trades.
            You sign every trade in your own Solana wallet. A low score is not a
            promise of safety. Trade only what you can lose.
          </p>
          <div className="row mt">
            <a className="btn btn-primary" target="_blank" rel="noreferrer"
              href={`https://jup.ag/swap/SOL-${result.ca}`}>Trade on Jupiter</a>
            <a className="btn btn-ghost" target="_blank" rel="noreferrer"
              href="https://vibed.cards/hackathon">Vibed terminal</a>
            {result.dexUrl && (
              <a className="btn btn-ghost" target="_blank" rel="noreferrer" href={result.dexUrl}>DexScreener</a>
            )}
            <button type="button" className="btn btn-soft"
              onClick={() => watched
                ? saveWatch(watch.filter((w) => w.ca !== result.ca))
                : saveWatch([{ ca: result.ca, name: result.name, symbol: result.symbol }, ...watch].slice(0, 20))}>
              {watched ? "Remove from watchlist" : "Add to watchlist"}
            </button>
          </div>
          <p className="tiny mt">
            Vibed trading terminal link goes to the Vibed hackathon page until a
            hosted terminal URL is available. Checked {new Date(result.checkedAt).toLocaleString()}.
          </p>
        </section>
      )}

      <section className="card">
        <p className="eyebrow" style={{ marginBottom: 4 }}>Profit sweep</p>
        <h2 style={{ margin: 0 }}>Move profit to your card</h2>
        <p className="muted small">
          Sold for USDC in your wallet? Top up your Vibed virtual card and spend
          it anywhere. Top-up fee is 3%, charged on top. Card top-up is in
          sandbox test mode right now, test funds only.
        </p>
        <label className="field">
          <span>Profit to load on card (USDC)</span>
          <input type="number" min="1" step="1" value={sweep}
            onChange={(e) => setSweep(e.target.value)} inputMode="decimal" />
        </label>
        {sweepValid ? (
          <>
            <div className="ledger"><span className="k">Card gets</span><span className="v">${sweepNum.toFixed(2)}</span></div>
            <div className="ledger"><span className="k">Top-up fee 3%</span><span className="v">${(sweepNum * 0.03).toFixed(2)}</span></div>
            <div className="ledger"><span className="k">Total charged</span><span className="v">${(sweepNum * 1.03).toFixed(2)}</span></div>
          </>
        ) : (
          <div className="notice notice-warn">Enter an amount above zero to see the fee.</div>
        )}
        <div className="row mt">
          <Link href="/card" className="btn btn-primary">Top up my card</Link>
          <Link href="/check" className="btn btn-ghost">Full holder check</Link>
        </div>
      </section>
    </div>
  );
}
