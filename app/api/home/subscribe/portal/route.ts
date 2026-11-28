// /api/home/subscribe/portal — "Manage subscription" for Ledrix Home Intelligence: Stripe's customer portal (card,
// invoices, cancel) for the signed-in person's own Stripe customer. Uses a portal configuration whose metadata
// ledrix = 'home' when one exists, else the account's default.
//
//   POST { homeId? }   Authorization: Bearer <the person's access token>   →   { url }
import { NextRequest, NextResponse } from 'next/server';
import { SITE, configured, fail, stripe } from '@/lib/billing/server';
import { homeCaller, homeSubRows } from '@/lib/billing/home';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  if (!configured()) return fail('Not available yet.', 503);
  const homeId = String((await req.json().catch(() => ({})))?.homeId ?? '').trim() || null;
  const who = await homeCaller(req); if (who instanceof NextResponse) return who;
  const rows = await homeSubRows(who.userId);
  const row = (homeId && rows.find(r => r.home_id === homeId && r.stripe_customer_id)) || rows.find(r => r.stripe_customer_id);
  if (!row?.stripe_customer_id) return fail('No subscription yet. If you just paid, try again in a minute.', 404);
  const s = stripe();
  const confs = await s.billingPortal.configurations.list({ active: true, limit: 10 });
  const conf = confs.data.find(c => c.metadata?.ledrix === 'home');
  const portal = await s.billingPortal.sessions.create({
    customer: row.stripe_customer_id,
    return_url: `${SITE}/home/subscribe${homeId ? `?home=${encodeURIComponent(homeId)}` : ''}`,
    ...(conf ? { configuration: conf.id } : {}),
  });
  return NextResponse.json({ url: portal.url });
}
