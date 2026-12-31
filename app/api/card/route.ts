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

export async function GET() {
  const mode = keyMode();
  return NextResponse.json({ connected: mode !== null, mode });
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
  | "wallet";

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
    default:
      return NextResponse.json({ error: "Unknown card action." }, { status: 400 });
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
      return NextResponse.json({ error: message, code: data.code ?? null, mode }, { status: res.status });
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
