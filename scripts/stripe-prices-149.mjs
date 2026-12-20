// Stripe setup for the 2026-12-19 re-price (owner: "$149 per inspector a month, 40 inspections, $5 each after"; intro
// $99 with 30) — the prices AND the "Ledrix billing" webhook, so launch is this one command in live mode (owner
// 2026-12-19: "Repeating today's two Stripe steps in live mode at launch"). Idempotent: anything already right is left alone.
//
//   1 · Product "Ledrix Inspect": the one the prices already use, else the old $119/$79 prices' product, else one found by
//       metadata ledrix=inspect, else created. (A fresh live account has none of these — it gets one.)
//   2 · Two monthly per-seat prices by lookup key: ledrix_inspect_monthly_149 ($149, 40 each), _99 ($99 intro, 30 each).
//       Extra inspections need no price: the webhook adds them as an invoice line at invoice.created.
//   3 · The webhook endpoint at <site>/api/billing/webhook with every event the route handles. An existing endpoint gets
//       any missing event added (nothing removed). A new endpoint's signing secret is put on the CLIPBOARD, never printed —
//       paste it into Vercel as LEDRIX_STRIPE_WEBHOOK_SECRET (Production) and redeploy.
//
//   LEDRIX_STRIPE_SECRET_KEY="$(pbpaste)" node scripts/stripe-prices-149.mjs            # sandbox key (sk_test_…)
//   LIVE_OK=1 LEDRIX_STRIPE_SECRET_KEY="$(pbpaste)" node scripts/stripe-prices-149.mjs   # only at launch, live key
//   SITE=https://www.ledrixlabs.com (default) — the site the webhook points at.
import Stripe from 'stripe';
import { spawnSync } from 'node:child_process';

const key = (process.env.LEDRIX_STRIPE_SECRET_KEY ?? '').trim();
if (!key) { console.error('Set LEDRIX_STRIPE_SECRET_KEY (paste it from the clipboard, never into chat).'); process.exit(2); }
if (!/^sk_(test|live)_/.test(key)) { console.error('That is not a Stripe secret key (sk_test_… or sk_live_…). Copy it again.'); process.exit(2); }
const live = key.startsWith('sk_live_');
if (live && process.env.LIVE_OK !== '1') { console.error('This is a LIVE key. Re-run with LIVE_OK=1 only at launch.'); process.exit(2); }
const SITE = (process.env.SITE ?? 'https://www.ledrixlabs.com').replace(/\/+$/, '');
const WEBHOOK_URL = `${SITE}/api/billing/webhook`;
// Every event app/api/billing/webhook/route.ts handles (keep in step with its switch).
const EVENTS = ['checkout.session.completed', 'customer.subscription.created', 'customer.subscription.updated',
  'customer.subscription.deleted', 'invoice.created', 'invoice.paid', 'invoice.payment_failed'];
const PRICES = [
  ['ledrix_inspect_monthly_149', 14900, 'Per inspector · 40 inspections each'],
  ['ledrix_inspect_monthly_99', 9900, 'Per inspector · intro · 30 inspections each'],
];

const s = new Stripe(key);
console.log(`Stripe ${live ? 'LIVE' : 'sandbox'} · webhook ${WEBHOOK_URL}\n`);

// 1 · the product
const productOf = (p) => (typeof p.product === 'string' ? p.product : p.product.id);
const anyPrice = (await s.prices.list({ lookup_keys: [...PRICES.map(p => p[0]), 'ledrix_inspect_monthly_119', 'ledrix_inspect_monthly_79'], limit: 4 })).data[0];
let product = anyPrice ? productOf(anyPrice) : null;
if (!product) product = (await s.products.search({ query: "metadata['ledrix']:'inspect' AND active:'true'", limit: 1 })).data[0]?.id ?? null;
if (!product) {
  product = (await s.products.create({ name: 'Ledrix Inspect', description: 'Per inspector, per month. Includes inspections each month, shared by the team.', metadata: { ledrix: 'inspect' } })).id;
  console.log(`product: created ${product}`);
} else console.log(`product: ${product}`);

// 2 · the prices
for (const [lookup_key, unit_amount, nickname] of PRICES) {
  const have = (await s.prices.list({ lookup_keys: [lookup_key], active: true, limit: 1 })).data[0];
  if (have) { console.log(`${lookup_key}: already there (${have.id})`); continue; }
  const p = await s.prices.create({ product, currency: 'usd', unit_amount, recurring: { interval: 'month' }, lookup_key, nickname });
  console.log(`${lookup_key}: created ${p.id}`);
}

// 3 · the webhook
const endpoints = [];
for await (const e of s.webhookEndpoints.list({ limit: 100 })) endpoints.push(e);
const ep = endpoints.find(e => e.url.replace(/\/+$/, '') === WEBHOOK_URL);
if (ep) {
  const all = ep.enabled_events.includes('*');
  const missing = all ? [] : EVENTS.filter(e => !ep.enabled_events.includes(e));
  if (!missing.length) console.log(`webhook: already has every event (${ep.id})`);
  else {
    await s.webhookEndpoints.update(ep.id, { enabled_events: [...ep.enabled_events, ...missing] });
    console.log(`webhook: added ${missing.join(', ')} (${ep.id})`);
  }
} else {
  const made = await s.webhookEndpoints.create({ url: WEBHOOK_URL, enabled_events: EVENTS, description: 'Ledrix billing' });
  const copied = spawnSync('pbcopy', { input: made.secret ?? '' }).status === 0;
  console.log(`webhook: created "Ledrix billing" (${made.id})`);
  console.log(copied
    ? '  Its signing secret is on your clipboard (not shown). Paste it into Vercel → ledrixlabs-web → Settings → Environment\n  Variables as LEDRIX_STRIPE_WEBHOOK_SECRET (Production), then redeploy.'
    : '  Could not copy its signing secret: open it in Stripe → Webhooks → "Ledrix billing" → Signing secret → Reveal.');
}
console.log('\nDone. Nothing else in Stripe needs changing for the new prices.');
