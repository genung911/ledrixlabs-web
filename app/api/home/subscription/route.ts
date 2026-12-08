// /api/home/subscription — is Ledrix Home Intelligence on, for the Ledrix Home app. Two reasons it can be on: a Stripe
// subscription (home_subscriptions, SQL #164, written only by the signed billing webhook — only the caller's OWN rows are
// read) or the home's free window after an inspection (90 days from the earliest report claimed into the home's current
// tenure, owner 2026-11-28 — anyone with access to the home gets it; lib/billing/homeModel.ts) — or a GIFT to this
// person's email (90 days, owner 2026-11-28 "Give 3 months free", SQL #167, lib/billing/giftModel.ts), with or without
// ?home. Seeing the signed-in person here for the first time sets their gift's recipient_user.
//
//   GET ?home=<homeId>   Authorization: Bearer <the person's access token>
//     →   { active: boolean, status: string | null, currentPeriodEnd: string | null, available: boolean, address: string | null,
//           freeUntil: string | null, source: 'subscription' | 'inspection' | 'gift' | null, founder: boolean,
//           price: string | null, founderPrice: string | null }
//   active = a live subscription for this home by this person (Stripe status active, trialing or past_due) OR the home's
//   free window is still running OR their gift's 90 days are. status is Stripe's own (active, trialing, past_due, canceled, unpaid, incomplete…) or
//   null if they never subscribed; currentPeriodEnd is ISO 8601 (Stripe's period end; during a trial, the trial's end).
//   freeUntil = the LATER of the free window's / the gift's end (ISO) while one is running — also when they subscribed
//   inside it — else null. source (precedence subscription > inspection > gift) = 'subscription' when a live
//   subscription is the reason, 'inspection' when the home's free window is, 'gift' when only a gift is, else null.
//   founder = their live subscription is a founder one; with no live subscription, subscribing now would be at the
//   founders' price (they were a founder before, for any home, or fewer than 1,000 founders yet). price = what this person pays / would pay a month ("$2.99"), founderPrice = the founders'
//   price; either is null when not set or unreachable.
//   available = false until billing and LEDRIX_HOME_PRICE_ID are set (active is then only the free window or a gift).
//   Without ?home the answer covers any home this person subscribed for (the website's own "Manage subscription"), and
//   there is no inspection window (it belongs to a home) — a gift still counts (it belongs to the person).
//   401 not signed in · 403 the home isn't on this account.
import { NextRequest, NextResponse } from 'next/server';
import { configured, fail } from '@/lib/billing/server';
import { HOME_PRICE_ID, HOME_STANDARD_PRICE_ID, foundersTaken, homeCaller, homeConfigured, homeFreeWindow, homePriceCached, homeSubRows, isLive, priceIdFor, summarize } from '@/lib/billing/home';
import { homeAccess, pickHomePrice } from '@/lib/billing/homeModel';
import { giftWindowFor, giftsConfigured } from '@/lib/billing/gifts';

import { homeBeta } from '@/lib/billing/homeBeta';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE = { headers: { 'Cache-Control': 'no-store' } };

export async function GET(req: NextRequest) {
  const homeId = (req.nextUrl.searchParams.get('home') ?? '').trim();
  const who = await homeCaller(req, homeId || null); if (who instanceof NextResponse) return who;
  // FREE WHILE IN BETA (lib/billing/homeBeta): every home is on, nothing to buy.
  if (homeBeta()) return NextResponse.json({ active: true, status: null, currentPeriodEnd: null, available: false, address: who.address,
    freeUntil: null, source: 'beta', founder: false, price: null, founderPrice: null }, NO_STORE);
  try {
    const windowEnd = homeId && configured() ? await homeFreeWindow(homeId) : null;
    const giftEnd = giftsConfigured() ? await giftWindowFor(who.userId, who.email) : null;
    if (!homeConfigured()) {
      const a = homeAccess({ subscribed: false, windowEnd, giftEnd, nowMs: Date.now() });
      return NextResponse.json({ active: a.active, status: null, currentPeriodEnd: null, available: false, address: who.address,
        freeUntil: a.freeUntil, source: a.source, founder: false, price: null, founderPrice: null }, NO_STORE);
    }
    const rows = await homeSubRows(who.userId, homeId || null);
    const sum = summarize(rows);
    const a = homeAccess({ subscribed: sum.active, windowEnd, giftEnd, nowMs: Date.now() });
    const live = rows.find(r => isLive(r.status));
    let founder: boolean;
    if (live) founder = live.founder === true;
    else {                                                                   // exactly what Checkout would pick now
      const allMine = homeId ? await homeSubRows(who.userId) : rows;        // a founder for another home stays a founder
      const alreadyFounder = allMine.some(r => r.founder === true);
      founder = pickHomePrice({ alreadyFounder, founderCount: alreadyFounder ? 0 : await foundersTaken(), hasStandard: !!HOME_STANDARD_PRICE_ID() }) === 'founder';
    }
    const [price, founderPrice] = await Promise.all([homePriceCached(founder ? HOME_PRICE_ID() : priceIdFor('standard')), homePriceCached(HOME_PRICE_ID())]);
    return NextResponse.json({ ...sum, active: a.active, available: true, address: who.address,
      freeUntil: a.freeUntil, source: a.source, founder, price: price?.amount ?? null, founderPrice: founderPrice?.amount ?? null }, NO_STORE);
  } catch (e) {
    console.error('home subscription', e instanceof Error ? e.message : e);
    return fail('Could not read the subscription.', 500);
  }
}
