// Bundle pattern scan. Live public sources, no API key:
// DexScreener for market data, RugCheck for holders, creator and insiders.
// Adapted from Favour's Bundle Pattern Scanner scoring, rebuilt for LoopSpend.

const UA =
  "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36";

export type Holder = {
  owner: string;
  pct: number;
  label: "Creator" | "Pool" | "Bundle suspect" | "Insider" | "Holder";
};

export type ScanResult = {
  ca: string;
  name: string;
  symbol: string;
  score: number;
  verdict: string;
  plainVerdict: string;
  marketCap: number | null;
  liquidityUsd: number | null;
  priceUsd: number | null;
  ageMins: number | null;
  topWalletPct: number | null;
  creatorPct: number | null;
  poolPct: number | null;
  top10Pct: number | null;
  totalHolders: number | null;
  insiderWallets: number;
  signals: { label: string; points: number }[];
  holders: Holder[];
  dexUrl: string | null;
  pairAddress: string | null;
  dexId: string | null;
  priceChange24h: number | null;
  volume24h: number | null;
  checkedAt: string;
};

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "application/json" },
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

type DexPair = {
  url?: string;
  pairAddress?: string;
  baseToken?: { address?: string; name?: string; symbol?: string };
  priceUsd?: string;
  marketCap?: number;
  fdv?: number;
  liquidity?: { base?: number; usd?: number };
  pairCreatedAt?: number;
  dexId?: string;
  priceChange?: { h24?: number };
  volume?: { h24?: number };
};

type RugReport = {
  creator?: string;
  creatorBalance?: number;
  token?: { supply?: number; decimals?: number };
  tokenMeta?: { name?: string; symbol?: string };
  topHolders?: { address?: string; owner?: string; pct?: number; insider?: boolean }[];
  totalHolders?: number;
  graphInsidersDetected?: number;
  insiderNetworks?: { size?: number }[];
  risks?: { name?: string }[];
  knownAccounts?: Record<string, { name?: string; type?: string }>;
  markets?: { pubkey?: string }[];
};

function fmtPct(n: number): string {
  return n >= 10 ? n.toFixed(1) : n.toFixed(2);
}

export async function scanToken(ca: string): Promise<ScanResult> {
  const [dexSettled, rugSettled] = await Promise.allSettled([
    fetchJson(`https://api.dexscreener.com/tokens/v1/solana/${ca}`),
    fetchJson(`https://api.rugcheck.xyz/v1/tokens/${ca}/report`),
  ]);

  let pair: DexPair | null = null;
  if (dexSettled.status === "fulfilled" && Array.isArray(dexSettled.value)) {
    const pairs = dexSettled.value as DexPair[];
    pair =
      pairs
        .filter((p) => p.baseToken?.address === ca)
        .sort((a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0))[0] ??
      pairs[0] ??
      null;
  }
  const rug: RugReport | null =
    rugSettled.status === "fulfilled" &&
    rugSettled.value &&
    typeof rugSettled.value === "object"
      ? (rugSettled.value as RugReport)
      : null;

  if (!pair && !rug) {
    throw new Error("NOT_FOUND");
  }
  if (!rug || !Array.isArray(rug.topHolders) || rug.topHolders.length === 0) {
    throw new Error("NO_HOLDER_DATA");
  }

  const known = rug.knownAccounts ?? {};
  const marketPubkeys = new Set((rug.markets ?? []).map((m) => m.pubkey).filter(Boolean));
  const isPool = (owner: string) => known[owner]?.type === "AMM" || marketPubkeys.has(owner);
  const creator = rug.creator ?? null;

  const holdersRaw = rug.topHolders
    .filter((h) => h.owner && typeof h.pct === "number")
    .map((h) => ({ owner: h.owner as string, pct: h.pct as number, insider: h.insider === true }))
    .sort((a, b) => b.pct - a.pct);

  const nonPool = holdersRaw.filter((h) => !isPool(h.owner));
  const top = nonPool[0] ?? null;
  const topSuspect = nonPool.find((h) => h.owner !== creator) ?? null;
  const creatorHolder = creator ? holdersRaw.find((h) => h.owner === creator) : undefined;

  let creatorPct: number | null = creatorHolder?.pct ?? null;
  if (creatorPct === null && rug.creatorBalance != null && rug.token?.supply) {
    creatorPct = (rug.creatorBalance / rug.token.supply) * 100;
  }

  const poolFromHolders = holdersRaw
    .filter((h) => isPool(h.owner))
    .reduce((sum, h) => sum + h.pct, 0);
  let poolFromDex: number | null = null;
  if (pair?.liquidity?.base && rug.token?.supply && rug.token.decimals != null) {
    const supplyUi = rug.token.supply / 10 ** rug.token.decimals;
    if (supplyUi > 0) poolFromDex = (pair.liquidity.base / supplyUi) * 100;
  }
  const poolPct = Math.max(poolFromHolders, poolFromDex ?? 0);
  const top10Pct = nonPool.slice(0, 10).reduce((sum, h) => sum + h.pct, 0);
  const ageMins = pair?.pairCreatedAt
    ? Math.max(0, (Date.now() - pair.pairCreatedAt) / 60_000)
    : null;

  const signals: ScanResult["signals"] = [];
  const topPct = top?.pct ?? 0;
  if (topPct > 50) signals.push({ label: `Top wallet holds ${fmtPct(topPct)}% of supply`, points: 40 });
  else if (topPct > 30) signals.push({ label: `Top wallet holds ${fmtPct(topPct)}% of supply`, points: 30 });
  else if (topPct > 20) signals.push({ label: `Top wallet holds ${fmtPct(topPct)}% of supply`, points: 20 });
  else if (topPct > 10) signals.push({ label: `Top wallet holds ${fmtPct(topPct)}% of supply`, points: 10 });

  if (creatorPct !== null && creatorPct < 1 && topPct > 20 && top?.owner !== creator) {
    signals.push({
      label: `Dev looks clean, another wallet holds it. Dev ${fmtPct(creatorPct)}%, top wallet ${fmtPct(topPct)}%`,
      points: 15,
    });
  }
  if (poolPct < 10 && topPct > 20) {
    signals.push({
      label: `Pool holds only ${fmtPct(poolPct)}% while top wallet holds ${fmtPct(topPct)}%`,
      points: 15,
    });
  }
  if (ageMins !== null && ageMins < 60) {
    signals.push({ label: `Pair is only ${Math.max(1, Math.round(ageMins))} min old`, points: 10 });
  } else if (ageMins !== null && ageMins < 360) {
    signals.push({ label: `Pair is ${(ageMins / 60).toFixed(1)} hours old`, points: 5 });
  }
  const insiderCount = rug.graphInsidersDetected ?? 0;
  const networks = rug.insiderNetworks ?? [];
  const insiderWallets = networks[0]?.size ?? insiderCount;
  if (insiderCount > 0 || networks.length > 0) {
    signals.push({ label: `Insider transfer network found, ${insiderWallets} wallets linked`, points: 10 });
  }
  if ((rug.risks ?? []).some((r) => (r.name ?? "").toLowerCase().includes("top 10"))) {
    signals.push({ label: "Top 10 holders own over 70% of supply", points: 10 });
  }

  const score = Math.min(100, signals.reduce((sum, s) => sum + s.points, 0));
  const verdict =
    score >= 70 ? "EXTREME BUNDLE" : score >= 45 ? "LIKELY BUNDLED" : score >= 25 ? "WATCH" : "NO STRONG PATTERN";
  const plainVerdict =
    score >= 70
      ? "Do not rush in. One wallet or a linked group can dump on you."
      : score >= 45
        ? "Be careful. The supply looks controlled by a few wallets."
        : score >= 25
          ? "Some warning signs. Check the holders before you buy."
          : "No strong bundle pattern in the holder data right now. Still do your own check.";

  return {
    ca,
    name: pair?.baseToken?.name ?? rug.tokenMeta?.name ?? "Unknown token",
    symbol: (pair?.baseToken?.symbol ?? rug.tokenMeta?.symbol ?? "?").replace(/^\$/, ""),
    score,
    verdict,
    plainVerdict,
    marketCap: pair?.marketCap ?? pair?.fdv ?? null,
    liquidityUsd: pair?.liquidity?.usd ?? null,
    priceUsd: pair?.priceUsd ? Number(pair.priceUsd) : null,
    ageMins,
    topWalletPct: top?.pct ?? null,
    creatorPct,
    poolPct,
    top10Pct,
    totalHolders: rug.totalHolders ?? null,
    insiderWallets,
    signals,
    holders: holdersRaw.slice(0, 10).map((h) => ({
      owner: h.owner,
      pct: h.pct,
      label: isPool(h.owner)
        ? "Pool"
        : h.owner === creator
          ? "Creator"
          : topSuspect && h.owner === topSuspect.owner && h.pct >= 10
            ? "Bundle suspect"
            : h.insider
              ? "Insider"
              : "Holder",
    })),
    dexUrl: pair?.url ?? null,
    pairAddress: pair?.pairAddress ?? null,
    dexId: pair?.dexId ?? null,
    priceChange24h: pair?.priceChange?.h24 ?? null,
    volume24h: pair?.volume?.h24 ?? null,
    checkedAt: new Date().toISOString(),
  };
}
