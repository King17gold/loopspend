// Basic in-memory rate limit per server instance. It slows down casual
// abuse of the public record routes; it is not a hard security boundary.

const buckets = new Map<string, number[]>();

export function rateLimited(
  req: Request,
  bucket: string,
  limit: number,
  windowMs = 60_000,
): boolean {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) {
    buckets.set(key, hits);
    return true;
  }
  hits.push(now);
  buckets.set(key, hits);
  if (buckets.size > 5000) buckets.clear();
  return false;
}
