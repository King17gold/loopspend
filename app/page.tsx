"use client";

import Link from "next/link";
import { useProof } from "@/components/useProof";

export default function Home() {
  const { global, proof } = useProof();
  return (
    <div>
      <section className="hero rise">
        <p className="eyebrow">Creator payouts · Solana</p>
        <h1>
          Get paid. Check the token. <span className="accent">Spend anywhere.</span>
        </h1>
        <p>
          Claim a USDC payout on Solana, check a token for bundle patterns before
          you buy, then spend with a virtual card.
        </p>
        <div className="row">
          <Link href="/send" className="btn btn-primary">Send a payout</Link>
          <Link href="/request" className="btn btn-soft">Request payment</Link>
          <Link href="/terminal" className="btn btn-ghost">Open terminal</Link>
        </div>
      </section>

      <section className="card" style={{ marginTop: 16 }}>
        <div className="spread">
          <div>
            <p className="eyebrow" style={{ marginBottom: 4 }}>New Year campaign · Test mode</p>
            <h2 style={{ margin: 0 }}>$10 test balance for 20 mutuals</h2>
            <p className="muted small" style={{ margin: "6px 0 0" }}>
              Create a request link, comment it below the post, get funded in
              sandbox test mode. Not real money.
            </p>
          </div>
          <Link href="/campaign" className="btn btn-primary btn-sm">Join campaign</Link>
        </div>
      </section>

      <div className="loop-steps rise">
        <Link href="/send" className="loop-step">
          <span className="n">1</span>
          <span>
            <h3>Get paid</h3>
            <p>A campaign owner sends a claim link, or a creator sends a request link. They claim and join Solana.</p>
          </span>
          <span className="go">›</span>
        </Link>
        <Link href="/terminal" className="loop-step">
          <span className="n">2</span>
          <span>
            <h3>Check, then trade</h3>
            <p>Search a memecoin, see price, chart and bundle score, then trade from your wallet.</p>
          </span>
          <span className="go">›</span>
        </Link>
        <Link href="/card" className="loop-step">
          <span className="n">3</span>
          <span>
            <h3>Spend</h3>
            <p>Load a virtual card with USDC. Pay for tools, ads and subscriptions.</p>
          </span>
          <span className="go">›</span>
        </Link>
      </div>

      <section className="card">
        <div className="spread">
          <div>
            <p className="eyebrow" style={{ marginBottom: 4 }}>Real proof</p>
            <h2 style={{ margin: 0 }}>Numbers from real records</h2>
          </div>
          <Link href="/proof" className="btn btn-soft btn-sm">See proof</Link>
        </div>
        <div className="stats stats-4">
          <div className="stat"><div className="big">{proof.usersOnboarded}</div><div className="lab">Users onboarded</div></div>
          <div className="stat"><div className="big">{proof.payoutsClaimed}</div><div className="lab">Payouts claimed</div></div>
          <div className="stat"><div className="big">{proof.scansDone}</div><div className="lab">Tokens checked</div></div>
          <div className="stat"><div className="big">{proof.cardsIssued}</div><div className="lab">Virtual cards</div></div>
        </div>
        <p className="tiny" style={{ margin: "10px 0 0" }}>
          {global
            ? "Live global records. Counts only move when someone uses LoopSpend."
            : "Counts start at zero and only move when someone uses LoopSpend. Showing this device's records until shared storage is connected."}
        </p>
      </section>
    </div>
  );
}
