"use client";

import Link from "next/link";
import { useProof } from "@/components/useProof";
import { useStore } from "@/components/useStore";
import { maskEmail, maskName } from "@/lib/mask";
import type { LedgerRow } from "@/lib/records";

export default function Proof() {
  const { global, proof, ledger } = useProof();
  const store = useStore();
  const stats: [number, string][] = [
    [proof.usersOnboarded, "Users onboarded"],
    [proof.payoutsCreated, "Payouts created"],
    [proof.payoutsClaimed, "Payouts claimed"],
    [proof.requestsCreated, "Requests created"],
    [proof.requestsFunded, "Requests funded (test)"],
    [proof.campaignRequests, "Campaign spots taken"],
    [proof.campaignFunded, "Campaign funded (test)"],
    [proof.scansDone, "Tokens checked"],
    [proof.cardsIssued, "Virtual cards issued"],
  ];

  // On-device fallback ledger, masked the same way as the global one.
  const localLedger: LedgerRow[] = store.payouts.slice(0, 10).map((p) => {
    const kind = p.kind ?? "payout";
    let text: string;
    if (p.status === "claimed") {
      text = `${p.amountUsdc} test USDC claimed by ${maskName(p.claimName) || p.creator}${p.claimEmail ? ` · ${maskEmail(p.claimEmail)}` : ""}`;
    } else if (kind === "campaign") {
      text =
        p.status === "funded"
          ? `${p.amountUsdc} test USDC campaign request funded for ${p.creator}`
          : `${p.amountUsdc} test USDC campaign request from ${p.creator}`;
    } else if (kind === "request") {
      text =
        p.status === "funded"
          ? `${p.amountUsdc} test USDC request funded for ${p.creator}`
          : `${p.amountUsdc} test USDC request from ${p.creator}`;
    } else {
      text = `${p.amountUsdc} USDC payout sent to ${p.creator}`;
    }
    return { kind, at: p.claimedAt ?? p.fundedAt ?? p.createdAt, text };
  });
  const rows = global ? ledger : localLedger;

  return (
    <div>
      <p className="eyebrow">Proof</p>
      <h1 className="page-title">Real records only</h1>
      <p className="page-sub">Every number counts a record made in LoopSpend. Nothing seeded.</p>

      <div className="stats">
        {stats.map(([n, label]) => (
          <div key={label} className="stat">
            <div className="big">{n}</div>
            <div className="lab">{label}</div>
          </div>
        ))}
      </div>

      <section className="card">
        <h2>How the loop reconciles</h2>
        <div className="ledger"><span className="k">Payouts created</span><span className="v">{proof.payoutsCreated}</span></div>
        <div className="ledger"><span className="k">Payouts claimed by creators</span><span className="v">{proof.payoutsClaimed}</span></div>
        <div className="ledger"><span className="k">Payment requests created</span><span className="v">{proof.requestsCreated}</span></div>
        <div className="ledger"><span className="k">Requests funded in test mode</span><span className="v">{proof.requestsFunded}</span></div>
        <div className="ledger"><span className="k">Campaign spots taken (of 20)</span><span className="v">{proof.campaignRequests}</span></div>
        <div className="ledger"><span className="k">Campaign spots funded in test mode</span><span className="v">{proof.campaignFunded}</span></div>
        <div className="ledger"><span className="k">Tokens checked with live holder data</span><span className="v">{proof.scansDone}</span></div>
        <div className="ledger"><span className="k">Virtual cards issued through Vibed</span><span className="v">{proof.cardsIssued}</span></div>
        <p className="muted small" style={{ margin: "12px 0 0" }}>
          {global
            ? "Live global records. Every device sees the same numbers. Contact details are masked."
            : "Records are stored on this device for now, so this page shows this device's records until shared storage is connected."}
        </p>
        <div className="row mt">
          <Link href="/send" className="btn btn-primary btn-sm">Send a payout</Link>
          <Link href="/campaign" className="btn btn-soft btn-sm">$10 test campaign</Link>
          <Link href="/check" className="btn btn-ghost btn-sm">Check a token</Link>
        </div>
      </section>

      <section className="card">
        <h2>Recent records</h2>
        {rows.length === 0 ? (
          <div className="empty">
            <div className="t">No records yet</div>
            The first payout, token check or card will show here.
          </div>
        ) : (
          rows.map((r, i) => (
            <div key={`${r.at}-${i}`} className="list-item spread">
              <span>{r.text}</span>
              <span className="muted small">{new Date(r.at).toLocaleDateString()}</span>
            </div>
          ))
        )}
      </section>

      <section className="card">
        <p className="eyebrow" style={{ marginBottom: 4 }}>Vibed Hackathon</p>
        <h2>Built on Vibed white-labels</h2>
        <p className="muted small" style={{ margin: "0 0 12px" }}>
          Cards API and trading terminal, bringing creators onto Solana in one loop.
        </p>
        <a className="btn btn-dark" href="https://vibed.cards/hackathon" target="_blank" rel="noreferrer">
          Vote for LoopSpend
        </a>
      </section>
    </div>
  );
}
