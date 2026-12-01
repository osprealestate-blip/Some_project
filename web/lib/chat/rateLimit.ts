/** A small in-memory limiter: per visitor key and one global daily budget. Resets when the server restarts, which is fine for a
 *  single-process deployment (the VPS). Nothing about the visitor is stored except a short-lived counter. */
export type Limit = { perMinute: number; perDay: number };
const buckets = new Map<string, { minute: number[]; day: number[] }>();

export function allow(key: string, limit: Limit, now = Date.now()): { ok: boolean; retryAfterSec: number } {
  const b = buckets.get(key) ?? { minute: [], day: [] };
  b.minute = b.minute.filter((t) => now - t < 60_000);
  b.day = b.day.filter((t) => now - t < 86_400_000);
  if (b.minute.length >= limit.perMinute) return { ok: false, retryAfterSec: Math.ceil((60_000 - (now - b.minute[0])) / 1000) };
  if (b.day.length >= limit.perDay) return { ok: false, retryAfterSec: Math.ceil((86_400_000 - (now - b.day[0])) / 1000) };
  b.minute.push(now);
  b.day.push(now);
  buckets.set(key, b);
  if (buckets.size > 5000) for (const [k, v] of buckets) if (!v.day.some((t) => now - t < 86_400_000)) buckets.delete(k);
  return { ok: true, retryAfterSec: 0 };
}

export function resetLimits() {
  buckets.clear();
}
