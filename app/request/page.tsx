"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import RequestCreator from "@/components/RequestCreator";

function RequestInner() {
  const search = useSearchParams();
  const campaign = search.get("campaign") === "1";
  return (
    <div>
      <p className="eyebrow">Request payment</p>
      <h1 className="page-title">
        {campaign ? "$10 test campaign" : "Ask to get paid"}
      </h1>
      <p className="page-sub">
        {campaign
          ? "New Year campaign, ends 7 Jan 2027. Create your request link, comment it below the post, and get funded in test mode."
          : "Create a request link. The sender opens it, funds you in test mode, then you claim."}
      </p>
      <div className="row" style={{ marginBottom: 4 }}>
        <Link
          href="/request"
          className={`btn btn-sm ${campaign ? "btn-ghost" : "btn-dark"}`}
        >
          General request
        </Link>
        <Link
          href="/campaign"
          className={`btn btn-sm ${campaign ? "btn-dark" : "btn-ghost"}`}
        >
          $10 campaign
        </Link>
      </div>
      <RequestCreator mode={campaign ? "campaign" : "request"} />
    </div>
  );
}

export default function RequestPage() {
  return (
    <Suspense fallback={<p className="page-sub">Loading…</p>}>
      <RequestInner />
    </Suspense>
  );
}
