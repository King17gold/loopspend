import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { logCardIssued } from "@/lib/record-scan";

// Server-only proxy for the Vibed Cards API. The API key never reaches the
// browser. Without VIBED_API_KEY every action returns an honest not-connected
// state instead of a fake card.

export const dynamic = "force-dynamic";

const BASE = "https://vibed.cards/api/v1";

function keyMode(): "test" | "live" | null {
  const key = process.env.VIBED_API_KEY;
  if (!key) return null;
  if (key.startsWith("vbd_test_")) return "test";
  if (key.startsWith("vbd_live_")) return "live";
  return "live";
}

const TOPUP_MAX_USD = 500;

// Plain English errors only. Raw provider text can contain endpoint
// instructions (like a POST path) that must never reach users.
function plainError(status: number, raw: string, mode: "test" | "live"): string {
  const text = raw.toLowerCase();
  if (
    status === 402 ||
    text.includes("insufficient") ||
    text.includes("balance is too low") ||
    text.includes("sandbox balance")
  ) {
    return mode === "test"
      ? "Your test balance is too low for that amount. Top up a smaller amount, or reset the sandbox balance below to get a fresh $1,000 in test funds."
      : "Your API balance is too low for that amount. Add funds, or top up a smaller amount. Nothing was charged.";
  }
  if (status === 409) {
    return "This card is not ready for that yet. Activation can take a few minutes after the first top-up.";
  }
  if (status === 401 || status === 403) {
    return "The card service refused this request. Nothing was charged. Check the server key setup.";
  }
  if (status === 404) return "That card was not found on this account.";
  if (status === 429) return "Too many card requests right now. Wait a few minutes and try again. Nothing was charged.";
  if (status >= 500) return "The card service is busy right now. Nothing was charged. Try again in a minute.";
  // Keep short, safe provider wording; drop anything with endpoint paths,
  // URLs, or instruction-like fragments.
  const clean = raw
    .split(/(?<=[.!?])\s+/)
    .filter(
      (part) =>
        !/\b(GET|POST|PUT|PATCH|DELETE)\b/.test(part) &&
        !part.includes("/") &&
        !part.toLowerCase().includes("http"),
    )
    .join(" ")
    .trim();
  if (clean && clean.length <= 180) return clean;
  return "That card request was refused. Nothing was charged. Check the details and try again.";
}

async function apiBalanceUsd(key: string): Promise<number | null> {
  try {
    const res = await fetch(`${BASE}/balance`, {
      headers: { Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return typeof data.balance_usd === "number" ? data.balance_usd : null;
  } catch {
    return null;
  }
}

export async function GET() {
  const mode = keyMode();
  const apiBalance =
    mode !== null
      ? await apiBalanceUsd(process.env.VIBED_API_KEY as string)
      : null;
  return NextResponse.json({
    connected: mode !== null,
    mode,
    apiBalanceUsd: apiBalance,
    topupMaxUsd: TOPUP_MAX_USD,
  });
}

type Action =
  | "issue"
  | "topup"
  | "get"
  | "reveal"
  | "freeze"
  | "unfreeze"
  | "codes"
  | "transactions"
  | "wallet"
  | "resetSandbox";

export async function POST(req: Request) {
  const mode = keyMode();
  if (!mode) {
    return NextResponse.json(
      {
        error:
          "Vibed test key not connected yet. Add VIBED_API_KEY on the server, then this button will issue a real test card.",
        connected: false,
      },
      { status: 503 },
    );
  }
  const key = process.env.VIBED_API_KEY as string;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }
  const action = body.action as Action;
  const cardId = typeof body.cardId === "string" ? body.cardId : "";

  let path = "";
  let method: "GET" | "POST" = "POST";
  let payload: Record<string, unknown> | undefined;

  switch (action) {
    case "issue": {
      const phone = typeof body.phone === "string" ? body.phone.trim() : "";
      if (!phone.startsWith("+")) {
        return NextResponse.json(
          { error: "Enter the cardholder phone in international format, like +234..." },
          { status: 400 },
        );
      }
      path = "/cards";
      payload = {
        phone,
        email: typeof body.email === "string" ? body.email : undefined,
        name: typeof body.name === "string" ? body.name : undefined,
        client_ref: typeof body.clientRef === "string" ? body.clientRef : undefined,
      };
      break;
    }
    case "topup": {
      const amount = Number(body.amount);
      if (!cardId) return NextResponse.json({ error: "No card yet. Issue a card first." }, { status: 400 });
      if (!Number.isFinite(amount) || amount < 9) {
        return NextResponse.json({ error: "Top-up minimum is $9. First top-up minimum is $10." }, { status: 400 });
      }
      if (amount > TOPUP_MAX_USD) {
        return NextResponse.json(
          {
            error: `Top up at most $${TOPUP_MAX_USD} at a time${mode === "test" ? " in test mode" : ""}. Try $${TOPUP_MAX_USD} or less.`,
          },
          { status: 400 },
        );
      }
      path = `/cards/${encodeURIComponent(cardId)}/topup`;
      payload = { amount };
      break;
    }
    case "get":
      if (!cardId) return NextResponse.json({ error: "No card yet." }, { status: 400 });
      path = `/cards/${encodeURIComponent(cardId)}`;
      method = "GET";
      break;
    case "reveal":
      if (!cardId) return NextResponse.json({ error: "No card yet." }, { status: 400 });
      path = `/cards/${encodeURIComponent(cardId)}?reveal=true`;
      method = "GET";
      break;
    case "freeze":
    case "unfreeze":
      if (!cardId) return NextResponse.json({ error: "No card yet." }, { status: 400 });
      path = `/cards/${encodeURIComponent(cardId)}/${action}`;
      payload = {};
      break;
    case "codes":
      if (!cardId) return NextResponse.json({ error: "No card yet." }, { status: 400 });
      path = `/cards/${encodeURIComponent(cardId)}/codes`;
      method = "GET";
      break;
    case "transactions":
      if (!cardId) return NextResponse.json({ error: "No card yet." }, { status: 400 });
      path = `/cards/${encodeURIComponent(cardId)}/transactions`;
      method = "GET";
      break;
    case "wallet":
      if (!cardId) return NextResponse.json({ error: "No card yet." }, { status: 400 });
      path = `/cards/${encodeURIComponent(cardId)}/wallet-code`;
      payload = {};
      break;
    case "resetSandbox": {
      if (mode !== "test") {
        return NextResponse.json(
          { error: "Sandbox reset is only available in test mode." },
          { status: 403 },
        );
      }
      path = "/sandbox/reset";
      payload = {};
      break;
    }
    default:
      return NextResponse.json({ error: "Unknown card action." }, { status: 400 });
  }

  if (action === "topup") {
    const amount = Number(body.amount);
    const balance = await apiBalanceUsd(key);
    if (balance !== null && amount * 1.03 > balance) {
      return NextResponse.json(
        {
          error:
            mode === "test"
              ? `Your test balance is $${balance.toFixed(2)}, so a $${amount} top-up (plus 3% fee) is too much. Top up less, or reset the sandbox balance below to get a fresh $1,000 in test funds.`
              : `Your API balance is $${balance.toFixed(2)}, so a $${amount} top-up (plus 3% fee) is too much. Add funds or top up less. Nothing was charged.`,
          code: "INSUFFICIENT_BALANCE",
          mode,
          apiBalanceUsd: balance,
        },
        { status: 402 },
      );
    }
  }

  try {
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        ...(method === "POST" ? { "Idempotency-Key": crypto.randomUUID() } : {}),
      },
      body: method === "POST" ? JSON.stringify(payload ?? {}) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const nested =
        data.error && typeof data.error === "object"
          ? (data.error as Record<string, unknown>)
          : null;
      const firstError = Array.isArray(data.errors) ? data.errors[0] : null;
      const message =
        typeof data.message === "string"
          ? data.message
          : typeof data.error === "string"
            ? data.error
            : typeof data.detail === "string"
              ? data.detail
              : typeof data.title === "string"
                ? data.title
                : nested && typeof nested.message === "string"
                  ? nested.message
                  : typeof firstError === "string"
                    ? firstError
                    : firstError &&
                        typeof firstError === "object" &&
                        typeof (firstError as Record<string, unknown>).message === "string"
                      ? ((firstError as Record<string, unknown>).message as string)
                      : res.status === 409
                        ? "Vibed says this card is not ready for that yet. Activation can take a few minutes after the first top-up."
                        : `Vibed answered ${res.status}. Nothing was charged for a refused request.`;
      return NextResponse.json(
        { error: plainError(res.status, message, mode), code: data.code ?? null, mode },
        { status: res.status },
      );
    }
    if (action === "issue") {
      const issued =
        data.card && typeof data.card === "object"
          ? (data.card as Record<string, unknown>)
          : data;
      await logCardIssued(
        typeof issued.last4 === "string" ? issued.last4 : null,
        typeof issued.status === "string" ? issued.status : "issued",
      );
    }
    return NextResponse.json({ ...data, mode });
  } catch {
    return NextResponse.json(
      { error: "Could not reach Vibed. Check connection and try again." },
      { status: 502 },
    );
  }
}
