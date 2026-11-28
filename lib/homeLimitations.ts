// homeLimitations — what an inspection couldn't check, as the Home Record shows it ("What wasn't inspected"): each condition
// answer recorded as "<reason> (Limitation)", with its item's name. Only the item label and the reason leave the server.
// A COPY of selectLimitations in /api/share/[token]/route.ts (the Home Record), for /api/home/records (Ledrix Home's
// Inspection Recap, h5, 2026-11-28). Copied, not imported: verify-portal-security runs that route file directly, where the
// '@/lib' alias doesn't resolve. verify-home-record-redesign keeps the two function bodies identical.
const SUPA_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

export async function selectLimitations(shareId: string): Promise<{ item: string; reason: string }[]> {
  const url = `${SUPA_URL}/rest/v1/inspection_values?inspection_id=eq.${encodeURIComponent(shareId)}&kind=eq.condition&select=node_key,value&limit=500`;
  const r = await fetch(url, { headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` }, cache: 'no-store' });
  if (!r.ok) return [];
  const rows = await r.json().catch(() => []);
  const out: { item: string; reason: string }[] = [];
  const seen = new Set<string>();
  for (const row of Array.isArray(rows) ? rows : []) {
    const v = row?.value ?? {};
    const vals: unknown[] = Array.isArray(v.values) ? v.values : [];
    for (const x of vals) {
      if (typeof x !== 'string' || !/\(limitation\)\s*$/i.test(x)) continue;
      const item = String(v.label ?? row.node_key ?? '').trim().slice(0, 120);
      const reason = x.replace(/\s*\(limitation\)\s*$/i, '').trim().slice(0, 200);
      const k = `${item}|${reason}`;
      if (!item || !reason || seen.has(k)) continue;
      seen.add(k); out.push({ item, reason });
    }
  }
  return out;
}
