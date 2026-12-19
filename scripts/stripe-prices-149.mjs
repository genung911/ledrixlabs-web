// Stripe prices for the 2026-12-19 re-price (owner: "$149 per inspector a month, 40 inspections, $5 each after"; intro
// $99 with 30). Creates two monthly per-seat prices on the SAME product as the old ones, by lookup key — idempotent: a
// price that already exists is left alone. Extra inspections need no price: the webhook adds them as an invoice line.
//
//   LEDRIX_STRIPE_SECRET_KEY="$(pbpaste)" node scripts/stripe-prices-149.mjs          # sandbox key (sk_test_…)
//   LIVE_OK=1 LEDRIX_STRIPE_SECRET_KEY="$(pbpaste)" node scripts/stripe-prices-149.mjs  # only at launch, live key
import Stripe from 'stripe';
const key = process.env.LEDRIX_STRIPE_SECRET_KEY ?? '';
if (!key) { console.error('Set LEDRIX_STRIPE_SECRET_KEY (paste it from the clipboard, never into chat).'); process.exit(2); }
if (key.startsWith('sk_live_') && process.env.LIVE_OK !== '1') { console.error('This is a LIVE key. Re-run with LIVE_OK=1 only at launch.'); process.exit(2); }
const s = new Stripe(key);
const old = (await s.prices.list({ lookup_keys: ['ledrix_inspect_monthly_119', 'ledrix_inspect_monthly_79'], limit: 2 })).data[0];
if (!old) { console.error('The old Ledrix Inspect price (ledrix_inspect_monthly_119) is not in this account.'); process.exit(1); }
const product = typeof old.product === 'string' ? old.product : old.product.id;
for (const [lookup_key, unit_amount, nickname] of [['ledrix_inspect_monthly_149', 14900, 'Per inspector · 40 inspections each'], ['ledrix_inspect_monthly_99', 9900, 'Per inspector · intro · 30 inspections each']]) {
  const have = (await s.prices.list({ lookup_keys: [lookup_key], active: true, limit: 1 })).data[0];
  if (have) { console.log(`${lookup_key}: already there (${have.id})`); continue; }
  const p = await s.prices.create({ product, currency: 'usd', unit_amount, recurring: { interval: 'month' }, lookup_key, nickname });
  console.log(`${lookup_key}: created ${p.id}`);
}
console.log('\nNext: in Stripe → Webhooks → "Ledrix billing", add the event invoice.created.');
