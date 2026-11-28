// Ledrix Home Intelligence — the homeowner's subscription, SERVER ONLY (owner 2026-11-28: bought on the website with
// Stripe, NOT Apple in-app purchase; the Ledrix Home app's "Subscribe on ledrixlabs.com" opens /home/subscribe).
// Imported by /api/home/subscribe/*, /api/home/subscription, the billing webhook and the /home/subscribe server page —
// never by browser code. Same Stripe account and keys as inspector billing (lib/billing/server.ts, LEDRIX_STRIPE_*);
// the one price is LEDRIX_HOME_PRICE_ID. home_subscriptions (SQL #164) is written ONLY here, with the service role,
// from a Stripe subscription the webhook fetched fresh — a person can read their own rows and nothing more.
//
// Every home subscription carries metadata { kind: 'home', home_id, user_id } on the Checkout Session AND on the
// subscription itself; `kind === 'home'` is how the one billing webhook tells it from a company plan (whose kind is
// launch / standard / early / comp, never 'home').
import type Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { admin, configured, fail, stripe } from './server';

export const HOME_KIND = 'home';
export const HOME_PRICE_ID = () => process.env.LEDRIX_HOME_PRICE_ID ?? '';
/** Billing set up AND a Home price named — otherwise the page says "Not available yet". */
export const homeConfigured = () => configured() && !!HOME_PRICE_ID();

/** Stripe statuses that keep Ledrix Home Intelligence on (past_due = Stripe is still retrying the card). */
export const LIVE_STATUSES = ['active', 'trialing', 'past_due'] as const;
export const isLive = (status: string | null | undefined) => (LIVE_STATUSES as readonly string[]).includes(String(status ?? ''));

const SUPA_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';

export type HomeSubRow = {
  stripe_subscription_id: string; user_id: string; home_id: string; stripe_customer_id: string | null;
  status: string; current_period_end: string | null; updated_at: string;
};

/** "$4.99" + "Monthly" from the Stripe Price — nothing about the price is written in this code. */
export async function homePrice(s: Stripe): Promise<{ amount: string; cadence: string } | null> {
  const id = HOME_PRICE_ID(); if (!id) return null;
  const p = await s.prices.retrieve(id);
  if (!p.active || p.unit_amount == null) return null;
  const amount = new Intl.NumberFormat('en-US', { style: 'currency', currency: p.currency.toUpperCase() }).format(p.unit_amount / 100);
  const n = p.recurring?.interval_count ?? 1, iv = p.recurring?.interval ?? 'month';
  const cadence = n === 1 ? ({ day: 'Daily', week: 'Weekly', month: 'Monthly', year: 'Yearly' } as Record<string, string>)[iv] ?? 'Monthly' : `Every ${n} ${iv}s`;
  return { amount, cadence };
}

/** The price for the /home/subscribe server page; null (→ "Not available yet") when unset, inactive or unreachable. */
export async function homePriceForPage(): Promise<{ amount: string; cadence: string } | null> {
  if (!homeConfigured()) return null;
  try { return await homePrice(stripe()); }
  catch (e) { console.error('home price', e instanceof Error ? e.message : e); return null; }
}

/**
 * The signed-in homeowner (their Supabase access token, as the Ledrix Home app and the share page send it) — and, when
 * a home is named, proof they hold it: has_home_access() called AS them, so the database decides, never this code.
 */
export async function homeCaller(req: Request, homeId?: string | null): Promise<{ userId: string; email: string | null; homeId: string | null; address: string | null } | NextResponse> {
  if (!SUPA_URL || !ANON) return fail('Not set up.', 503);
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!token || token === ANON) return fail('Sign in first.', 401);
  const asPerson = createClient(SUPA_URL, ANON, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } });
  const { data: who } = await asPerson.auth.getUser(token);
  if (!who?.user) return fail('Sign in first.', 401);
  const id = String(homeId ?? '').trim();
  if (!id) return { userId: who.user.id, email: who.user.email ?? null, homeId: null, address: null };
  if (id.length > 200) return fail('Which home?', 400);
  const { data: ok } = await asPerson.rpc('has_home_access', { h: id, min_level: 'viewer' });
  if (ok !== true) return fail('This home isn’t on your account.', 403);
  const { data: home } = configured() ? await admin().from('homes').select('address').eq('id', id).maybeSingle() : { data: null };
  return { userId: who.user.id, email: who.user.email ?? null, homeId: id, address: (home as { address?: string | null } | null)?.address ?? null };
}

/** This person's subscription rows (newest first), for one home when named. */
export async function homeSubRows(userId: string, homeId?: string | null): Promise<HomeSubRow[]> {
  let q = admin().from('home_subscriptions').select('*').eq('user_id', userId);
  if (homeId) q = q.eq('home_id', homeId);
  const { data, error } = await q.order('updated_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data as HomeSubRow[] | null) ?? [];
}

/** What the app shows: the live row if there is one, else the newest. */
export function summarize(rows: HomeSubRow[]): { active: boolean; status: string | null; currentPeriodEnd: string | null } {
  const row = rows.find(r => isLive(r.status)) ?? rows[0];
  return { active: !!row && isLive(row.status), status: row?.status ?? null, currentPeriodEnd: row?.current_period_end ?? null };
}

export const isHomeSubscription = (sub: Pick<Stripe.Subscription, 'metadata'>) => sub.metadata?.kind === HOME_KIND;

/**
 * Write home_subscriptions from a subscription the webhook just RETRIEVED from Stripe (never the event's payload: events
 * can arrive out of order, the retrieved object is always the current truth). Keyed by the Stripe subscription id.
 */
export async function applyHomeSubscription(sub: Stripe.Subscription): Promise<void> {
  const userId = String(sub.metadata?.user_id ?? ''), homeId = String(sub.metadata?.home_id ?? '');
  if (!userId || !homeId) throw new Error(`home subscription ${sub.id} has no user_id / home_id metadata`);
  const item = sub.items?.data?.[0] as (Stripe.SubscriptionItem & { current_period_end?: number }) | undefined;
  const periodEnd = item?.current_period_end ?? (sub as unknown as { current_period_end?: number }).current_period_end;
  const { error } = await admin().from('home_subscriptions').upsert({
    stripe_subscription_id: sub.id, user_id: userId, home_id: homeId,
    stripe_customer_id: typeof sub.customer === 'string' ? sub.customer : sub.customer?.id ?? null,
    status: sub.status,
    current_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'stripe_subscription_id' });
  if (error) throw new Error(error.message);
}
