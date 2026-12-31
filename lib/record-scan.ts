import { sb, supabaseConfigured } from "@/lib/supabase";

// Records one finished token scan in global records. Returns false when
// shared storage is not connected or the write fails, so the UI can count
// the scan on-device instead. Never throws into the scan response.
export async function recordScan(
  contractAddress: string,
  score: number,
  verdict: string,
): Promise<boolean> {
  if (!supabaseConfigured()) return false;
  try {
    await sb("scans", {
      method: "POST",
      prefer: "return=minimal",
      body: {
        contract_address: contractAddress,
        score: Math.max(0, Math.min(100, Math.round(score))),
        verdict: verdict.slice(0, 80),
      },
    });
    return true;
  } catch {
    return false;
  }
}

// Ready for the card issue route to call after a successful Vibed issue.
// Logs last 4 digits and status only. Not wired yet: the card route is
// owned by the parallel sandbox test work.
export async function logCardIssued(
  last4: string | null,
  status = "issued",
): Promise<boolean> {
  if (!supabaseConfigured()) return false;
  try {
    await sb("cards_issued", {
      method: "POST",
      prefer: "return=minimal",
      body: {
        last4: last4 && /^[0-9]{4}$/.test(last4) ? last4 : null,
        status: status.slice(0, 40),
      },
    });
    return true;
  } catch {
    return false;
  }
}
