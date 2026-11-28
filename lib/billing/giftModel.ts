// Ledrix Home gifts — the pure rules (owner 2026-11-28, mockup boards 8–11 "approved": "Give 3 months free", 5 gifts a
// year). No I/O and no imports: lib/billing/gifts.ts, /api/home/gifts, /api/home/gifts/redeem and /g/[code] call these,
// and scripts/verify-home-gifts.mjs runs them directly.
//
//   Every Ledrix Home user has ONE personal link, https://www.ledrixlabs.com/g/<code>. A gift = one recipient (by email)
//   getting Ledrix Home Intelligence free for 90 days, no card. A giver gives at most 5 a CALENDAR YEAR — the year as
//   it is in Boise (America/Denver time: Jan 1 is always MST, UTC−7, so the year starts at 07:00 UTC on Jan 1). One
//   gift per person EVER (home_gifts unique(recipient_email)), never to yourself.
//
//   Referral reward (NOT built — pods are not for sale yet): home_gifts.giver is kept on every gift so "how many of my
//   gifts subscribed" is one count (gifts by giver whose recipient_user has a live home_subscriptions row).

export const GIFTS_PER_YEAR = 5;
export const GIFT_DAYS = 90;
/** Unambiguous: no 0/O, 1/I/L. */
export const GIFT_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const GIFT_CODE_LENGTH = 6;
const DAY_MS = 24 * 3600 * 1000;

/** A new code from a random source (randomInt(n) → 0..n-1; the server passes node:crypto randomInt). */
export function makeGiftCode(randomInt: (n: number) => number): string {
  let s = '';
  for (let i = 0; i < GIFT_CODE_LENGTH; i++) s += GIFT_ALPHABET[randomInt(GIFT_ALPHABET.length)];
  return s;
}

/** A code from a URL or a form: upper-cased; 5–6 characters of the alphabet, else null. */
export function cleanGiftCode(raw: unknown): string | null {
  const s = String(raw ?? '').trim().toUpperCase();
  if (s.length < 5 || s.length > 6) return null;
  for (const ch of s) if (!GIFT_ALPHABET.includes(ch)) return null;
  return s;
}

/** An email from a form: trimmed, lower-cased, a plausible address of at most 254 characters, else null. */
export function cleanEmail(raw: unknown): string | null {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s || s.length > 254 || !/^[^\s@,;<>()"]+@[^\s@,;<>()"]+\.[^\s@,;<>()"]+$/.test(s)) return null;
  return s;
}

/** The instant (ms) the current calendar year began in Boise (Jan 1 00:00 MST = 07:00 UTC). */
export function giftYearStart(nowMs: number): number {
  const year = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Boise', year: 'numeric' }).format(new Date(nowMs)));
  return Date.UTC(year, 0, 1, 7, 0, 0);
}

/** Gifts left this year from how many the giver created since giftYearStart. Never below 0. */
export const giftsLeft = (givenThisYear: number) => Math.max(0, GIFTS_PER_YEAR - Math.max(0, givenThisYear | 0));

/** When a gift redeemed now ends (ISO). */
export const giftFreeUntil = (nowMs: number) => new Date(nowMs + GIFT_DAYS * DAY_MS).toISOString();

/** Why a redemption is refused (a message for the page), or null to go ahead. Order: self, already gifted, none left. */
export function redeemRefusal(p: { email: string; giverEmail: string | null; alreadyGifted: boolean; left: number }): string | null {
  if (p.giverEmail && p.email === p.giverEmail.trim().toLowerCase()) return 'This is your own gift link — send it to someone else.';
  if (p.alreadyGifted) return 'That email already has a Ledrix Home gift.';
  if (p.left <= 0) return 'This year’s gifts from this link have all been given.';
  return null;
}

/**
 * A first name to show the giver — never the email. A profile/display name's first word; else the start of the
 * email's local part up to the first non-letter ("kelly.smith7@…" → "Kelly"); else "Someone".
 */
export function firstName(fullName: string | null | undefined, email: string | null | undefined): string {
  const word = String(fullName ?? '').trim().split(/\s+/)[0] ?? '';
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  if (word) return cap(word.slice(0, 30));
  const local = String(email ?? '').split('@')[0] ?? '';
  const m = local.match(/^[A-Za-z]+/);
  return m ? cap(m[0].slice(0, 30)) : 'Someone';
}

export type GiftStatus = 'subscribed' | 'using' | 'not_opened';
/** subscribed = a live home subscription; using = signed in and the 90 days still running; else not_opened. */
export function giftStatus(p: { subscribed: boolean; opened: boolean; freeUntil: string | null; nowMs: number }): GiftStatus {
  if (p.subscribed) return 'subscribed';
  const end = p.freeUntil ? Date.parse(p.freeUntil) : NaN;
  if (p.opened && Number.isFinite(end) && end > p.nowMs) return 'using';
  return 'not_opened';
}
