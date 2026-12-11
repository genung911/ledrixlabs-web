// ─── standards watch — the monthly check of what Ledrix's Operated library cites (owner 2026-12-10: "We should be checking
//     this on a regular basis to ensure they are up to date. When a change is found, notify me, then I approve a
//     notification for all owners"; mockup EBFUwodFDB9AbxuY1mzQXs#artboard-StandardsWatch "Approved"; #178) ───────────────
// SERVER ONLY (service role). For each standard: read its public source, reduce it to what matters, compare with the last
// check, and record the result in standard_checks. A change is never applied here — it emails the Ledrix admin, who decides
// on /app/admin/standards. Nothing reaches companies until the admin approves.
//   · InterNACHI: the SOP page itself. What matters: its "revised <Month Year>" line, and whether every quote the published
//     version cites is still on the page word for word (a missing quote is a change).
//   · ASHI: its SOP lives in PDFs. What matters: the SOP PDFs linked from ASHI's standards pages and the effective dates they
//     announce. A new PDF or date is a change (that is how ASHI 2027 was found, 2026-12-10).
// The first check of a standard records a baseline and reports no change.
import { createHash } from 'node:crypto';

const SUPA_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const svc = () => ({ apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, 'Content-Type': 'application/json' });

export const SOURCES: Record<string, { label: string; urls: string[] }> = {
  internachi_sop: { label: 'InterNACHI', urls: ['https://www.nachi.org/sop.htm'] },
  ashi_sop: { label: 'ASHI', urls: ['https://www.homeinspector.org/proposed-ashi-standards-of-practice-public-changes/', 'https://www.homeinspector.org/resources/standard-of-practice/'] },
};

type Entry = { items: string[]; ref: string; quote: string };
export type Change = { ref: string; before?: string; after?: string; note: string; items?: string[] };
export type CheckResult = { standard: string; changed: boolean; changes: Change[]; hash: string; url: string; error?: string };

const norm = (s: string) => s.replace(/’/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim().toLowerCase();
function textOf(html: string): string {
  return html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#8217;|&rsquo;/g, "'").replace(/&#8220;|&#8221;|&ldquo;|&rdquo;/g, '"')
    .replace(/\s+/g, ' ');
}
const sha = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');

async function rest(path: string, init?: RequestInit) {
  const r = await fetch(`${SUPA_URL}/rest/v1/${path}`, { ...init, headers: { ...svc(), ...(init?.headers ?? {}) }, cache: 'no-store' });
  if (!r.ok) throw new Error(`${path.split('?')[0]}: ${r.status}`);
  return r.status === 204 ? null : r.json();
}

async function fetchPage(url: string): Promise<string> {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; LedrixStandardsCheck/1.0)' }, cache: 'no-store' });
  if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  return r.text();
}

/** One standard, read and compared. Never throws: a failure is recorded on the check as `error`. */
export async function checkStandard(standard: string, published: { version: string; entries: Entry[] } | null, lastHash: string | null): Promise<CheckResult> {
  const src = SOURCES[standard];
  const url = src.urls[0];
  try {
    const changes: Change[] = [];
    let marker = '';
    if (standard === 'internachi_sop') {
      const html = await fetchPage(url);
      const text = norm(textOf(html));
      const revised = /revised ([a-z]+ \d{4})/.exec(text)?.[1] ?? 'unknown';
      marker = `revised:${revised}`;
      for (const e of published?.entries ?? []) {
        if (!text.includes(norm(e.quote))) {
          changes.push({ ref: e.ref, before: e.quote, note: 'This quote is no longer on the page word for word.', items: e.items });
          marker += `|missing:${e.ref}`;
        }
      }
      if (lastHash && sha(marker) !== lastHash && !changes.length) changes.push({ ref: '', note: `The page now says "revised ${revised}".` });
    } else {
      const found = new Set<string>();
      for (const u of src.urls) {
        const html = await fetchPage(u);
        for (const m of html.matchAll(/href="([^"]+\.pdf)"/gi)) if (/sop|standard/i.test(m[1]) && !/deck|pool|radon|predrywall/i.test(m[1])) found.add(m[1]);
        for (const m of textOf(html).matchAll(/effective (?:date )?([A-Z][a-z]+ \d{1,2}, \d{4})/g)) found.add(`effective ${m[1]}`);
      }
      marker = [...found].sort().join('|');
      if (lastHash && sha(marker) !== lastHash) {
        changes.push({ ref: '', note: `ASHI's standards pages changed: ${[...found].filter(x => !x.startsWith('effective')).map(x => x.split('/').pop()).join(', ') || 'no SOP PDF listed'}${[...found].some(x => x.startsWith('effective')) ? ` · ${[...found].filter(x => x.startsWith('effective')).join(', ')}` : ''}. Published: ${published?.version ?? 'none'}.` });
      }
    }
    const hash = sha(marker);
    return { standard, changed: !!lastHash && changes.length > 0, changes, hash, url };
  } catch (e) {
    return { standard, changed: false, changes: [], hash: lastHash ?? 'error', url, error: String((e as Error).message ?? e).slice(0, 480) };
  }
}

/** The monthly run: every standard checked and recorded; returns what changed. */
export async function runStandardsCheck(): Promise<CheckResult[]> {
  if (!SUPA_URL || !SERVICE) throw new Error('not configured');
  const pub = await rest('operate_library_versions?status=eq.published&select=standard,version,entries') as Array<{ standard: string; version: string; entries: Entry[] }>;
  const out: CheckResult[] = [];
  for (const standard of Object.keys(SOURCES)) {
    const last = await rest(`standard_checks?standard=eq.${standard}&error=is.null&select=content_hash&order=checked_at.desc&limit=1`) as Array<{ content_hash: string }>;
    const r = await checkStandard(standard, pub.find(p => p.standard === standard) ?? null, last[0]?.content_hash ?? null);
    await rest('standard_checks', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({
      standard, source_url: r.url, content_hash: r.hash, changed: r.changed, changes: r.changes.length ? r.changes : null, ...(r.error ? { error: r.error } : {}),
    }) });
    out.push(r);
  }
  const changed = out.filter(r => r.changed || r.error);
  if (changed.length) await emailAdmins(changed);
  return out;
}

const SITE = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://ledrixlabs.com').replace(/\/+$/, '');
/** Email the Ledrix admins (the people in ledrix_admins) that a check needs them. */
async function emailAdmins(results: CheckResult[]) {
  const key = process.env.RESEND_API_KEY, from = process.env.DEMO_FROM_EMAIL;
  if (!key || !from) return;
  const admins = await rest('ledrix_admins?select=user_id') as Array<{ user_id: string }>;
  const to: string[] = [];
  for (const a of admins) {
    const r = await fetch(`${SUPA_URL}/auth/v1/admin/users/${a.user_id}`, { headers: svc(), cache: 'no-store' });
    const u = r.ok ? await r.json() as { email?: string } : null;
    if (u?.email) to.push(u.email);
  }
  if (!to.length) return;
  const lines = results.map(r => `${SOURCES[r.standard].label}: ${r.error ? `could not be checked (${r.error})` : r.changes.map(c => `${c.ref ? `${c.ref} — ` : ''}${c.note}`).join('; ')}`);
  await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to, subject: 'Ledrix: a standard needs your review',
      text: `The monthly standards check found something:\n\n${lines.join('\n')}\n\nReview it: ${SITE}/app/admin/standards\nNothing reaches companies until you approve.` }),
  }).catch(() => {});
}
