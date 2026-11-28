// "Ledrix caught this" — the share card's words, built ONLY from the link's query params (owner 2026-11-28, mockup board
// 9). Pure: no I/O, no imports, nothing stored — app/c/page.tsx (the page + its Open Graph tags) and app/c/og (the
// preview image) both call caughtCard, and scripts/verify-home-gifts.mjs runs it directly.
//
//   /c?k=freeze|water|heat|offline|hub &r=<room ≤40> &v=<value> &u=°F|% &lo=<usual low> &hi=<usual high> &t=<"2:14 am"> &d=<what they did ≤80>
//
// Every param is cleaned and capped: r and d keep letters, spaces and . , ' - only (no digits, $, @ or symbols — so no
// address, dollar amount or email can be put on the card); v / lo / hi are numbers of at most 4 digits; u is °F or %;
// t is a clock time. An unknown kind reads "Ledrix caught something at home". The card never carries a name or address.

export const CAUGHT_KINDS = ['freeze', 'water', 'heat', 'offline', 'hub'] as const;
export type CaughtKind = (typeof CAUGHT_KINDS)[number];
export const ROOM_MAX = 40, DID_MAX = 80;

type Raw = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => String(Array.isArray(v) ? v[0] ?? '' : v ?? '').slice(0, 200);

/** Letters (any language), spaces and . , ' - — nothing else; whitespace squashed; capped. */
export function cleanWords(raw: string, max: number): string {
  return raw.normalize('NFC').replace(/[^\p{L}\s.,'’\-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, max).trim();
}
/** A plain number, at most 4 digits and one decimal place, optionally negative. */
export function cleanNum(raw: string): string | null {
  const s = raw.trim();
  return /^-?\d{1,4}(\.\d)?$/.test(s) ? String(Number(s)) : null;
}
/** "2:14 am", "14:05", "2 pm". */
export function cleanTime(raw: string): string | null {
  const s = raw.trim().toLowerCase().replace(/\s+/g, ' ').replace(/\b([ap])\.?m\.?$/, '$1m');
  return /^([01]?\d|2[0-3])(:[0-5]\d)?( ?[ap]m)?$/.test(s) && s.length <= 8 ? s : null;
}

export type CaughtCard = { kind: CaughtKind | null; title: string; line: string; query: string };

export function caughtCard(sp: Raw): CaughtCard {
  const k = one(sp.k).trim().toLowerCase();
  const kind = (CAUGHT_KINDS as readonly string[]).includes(k) ? (k as CaughtKind) : null;
  const room = cleanWords(one(sp.r), ROOM_MAX).toLowerCase() || 'house';
  const v = cleanNum(one(sp.v)), lo = cleanNum(one(sp.lo)), hi = cleanNum(one(sp.hi));
  const uRaw = one(sp.u).trim().toUpperCase();
  const u = uRaw === '%' ? '%' : uRaw === '°F' || uRaw === 'F' || uRaw === '°' ? '°F' : null;
  const t = cleanTime(one(sp.t));
  const d = cleanWords(one(sp.d), DID_MAX);

  const what = kind === 'freeze' ? `caught a freeze in our ${room}`
    : kind === 'water' ? `caught likely water in our ${room}`
    : kind === 'heat' ? `caught our ${room} overheating`
    : kind === 'offline' ? `caught a sensor going quiet in our ${room}`
    : kind === 'hub' ? 'caught our hub going quiet'
    : 'caught something at home';
  const title = `Ledrix ${what}${t ? ` at ${t}` : ''}`;

  const mark = u === '%' ? '%' : '°';          // the mockup reads "34°" — °F shown as a plain degree
  const parts: string[] = [];
  if (v != null && lo != null && hi != null) parts.push(`${v}${mark}, when it’s usually ${lo}–${hi}${mark}.`);
  else if (v != null) parts.push(`It read ${v}${mark}.`);
  if (d) parts.push(/[.!?]$/.test(d) ? d : `${d}.`);
  const line = parts.join(' ') || 'Ledrix Home watches your house and tells you first.';

  // The cleaned params only, for the preview image's URL — never the raw ones.
  const q = new URLSearchParams();
  if (kind) q.set('k', kind);
  if (one(sp.r) && room !== 'house') q.set('r', room);
  if (v != null) q.set('v', v);
  if (u) q.set('u', u);
  if (lo != null) q.set('lo', lo);
  if (hi != null) q.set('hi', hi);
  if (t) q.set('t', t);
  if (d) q.set('d', d);
  return { kind, title, line, query: q.toString() };
}
