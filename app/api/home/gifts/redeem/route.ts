// /api/home/gifts/redeem — someone opened a gift link (/g/<code>) and typed their email (owner 2026-11-28, "Give 3
// months free"; SQL #167; rules in lib/billing/giftModel.ts). PUBLIC: no sign-in — the recipient may not have the app
// yet. Rate-limited per IP (lib/rateLimit.ts: in memory, per instance — 10 tries per 10 minutes).
//
//   POST { code, email }   →   { ok: true, freeUntil: string }
//   Refused: 400 bad code / email · 404 no such link · 409 the giver's own email, or an email that already has a gift
//   (one per person, ever) · 409 the giver has 0 left this calendar year · 429 too many tries.
//   The gift: free_until = now + 90 days, no card. If a Ledrix Home account already uses that email (homeowner_profiles),
//   recipient_user is set now; otherwise /api/home/subscription sets it when they first sign in.
//   Race note: two redemptions of one link at the same instant can both see "1 left" (no lock; bounded by the per-IP
//   limit). The one-gift-per-email rule is the database's unique index and cannot be raced.
import { NextRequest, NextResponse } from 'next/server';
import { admin, fail } from '@/lib/billing/server';
import { giftLinkByCode, giftsConfigured, giftsLeftFor } from '@/lib/billing/gifts';
import { cleanEmail, cleanGiftCode, giftFreeUntil, redeemRefusal } from '@/lib/billing/giftModel';
import { allow, clientIp } from '@/lib/rateLimit';

export const runtime = 'nodejs';

const likeExact = (s: string) => s.replace(/[\\%_]/g, c => `\\${c}`);

export async function POST(req: NextRequest) {
  if (!giftsConfigured()) return fail('Not available yet.', 503);
  if (!allow(`gift-redeem:${clientIp(req)}`, 10, 10 * 60 * 1000)) return fail('Too many tries. Wait a few minutes and try again.', 429);
  const body = await req.json().catch(() => ({}));
  const code = cleanGiftCode(body?.code), email = cleanEmail(body?.email);
  if (!code) return fail('That gift link isn’t right.', 400);
  if (!email) return fail('Enter a valid email.', 400);
  try {
    const link = await giftLinkByCode(code);
    if (!link) return fail('We couldn’t find that gift.', 404);
    const db = admin();
    const { data: giver } = await db.auth.admin.getUserById(link.giver);
    const { data: had, error: he } = await db.from('home_gifts').select('id').eq('recipient_email', email).maybeSingle();
    if (he) throw new Error(he.message);
    const why = redeemRefusal({ email, giverEmail: giver?.user?.email ?? null, alreadyGifted: !!had, left: await giftsLeftFor(link.giver) });
    if (why) return fail(why, 409);

    const { data: prof } = await db.from('homeowner_profiles').select('id').ilike('email', likeExact(email)).limit(1);
    const recipientUser = (prof as { id: string }[] | null)?.[0]?.id ?? null;
    if (recipientUser && recipientUser === link.giver) return fail('This is your own gift link — send it to someone else.', 409);
    const freeUntil = giftFreeUntil(Date.now());
    const { error } = await db.from('home_gifts').insert({ code, giver: link.giver, recipient_email: email, recipient_user: recipientUser, free_until: freeUntil });
    if (error?.code === '23505') return fail('That email already has a Ledrix Home gift.', 409);
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true, freeUntil });
  } catch (e) {
    console.error('gift redeem', e instanceof Error ? e.message : e);
    return fail('Could not save the gift. Try again.', 500);
  }
}
