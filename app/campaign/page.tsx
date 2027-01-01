import RequestCreator from "@/components/RequestCreator";
import {
  CAMPAIGN_EXPIRY_LABEL,
  CAMPAIGN_MAX_SPOTS,
  CAMPAIGN_SENDER,
} from "@/lib/campaign";

export default function CampaignPage() {
  return (
    <div>
      <p className="eyebrow">New Year campaign · Test mode</p>
      <h1 className="page-title">$10 test balance for 20 mutuals</h1>
      <p className="page-sub">
        {CAMPAIGN_SENDER} is testing LoopSpend with mutuals. Create your
        request link, comment it below the post, and selected mutuals get
        funded in sandbox test mode to try the virtual card flow. This is
        test balance, not real money.
      </p>
      <section className="card" style={{ marginTop: 4 }}>
        <div className="ledger">
          <span className="k">Amount</span>
          <span className="v">$10 test balance</span>
        </div>
        <div className="ledger">
          <span className="k">Spots</span>
          <span className="v">{CAMPAIGN_MAX_SPOTS} mutuals, one per handle</span>
        </div>
        <div className="ledger">
          <span className="k">Sender</span>
          <span className="v">{CAMPAIGN_SENDER}</span>
        </div>
        <div className="ledger">
          <span className="k">Ends</span>
          <span className="v">{CAMPAIGN_EXPIRY_LABEL}</span>
        </div>
        <div className="ledger">
          <span className="k">How</span>
          <span className="v">Create link, comment below</span>
        </div>
      </section>
      <RequestCreator mode="campaign" />
    </div>
  );
}
