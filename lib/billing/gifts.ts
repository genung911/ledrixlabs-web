// Ledrix Home gifts — SERVER ONLY (owner 2026-11-28, "Give 3 months free"; SQL #167, ledrix-app
// supabase_home_gifts.sql). Imported by /api/home/gifts, /api/home/gifts/redeem, /api/home/subscription, the home
// checkout and the /g/[code] server page — never by browser code. home_gift_links and home_gifts are written ONLY here,
// with the service role; a giver can read their own link and their own gifts without recipient_email (column grants).
// The rules are in ./giftModel.
import { randomInt } from 'node:crypto';
import { admin } from './server';
import { cleanEmail, firstName, giftYearStart, giftsLeft, makeGiftCode } from './giftModel';

/** Gifts need only the database's service role — not Stripe (a gift has no card). Pages import this, never ./server. */
export const giftsConfigured = () => !!(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '') && !!(process.env.SUPABASE_SERVICE_ROLE_KEY ?? '');

export type GiftLink = { code: string; giver: string; giver_name: string | null };
export type GiftRow = { id: string; code: string; giver: string; recipient_email: string; recipient_user: string | null; created_at: string; free_until: string };

/** The giver's first name, from their homeowner profile, else their email (never stored or shown whole). */
async function giverFirstName(userId: string, email: string | null): Promise<string> {
  const { data } = await admin().from('homeowner_profiles').select('full_name').eq('id', userId).maybeSingle();
  return firstName((data as { full_name?: string | null } | null)?.full_name ?? null, email);
}

/** This person's ONE link — made on first call (a fresh unique code; retried on the rare collision). */
export async function ensureGiftLink(userId: string, email: string | null): Promise<GiftLink> {
  const db = admin();
  const name = await giverFirstName(userId, email);
  const { data: have, error } = await db.from('home_gift_links').select('code, giver, giver_name').eq('giver', userId).maybeSingle();
  if (error) throw new Error(error.message);
  if (have) {
    const link = have as GiftLink;
    if (link.giver_name !== name) { await db.from('home_gift_links').update({ giver_name: name }).eq('code', link.code); link.giver_name = name; }
    return link;
  }
  for (let i = 0; i < 8; i++) {
    const code = makeGiftCode(randomInt);
    const { data, error: e } = await db.from('home_gift_links').insert({ code, giver: userId, giver_name: name }).select('code, giver, giver_name').single();
    if (!e) return data as GiftLink;
    if (e.code !== '23505') throw new Error(e.message);
    // 23505: the code was taken (try another) — or two first calls raced on `giver unique` (read the winner).
    const { data: won } = await db.from('home_gift_links').select('code, giver, giver_name').eq('giver', userId).maybeSingle();
    if (won) return won as GiftLink;
  }
  throw new Error('could not make a gift code');
}

export async function giftLinkByCode(code: string): Promise<GiftLink | null> {
  const { data, error } = await admin().from('home_gift_links').select('code, giver, giver_name').eq('code', code).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as GiftLink | null) ?? null;
}

/** Gifts this giver created since the start of this calendar year (Boise), and so how many are left. */
export async function giftsLeftFor(giver: string, nowMs = Date.now()): Promise<number> {
  const { count, error } = await admin().from('home_gifts').select('id', { count: 'exact', head: true })
    .eq('giver', giver).gte('created_at', new Date(giftYearStart(nowMs)).toISOString());
  if (error) throw new Error(error.message);
  return giftsLeft(count ?? 0);
}

/** Every gift this giver ever gave (newest first) — server side only; the route strips recipient_email before answering. */
export async function giftsBy(giver: string): Promise<GiftRow[]> {
  const { data, error } = await admin().from('home_gifts').select('*').eq('giver', giver).order('created_at', { ascending: false }).limit(200);
  if (error) throw new Error(error.message);
  return (data as GiftRow[] | null) ?? [];
}

/**
 * The end of the signed-in person's gift (ISO), or null — matched by their user id, else by their email; on first sight
 * by email, recipient_user is set (that is what "using" means on the giver's list). Called by /api/home/subscription
 * and the home checkout after the caller was verified.
 */
export async function giftWindowFor(userId: string, email: string | null): Promise<string | null> {
  const db = admin();
  const { data: byUser, error } = await db.from('home_gifts').select('id, free_until').eq('recipient_user', userId).order('free_until', { ascending: false }).limit(1);
  if (error) throw new Error(error.message);
  if (byUser?.length) return (byUser[0] as { free_until: string }).free_until;
  const addr = cleanEmail(email);
  if (!addr) return null;
  const { data: byEmail, error: e } = await db.from('home_gifts').select('id, free_until, recipient_user').eq('recipient_email', addr).maybeSingle();
  if (e) throw new Error(e.message);
  if (!byEmail) return null;
  const g = byEmail as { id: string; free_until: string; recipient_user: string | null };
  if (!g.recipient_user) await db.from('home_gifts').update({ recipient_user: userId }).eq('id', g.id).is('recipient_user', null);
  return g.free_until;
}
