// Ledrix Home Intelligence — the pure rules (owner 2026-11-28: "3 months free after an inspection" and "founders'
// price"). No I/O and no imports: lib/billing/home.ts and the /api/home/* routes call these, and
// scripts/verify-billing.mjs runs them directly.
//
//   Free after an inspection: a home whose report was claimed from an inspection gets Ledrix Home Intelligence free for
//   90 days, no card. The window starts at the EARLIEST home_tenure_reports.claimed_at among the reports claimed into
//   the home's CURRENT tenure, so claiming another report later never renews it; a new owner's tenure is a new tenure
//   and gets its own window. Everyone with access to the home gets it.
//
//   Founders' price: the first 1,000 people to subscribe are founders and pay LEDRIX_HOME_PRICE_ID ($2.99/month); after
//   that new subscribers pay LEDRIX_HOME_STANDARD_PRICE_ID ($4.99). A founder stays a founder (a second home, or coming
//   back after cancelling, is still the founders' price).
//
//   WHEN PRICES RISE (owner rule a, not built): founders always pay 50% of the current standard price — at $4.99 that is
//   $2.50. To raise prices: make the new standard Price in Stripe and a founders' Price at FOUNDER_SHARE of it (rounded
//   to the cent, e.g. $2.50), point LEDRIX_HOME_STANDARD_PRICE_ID and LEDRIX_HOME_PRICE_ID at them, then move every
//   live subscription whose metadata.founder = 'true' (home_subscriptions.founder = true) onto the new founders' Price
//   with subscriptions.update(items: [{ id, price }], proration_behavior: 'none') so it takes effect at each renewal.
//   Existing standard subscribers move to the new standard Price the same way, if the owner wants that.

export const HOME_FREE_DAYS = 90;
export const FOUNDERS_CAP = 1000;
/** Founders pay this share of whatever the standard price is (owner rule a). Documentation for the future raise. */
export const FOUNDER_SHARE = 0.5;

const DAY_MS = 24 * 3600 * 1000;

/**
 * The end of a home's free window (ISO 8601), from the claimed_at of every report claimed into its CURRENT tenure:
 * the earliest claim + 90 days. No claims → no window (null).
 */
export function freeWindowEnd(claimedAts: ReadonlyArray<string | null | undefined>): string | null {
  let first = Infinity;
  for (const c of claimedAts) { const t = c ? Date.parse(c) : NaN; if (Number.isFinite(t) && t < first) first = t; }
  return Number.isFinite(first) ? new Date(first + HOME_FREE_DAYS * DAY_MS).toISOString() : null;
}

export type HomeAccess = { active: boolean; source: 'subscription' | 'inspection' | 'gift' | null; freeUntil: string | null };

/** The later of some free windows' ends (ISO), or null when none is a date. */
export function laterEnd(...ends: ReadonlyArray<string | null | undefined>): string | null {
  let best = -Infinity;
  for (const e of ends) { const t = e ? Date.parse(e) : NaN; if (Number.isFinite(t) && t > best) best = t; }
  return Number.isFinite(best) ? new Date(best).toISOString() : null;
}

/**
 * Is Ledrix Home Intelligence on. Precedence (owner 2026-11-28): a live Stripe subscription (source 'subscription') >
 * the home's free window after an inspection ('inspection') > a gift's 90 days to this person ('gift', lib/billing/
 * giftModel.ts). freeUntil is the LATER of the free windows still running — also when a subscription is the reason (that
 * subscription's billing starts then) — and null once both have passed.
 */
export function homeAccess(p: { subscribed: boolean; windowEnd: string | null; giftEnd?: string | null; nowMs: number }): HomeAccess {
  const running = (iso: string | null | undefined) => { const t = iso ? Date.parse(iso) : NaN; return Number.isFinite(t) && t > p.nowMs ? new Date(t).toISOString() : null; };
  const inspection = running(p.windowEnd), gift = running(p.giftEnd);
  const freeUntil = laterEnd(inspection, gift);
  if (p.subscribed) return { active: true, source: 'subscription', freeUntil };
  if (inspection) return { active: true, source: 'inspection', freeUntil };
  if (gift) return { active: true, source: 'gift', freeUntil };
  return { active: false, source: null, freeUntil: null };
}

/**
 * Which price a new Checkout uses. founderCount = people already marked founder (a few over 1,000 can happen when
 * Checkouts race — accepted, see home.ts foundersTaken). Founders full and no standard price set → null (not available).
 */
export function pickHomePrice(p: { alreadyFounder: boolean; founderCount: number; hasStandard: boolean }): 'founder' | 'standard' | null {
  if (p.alreadyFounder || p.founderCount < FOUNDERS_CAP) return 'founder';
  return p.hasStandard ? 'standard' : null;
}
