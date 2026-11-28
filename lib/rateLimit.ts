// A simple per-IP limiter for PUBLIC routes (first used by /api/home/gifts/redeem, 2026-11-28). The site had no shared
// per-IP helper (the AI routes cap per signed-in user, in the database). This one is IN MEMORY: each serverless
// instance keeps its own counts and they reset when the instance is recycled — so it slows a script down, it is not a
// hard global limit. The hard rules (5 gifts a year, one gift per email ever) live in the database and the route.
const hits = new Map<string, number[]>();

/** The caller's IP as Vercel reports it (the first x-forwarded-for hop), else 'unknown'. */
export function clientIp(req: Request): string {
  const xf = req.headers.get('x-forwarded-for') ?? '';
  return (xf.split(',')[0] || req.headers.get('x-real-ip') || 'unknown').trim().slice(0, 64);
}

/** true = allowed (and counted); false = more than `max` in the last `windowMs` for this key. */
export function allow(key: string, max: number, windowMs: number, nowMs = Date.now()): boolean {
  const recent = (hits.get(key) ?? []).filter(t => nowMs - t < windowMs);
  if (recent.length >= max) { hits.set(key, recent); return false; }
  recent.push(nowMs); hits.set(key, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some(t => nowMs - t < windowMs)) hits.delete(k);
  return true;
}
