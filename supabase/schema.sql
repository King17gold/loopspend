-- LoopSpend global records schema.
-- Run this once in the Supabase SQL editor for the LoopSpend project.
-- All access goes through LoopSpend server routes using the service role key.
-- Row level security is on with no public policies, so the anon and
-- authenticated roles can read and write nothing. The service role bypasses
-- RLS and is only ever used on the server.

create extension if not exists pgcrypto;

create table if not exists public.payouts (
  id uuid primary key default gen_random_uuid(),
  sender_name text,
  recipient_name text not null,
  amount_usdc numeric(14, 2) not null check (amount_usdc > 0 and amount_usdc <= 100000),
  note text,
  -- payout: sender creates a claim link. request/campaign: creator asks
  -- first, sender funds (records test-balance intent), creator claims.
  kind text not null default 'payout' check (kind in ('payout', 'request', 'campaign')),
  status text not null default 'sent'
    check (status in ('sent', 'requested', 'funded', 'claimed')),
  created_at timestamptz not null default now(),
  funded_at timestamptz,
  expires_at timestamptz,
  claimed_at timestamptz,
  claimer_name text,
  claimer_email text,
  claimer_phone text,
  claimer_wallet text,
  check (
    (status in ('sent', 'requested') and claimed_at is null)
    or (status = 'funded' and funded_at is not null and claimed_at is null)
    or (status = 'claimed' and claimed_at is not null)
  )
);

create table if not exists public.scans (
  id uuid primary key default gen_random_uuid(),
  contract_address text not null,
  score integer not null check (score >= 0 and score <= 100),
  verdict text not null,
  created_at timestamptz not null default now()
);

-- One row per virtual card issued through Vibed. Last 4 digits and status
-- only, never a full card number or any secret.
create table if not exists public.cards_issued (
  id uuid primary key default gen_random_uuid(),
  last4 text check (last4 is null or last4 ~ '^[0-9]{4}$'),
  status text not null default 'issued',
  created_at timestamptz not null default now()
);

create index if not exists payouts_created_at_idx
  on public.payouts (created_at desc);
create index if not exists payouts_status_idx
  on public.payouts (status);
create index if not exists payouts_kind_idx
  on public.payouts (kind, created_at desc);
-- Campaign: one request per handle, enforced by the database.
create unique index if not exists payouts_campaign_handle_unique
  on public.payouts (lower(recipient_name))
  where kind = 'campaign';
create index if not exists payouts_claimer_email_idx
  on public.payouts (lower(claimer_email))
  where status = 'claimed';
create index if not exists scans_created_at_idx
  on public.scans (created_at desc);
create index if not exists cards_issued_created_at_idx
  on public.cards_issued (created_at desc);

alter table public.payouts enable row level security;
alter table public.scans enable row level security;
alter table public.cards_issued enable row level security;

-- No policies on purpose: public roles get nothing.
revoke all on public.payouts from anon, authenticated;
revoke all on public.scans from anon, authenticated;
revoke all on public.cards_issued from anon, authenticated;

-- Migration for a payouts table created before request/campaign mode:
-- alter table public.payouts
--   add column if not exists kind text not null default 'payout',
--   add column if not exists funded_at timestamptz,
--   add column if not exists expires_at timestamptz;
-- Then drop the old status/timing check constraints (names vary) and add:
-- alter table public.payouts
--   add constraint payouts_kind_check check (kind in ('payout','request','campaign')),
--   add constraint payouts_status_check
--     check (status in ('sent','requested','funded','claimed'));
-- create unique index if not exists payouts_campaign_handle_unique
--   on public.payouts (lower(recipient_name)) where kind = 'campaign';
