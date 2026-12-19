// /api/billing/webhook — Ledrix's own Stripe account → company_plans (SQL #158). The ONLY way a plan becomes paid:
// every event's signature is checked with LEDRIX_STRIPE_WEBHOOK_SECRET before anything is read. Events (Stripe →
// Webhooks → "Ledrix billing"): checkout.session.completed, customer.subscription.created / updated / deleted,
// invoice.paid, invoice.payment_failed, invoice.created (2026-12-19: a renewal's draft gets the month's extra inspections,
// billExtraInspections). A failure returns 500 so Stripe retries.
//
// ONE endpoint, two kinds of subscription (owner 2026-11-28): a subscription whose metadata.kind is 'home' is Ledrix Home
// Intelligence → home_subscriptions (lib/billing/home.ts, SQL #164), always from a fresh retrieve; everything else is a
// company plan → company_plans exactly as before (a company plan's kind is launch / standard / early / comp, never 'home').
import { NextRequest, NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { WEBHOOK_SECRET, applySubscription, billExtraInspections, configured, planRow, scheduleLaunchStep, stripe } from '@/lib/billing/server';
import { HOME_KIND, applyHomeSubscription, isHomeSubscription } from '@/lib/billing/home';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  if (!configured() || !WEBHOOK_SECRET) return NextResponse.json({ error: 'not configured' }, { status: 503 });
  const s = stripe();
  const raw = await req.text();                      // the raw body: the signature is over these exact bytes
  let event: Stripe.Event;
  try { event = s.webhooks.constructEvent(raw, req.headers.get('stripe-signature') ?? '', WEBHOOK_SECRET); }
  catch { return NextResponse.json({ error: 'bad signature' }, { status: 400 }); }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const cs = event.data.object as Stripe.Checkout.Session;
        if (cs.mode !== 'subscription' || !cs.subscription) break;
        const sub = await s.subscriptions.retrieve(String(typeof cs.subscription === 'string' ? cs.subscription : cs.subscription.id));
        if (isHomeSubscription(sub) || cs.metadata?.kind === HOME_KIND) { await applyHomeSubscription(sub); break; }
        const companyId = await applySubscription(sub, cs.client_reference_id);
        const plan = companyId ? await planRow(companyId) : null;
        if (plan) await scheduleLaunchStep(s, sub, plan.kind);
        break;
      }
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const sub = event.data.object as Stripe.Subscription;
        if (isHomeSubscription(sub)) { await applyHomeSubscription(await s.subscriptions.retrieve(sub.id)); break; }
        await applySubscription(sub);
        break;
      }
      case 'invoice.created': {
        const inv = event.data.object as Stripe.Invoice & { subscription?: string | { id: string } | null; parent?: { subscription_details?: { subscription?: string } } };
        const subId = inv.parent?.subscription_details?.subscription ?? (typeof inv.subscription === 'string' ? inv.subscription : inv.subscription?.id);
        if (!subId) break;
        const sub = await s.subscriptions.retrieve(subId);
        if (isHomeSubscription(sub)) break;
        await billExtraInspections(s, inv, subId);
        break;
      }
      case 'invoice.paid':
      case 'invoice.payment_failed': {
        const inv = event.data.object as Stripe.Invoice & { subscription?: string | { id: string } | null; parent?: { subscription_details?: { subscription?: string } } };
        const subId = inv.parent?.subscription_details?.subscription ?? (typeof inv.subscription === 'string' ? inv.subscription : inv.subscription?.id);
        if (!subId) break;
        const sub = await s.subscriptions.retrieve(subId);
        if (isHomeSubscription(sub)) { await applyHomeSubscription(sub); break; }
        await applySubscription(sub);
        break;
      }
      default: break;
    }
  } catch (e) {
    console.error('billing webhook', event.type, e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'handler failed' }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
