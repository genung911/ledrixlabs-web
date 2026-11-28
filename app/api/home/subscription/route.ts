// /api/home/subscription — is Ledrix Home Intelligence on, for the Ledrix Home app. Read from home_subscriptions (SQL
// #164), which only the signed billing webhook writes. Only the caller's OWN rows are read, for a home they hold.
//
//   GET ?home=<homeId>   Authorization: Bearer <the person's access token>
//     →   { active: boolean, status: string | null, currentPeriodEnd: string | null, available: boolean, address: string | null }
//   active = a subscription for this home by this person whose Stripe status is active, trialing or past_due; status is
//   Stripe's own (active, trialing, past_due, canceled, unpaid, incomplete…) or null if they never subscribed;
//   currentPeriodEnd is ISO 8601. available = false until billing and LEDRIX_HOME_PRICE_ID are set (active is then false).
//   Without ?home the answer covers any home this person subscribed for (the website's own "Manage subscription").
//   401 not signed in · 403 the home isn't on this account.
import { NextRequest, NextResponse } from 'next/server';
import { fail } from '@/lib/billing/server';
import { homeCaller, homeConfigured, homeSubRows, summarize } from '@/lib/billing/home';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const homeId = (req.nextUrl.searchParams.get('home') ?? '').trim();
  const who = await homeCaller(req, homeId || null); if (who instanceof NextResponse) return who;
  if (!homeConfigured()) return NextResponse.json({ active: false, status: null, currentPeriodEnd: null, available: false, address: who.address }, { headers: { 'Cache-Control': 'no-store' } });
  try {
    return NextResponse.json({ ...summarize(await homeSubRows(who.userId, homeId || null)), available: true, address: who.address }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('home subscription', e instanceof Error ? e.message : e);
    return fail('Could not read the subscription.', 500);
  }
}
