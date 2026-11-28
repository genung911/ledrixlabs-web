// /api/home/gifts — the signed-in Ledrix Home user's gift link (owner 2026-11-28, "Give 3 months free", 5 gifts a
// calendar year; SQL #167; rules in lib/billing/giftModel.ts).
//
//   GET   Authorization: Bearer <the person's access token>
//     →   { code: string, url: string, left: number, given: [{ name: string, status: 'subscribed' | 'using' | 'not_opened' }] }
//   The link is made on the first call (one per person, ever). url = https://www.ledrixlabs.com/g/<code>. left = 5 − the
//   gifts created since Jan 1 this year in Boise (America/Boise). given = every gift, newest first: name is the
//   recipient's FIRST name only (their homeowner profile name, else the start of their email before @, capitalised) —
//   the recipient's email is never sent to the giver. status: 'subscribed' = they have a live home subscription; 'using' =
//   they signed in and their 90 days are still running; else 'not_opened'.
//   401 not signed in · 503 not set up.
import { NextRequest, NextResponse } from 'next/server';
import { admin, fail } from '@/lib/billing/server';
import { homeCaller, isLive } from '@/lib/billing/home';
import { ensureGiftLink, giftsBy, giftsConfigured, giftsLeftFor } from '@/lib/billing/gifts';
import { firstName, giftStatus } from '@/lib/billing/giftModel';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const GIFT_SITE = 'https://www.ledrixlabs.com';

export async function GET(req: NextRequest) {
  const who = await homeCaller(req); if (who instanceof NextResponse) return who;
  if (!giftsConfigured()) return fail('Not set up.', 503);
  try {
    const link = await ensureGiftLink(who.userId, who.email);
    const [left, gifts] = await Promise.all([giftsLeftFor(who.userId), giftsBy(who.userId)]);
    const users = [...new Set(gifts.map(g => g.recipient_user).filter((u): u is string => !!u))];
    const names = new Map<string, string | null>(), subscribed = new Set<string>();
    if (users.length) {
      const db = admin();
      const [{ data: profs }, { data: subs }] = await Promise.all([
        db.from('homeowner_profiles').select('id, full_name').in('id', users),
        db.from('home_subscriptions').select('user_id, status').in('user_id', users),
      ]);
      for (const p of (profs as { id: string; full_name: string | null }[] | null) ?? []) names.set(p.id, p.full_name);
      for (const s of (subs as { user_id: string; status: string }[] | null) ?? []) if (isLive(s.status)) subscribed.add(s.user_id);
    }
    const now = Date.now();
    // Only { name, status } leave this route — never recipient_email, recipient_user or the gift's id.
    const given = gifts.map(g => ({
      name: firstName(g.recipient_user ? names.get(g.recipient_user) ?? null : null, g.recipient_email),
      status: giftStatus({ subscribed: !!g.recipient_user && subscribed.has(g.recipient_user), opened: !!g.recipient_user, freeUntil: g.free_until, nowMs: now }),
    }));
    return NextResponse.json({ code: link.code, url: `${GIFT_SITE}/g/${link.code}`, left, given }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('home gifts', e instanceof Error ? e.message : e);
    return fail('Could not read your gifts.', 500);
  }
}
