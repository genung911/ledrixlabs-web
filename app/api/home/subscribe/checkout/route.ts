// /api/home/subscribe/checkout — Ledrix Home Intelligence (owner 2026-11-28: paid on the website with Stripe, not Apple
// in-app purchase). A Stripe-hosted Checkout for the one monthly price, LEDRIX_HOME_PRICE_ID, for one home the signed-in
// person holds (has_home_access, as them). Nothing here turns anything on — only the signed billing webhook writes
// home_subscriptions (lib/billing/home.ts).
//
//   POST { homeId }   Authorization: Bearer <the person's access token>   →   { url }
import { NextRequest, NextResponse } from 'next/server';
import { SITE, fail, stripe } from '@/lib/billing/server';
import { HOME_KIND, HOME_PRICE_ID, homeCaller, homeConfigured, homeSubRows, isLive } from '@/lib/billing/home';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  if (!homeConfigured()) return fail('Not available yet.', 503);
  const homeId = String((await req.json().catch(() => ({})))?.homeId ?? '').trim();
  if (!homeId) return fail('Which home?', 400);
  const who = await homeCaller(req, homeId); if (who instanceof NextResponse) return who;

  const rows = await homeSubRows(who.userId);
  if (rows.some(r => r.home_id === homeId && isLive(r.status))) return fail('You’re already subscribed for this home.', 409);
  const customer = rows.find(r => r.stripe_customer_id)?.stripe_customer_id ?? undefined;   // one Stripe customer per person

  const meta = { kind: HOME_KIND, home_id: homeId, user_id: who.userId };
  const back = `${SITE}/home/subscribe?home=${encodeURIComponent(homeId)}`;
  const session = await stripe().checkout.sessions.create({
    mode: 'subscription',
    ...(customer ? { customer } : { customer_email: who.email ?? undefined }),
    client_reference_id: who.userId,
    line_items: [{ price: HOME_PRICE_ID(), quantity: 1 }],
    metadata: meta,
    subscription_data: { metadata: meta },
    success_url: `${SITE}/home/subscribe/done?home=${encodeURIComponent(homeId)}`,
    cancel_url: back,
  });
  return NextResponse.json({ url: session.url });
}
