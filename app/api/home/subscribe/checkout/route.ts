// /api/home/subscribe/checkout — Ledrix Home Intelligence (owner 2026-11-28: paid on the website with Stripe, not Apple
// in-app purchase). A Stripe-hosted Checkout for one home the signed-in person holds (has_home_access, as them). Nothing
// here turns anything on — only the signed billing webhook writes home_subscriptions (lib/billing/home.ts).
//
//   Price (owner 2026-11-28, lib/billing/homeModel.ts pickHomePrice): a founder (any earlier founder row of theirs) or one
//   of the first 1,000 people → LEDRIX_HOME_PRICE_ID and metadata founder 'true'; after that
//   LEDRIX_HOME_STANDARD_PRICE_ID, founder 'false'; founders full with no standard price set → 503 "Not available yet".
//   Free window: inside the home's 90 days from its inspection, billing starts when the window ends (trial_end), so
//   nobody pays twice — only when that is ≥ 48 hours away, which Stripe requires (checkoutTrialEnd); closer, it bills now.
//   A gift to this person (90 days, SQL #167, lib/billing/gifts.ts) defers billing exactly the same way: the window used
//   is the LATER of the home's and the gift's (laterEnd).
//
//   POST { homeId }   Authorization: Bearer <the person's access token>   →   { url }
import { NextRequest, NextResponse } from 'next/server';
import { SITE, fail, stripe } from '@/lib/billing/server';
import { homeBeta } from '@/lib/billing/homeBeta';
import { HOME_KIND, HOME_STANDARD_PRICE_ID, foundersTaken, homeCaller, homeConfigured, homeFreeWindow, homeSubRows, isLive, priceIdFor } from '@/lib/billing/home';
import { laterEnd, pickHomePrice } from '@/lib/billing/homeModel';
import { giftWindowFor } from '@/lib/billing/gifts';
import { checkoutTrialEnd } from '@/lib/billing/model';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  if (homeBeta()) return fail('Ledrix Home is free while in beta.', 409);
  if (!homeConfigured()) return fail('Not available yet.', 503);
  const homeId = String((await req.json().catch(() => ({})))?.homeId ?? '').trim();
  if (!homeId) return fail('Which home?', 400);
  const who = await homeCaller(req, homeId); if (who instanceof NextResponse) return who;

  const rows = await homeSubRows(who.userId);
  if (rows.some(r => r.home_id === homeId && isLive(r.status))) return fail('You’re already subscribed for this home.', 409);
  const customer = rows.find(r => r.stripe_customer_id)?.stripe_customer_id ?? undefined;   // one Stripe customer per person

  const alreadyFounder = rows.some(r => r.founder === true);
  const tier = pickHomePrice({ alreadyFounder, founderCount: alreadyFounder ? 0 : await foundersTaken(), hasStandard: !!HOME_STANDARD_PRICE_ID() });
  if (!tier) return fail('Not available yet.', 503);
  const trialEnd = checkoutTrialEnd(laterEnd(await homeFreeWindow(homeId), await giftWindowFor(who.userId, who.email)), Date.now());

  const meta = { kind: HOME_KIND, home_id: homeId, user_id: who.userId, founder: tier === 'founder' ? 'true' : 'false' };
  const back = `${SITE}/home/subscribe?home=${encodeURIComponent(homeId)}`;
  const session = await stripe().checkout.sessions.create({
    mode: 'subscription',
    ...(customer ? { customer } : { customer_email: who.email ?? undefined }),
    client_reference_id: who.userId,
    line_items: [{ price: priceIdFor(tier), quantity: 1 }],
    metadata: meta,
    subscription_data: { metadata: meta, ...(trialEnd ? { trial_end: trialEnd } : {}) },
    success_url: `${SITE}/home/subscribe/done?home=${encodeURIComponent(homeId)}`,
    cancel_url: back,
  });
  return NextResponse.json({ url: session.url });
}
