# LoopSpend

Get paid on Solana. Check before you trade. Spend anywhere.

LoopSpend is a Vibed Hackathon entry for creators and freelancers:

1. **Get paid** — a campaign owner creates a payout claim link, or a
   creator creates a reverse payment request link (`/request`) and the
   sender funds it. The creator claims and joins Solana. Claiming records
   the payout and the creator's details; no real USDC moves yet. The app
   never fakes a transfer.
   - **$10 test campaign** (`/campaign`): New Year campaign, 20 mutuals,
     one request per handle, sender @Jamesbuilds01, extended to end
     7 Jan 2027 11:59pm Africa/Lagos. This is sandbox test balance, not real money.
     Selected mutuals are funded in test mode and try the virtual card
     flow. Request status runs requested → funded → claimed; funding
     records test-mode intent only.
2. **Check token** — paste a Solana contract address for a live bundle-pattern
   scan (RugCheck holder data + DexScreener market data): bundle score 0–100,
   top wallet %, creator %, pool %, top 10 %, insider wallets, labelled top
   holders, plain verdict.
   - **Trading terminal** (`/terminal`): search by name or symbol or paste a
     contract address, live price, 24h change, market cap, liquidity and
     DexScreener chart, bundle verdict shown before any trade link, watchlist
     saved on the device, trade links out to Jupiter (signed in the user's own
     Solana wallet) and Vibed. The card does not fund trades and LoopSpend
     never holds user funds. Profit sweep section shows the 3% card top-up
     fee before linking to the card page.
3. **Spend** — a virtual card through the Vibed Cards API: issue, top up,
   balance, freeze/unfreeze, transactions, verification codes, reveal details,
   Apple Pay / Google Pay link. All calls go through server routes; the API
   key never reaches the browser.

Primary track: Bring users to Solana. Secondary: Cards, Social trading,
Community choice.

Live: https://loopspend.vercel.app

## Status

- Vibed Cards API sandbox tested end to end: issue, $10 test top-up,
  balance, transactions, freeze/unfreeze, verification codes, wallet link
  and reveal all passed with a test key. Test funds only, no real money.
- Bundle scan and trading terminal are real, using live RugCheck and
  DexScreener data. Trades execute in the user wallet on Jupiter; no
  in-app trade execution or custody yet.
- Payout claim links and reverse request links record the payout/request
  and the creator's details. Funding a request records sandbox test-balance
  intent only. No real USDC moves yet.
- Global records are live: Supabase is connected on the production
  deployment, so payouts, requests, campaign spots, scans, cards issued
  and proof numbers are the same on every device. Verified live on
  31 Dec 2026 with a labelled test request (create, fund, claim, proof
  counts moving globally, campaign spots untouched).
- No token has been launched.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Vibed key setup

1. Create a free account at vibed.cards/developers.
2. Create a **test key** (`vbd_test_...`) in the dashboard.
3. Copy `.env.example` to `.env.local` and set `VIBED_API_KEY` there, or set
   it in your host's environment variables. Never commit a real key.
4. Optionally set `VIBED_WEBHOOK_SECRET` and point the Vibed webhook URL to
   `/api/webhook`. Signatures are verified as hex HMAC-SHA256 of the raw body.

Without a key, the card page says so plainly and shows no fake card. With a
test key, test funds are labelled as test mode in the UI. A live card costs
$20.10 plus the first top-up (minimum $10, 3% top-up fee).

## Data

Records are global when Supabase is connected on the server: payouts,
claims, token scans and cards issued live in Postgres, claim links carry
only the payout id, claimed status syncs back to the sender, and the proof
page shows the same masked numbers on every device. Without Supabase env
vars the app falls back to browser local storage on the device and labels
records that way. Proof counters count only real records and start at zero.

### Supabase setup

1. Create a free project at supabase.com.
2. Open the SQL editor and run `supabase/schema.sql` once. It creates the
   `payouts`, `scans` and `cards_issued` tables with row level security on
   and no public policies, so only the server can read or write.
3. In Project Settings, copy the project URL and the `service_role` key.
4. Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in the host's
   environment variables (Production and Preview), then redeploy. The
   service role key is server-only: never commit it or paste it in chat.

## Stack

Next.js (App Router), React, TypeScript, Supabase Postgres over REST from
server routes only.

## Licence

MIT.
