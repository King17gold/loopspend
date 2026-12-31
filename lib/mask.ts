// Masking for the public proof ledger. Full contact details never leave
// the server.

export function maskEmail(email: string | null | undefined): string {
  if (!email) return "";
  const [name, domain] = email.split("@");
  if (!name || !domain) return "***";
  return `${name.slice(0, 1)}***@${domain}`;
}

export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return "";
  const digits = phone.replace(/[^0-9+]/g, "");
  return digits.length > 4 ? `${digits.slice(0, 4)} *** ${digits.slice(-2)}` : "***";
}

export function maskWallet(wallet: string | null | undefined): string {
  if (!wallet) return "";
  return wallet.length > 10 ? `${wallet.slice(0, 4)}…${wallet.slice(-4)}` : "***";
}

export function maskName(name: string | null | undefined): string {
  if (!name) return "";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[1].slice(0, 1)}.`;
}

export function shortAddress(addr: string): string {
  return addr.length > 12 ? `${addr.slice(0, 6)}…${addr.slice(-6)}` : addr;
}
