import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Token search by name or symbol through DexScreener public search.
// Solana pairs only, one row per token (deepest liquidity pair wins).
type DexPair = {
  chainId?: string;
  dexId?: string;
  pairAddress?: string;
  url?: string;
  baseToken?: { address?: string; name?: string; symbol?: string };
  priceUsd?: string;
  priceChange?: { h24?: number };
  liquidity?: { usd?: number };
  marketCap?: number;
  fdv?: number;
};

export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") || "").trim();
  if (q.length < 2) {
    return NextResponse.json({ error: "Type at least 2 letters, or paste a contract address." }, { status: 400 });
  }
  if (q.length > 80) {
    return NextResponse.json({ error: "Search is too long." }, { status: 400 });
  }
  try {
    const res = await fetch(
      `https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(q)}`,
      { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(15_000), cache: "no-store" },
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { pairs?: DexPair[] | null };
    const pairs = (data.pairs ?? []).filter(
      (p) => p.chainId === "solana" && p.baseToken?.address,
    );
    const byToken = new Map<string, DexPair>();
    for (const p of pairs) {
      const addr = p.baseToken!.address!;
      const prev = byToken.get(addr);
      if (!prev || (p.liquidity?.usd ?? 0) > (prev.liquidity?.usd ?? 0)) byToken.set(addr, p);
    }
    const results = [...byToken.values()]
      .sort((a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0))
      .slice(0, 8)
      .map((p) => ({
        ca: p.baseToken!.address!,
        name: p.baseToken!.name ?? "Unknown token",
        symbol: (p.baseToken!.symbol ?? "?").replace(/^\$/, ""),
        priceUsd: p.priceUsd ? Number(p.priceUsd) : null,
        priceChange24h: p.priceChange?.h24 ?? null,
        liquidityUsd: p.liquidity?.usd ?? null,
        marketCap: p.marketCap ?? p.fdv ?? null,
      }));
    return NextResponse.json({ results });
  } catch {
    return NextResponse.json(
      { error: "Search did not answer. Paste the contract address instead." },
      { status: 502 },
    );
  }
}
