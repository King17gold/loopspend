// Shared campaign rules. Safe for browser code: no secrets here.
// This is a sandbox test-balance campaign, not real money.
export const CAMPAIGN_AMOUNT = 10;
export const CAMPAIGN_MAX_SPOTS = 20;
export const CAMPAIGN_SENDER = "@Jamesbuilds01";
// Extended to end of 7 Jan 2027 in Africa/Lagos (UTC+1) = 22:59:59 UTC.
export const CAMPAIGN_EXPIRY_ISO = "2027-01-07T22:59:59.000Z";
export const CAMPAIGN_EXPIRY_LABEL = "7 Jan 2027, 11:59pm Lagos time";

export function campaignClosed(now = new Date()): boolean {
  return now.getTime() > new Date(CAMPAIGN_EXPIRY_ISO).getTime();
}

export function normalizeHandle(raw: string): string {
  const clean = raw.trim().replace(/^@+/, "").replace(/\s+/g, "");
  return clean ? `@${clean}` : "";
}

export function handleKey(raw: string): string {
  return normalizeHandle(raw).toLowerCase();
}
