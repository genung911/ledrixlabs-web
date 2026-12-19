#!/usr/bin/env node
// verify-billing — Ledrix's own billing (b7; plan mockup 13QNuHGzRGv2t2GdyextR4, SQL #158).
//   §1 lib/billing/model.ts EXECUTED: prices by kind, the $79 → $119 step date, Checkout's 48-hour trial rule, Stripe
//      status → plan status, the banner (owner vs everyone else), invite-code shape.
//   §2 the server wiring, read as text: the webhook checks Stripe's signature before anything else; plan writes only in
//      server code with the service role; the Ledrix key is LEDRIX_STRIPE_* (never STRIPE_SECRET_KEY, which would wake
//      the dormant Home routes); checkout and portal are owner-only; the browser never imports lib/billing/server.
//   §3 Ledrix Home Intelligence (owner 2026-11-28, SQL #164), read as text: the ONE webhook routes metadata.kind 'home' to
//      home_subscriptions before any company-plan write; rows keyed by the Stripe subscription id; checkout tags both the
//      session and the subscription; the home is checked as the person; the price is the Stripe Price, never in code.
//   §4 Free after an inspection + founders' price (owner 2026-11-28, SQL #166), lib/billing/homeModel.ts EXECUTED: the
//      window = the EARLIEST claim into the CURRENT tenure + 90 days, never renewed by a later claim; a running window
//      turns it on with no Stripe row; Checkout defers billing to the window's end only when that is ≥ 48 h away;
//      founders capped at 1,000, then the standard price, and no standard price → not available; a founder stays one.
// Mutants edit COPIES in memory; every one must be caught.
import { readFileSync, writeFileSync, mkdtempSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { stripTypeScriptTypes } from 'node:module';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const SRC = {
  model: read('lib/billing/model.ts'), server: read('lib/billing/server.ts'), api: read('lib/billing/api.ts'),
  webhook: read('app/api/billing/webhook/route.ts'), checkout: read('app/api/billing/checkout/route.ts'),
  portal: read('app/api/billing/portal/route.ts'), status: read('app/api/billing/status/route.ts'),
  plan: read('app/app/company/plan/page.tsx'), start: read('app/app/start/page.tsx'), signup: read('lib/billing/signup.ts'), band: read('components/workspace/PlanBand.tsx'),
  home: read('lib/billing/home.ts'), homeCheckout: read('app/api/home/subscribe/checkout/route.ts'), homeSub: read('app/api/home/subscription/route.ts'),
  homeClient: read('app/home/subscribe/SubscribeClient.tsx'), homePage: read('app/home/subscribe/page.tsx'), homeModel: read('lib/billing/homeModel.ts'),
  tabs: read('components/workspace/CompanyTabs.tsx'), shell: read('components/workspace/WorkspaceShell.tsx'), pricing: read('components/marketing/Pricing.tsx'),
};
let n = 0;
async function loadModel(src) {
  const dir = mkdtempSync(join(tmpdir(), 'billing-')); const f = join(dir, `model${n++}.mjs`);
  writeFileSync(f, stripTypeScriptTypes(src)); return import(pathToFileURL(f).href);
}
const clientFiles = () => {
  const out = []; const walk = (d) => { for (const e of readdirSync(join(ROOT, d))) { const p = join(d, e); if (statSync(join(ROOT, p)).isDirectory()) { if (!/node_modules|\.next|api$/.test(p)) walk(p); } else if (/\.tsx?$/.test(p)) out.push(p); } };
  walk('app'); walk('components'); return out;
};

const libFiles = () => { const out = []; const walk = (d) => { for (const e of readdirSync(join(ROOT, d))) { const p = join(d, e); if (statSync(join(ROOT, p)).isDirectory()) walk(p); else if (/\.tsx?$/.test(p)) out.push(p); } }; walk('lib'); return out; };

async function run(src) {
  const c = []; const ok = (name, v) => c.push([name, !!v]);
  const m = await loadModel(src.model);
  const NOW = Date.parse('2026-12-01T12:00:00Z');
  // §1 prices
  // RE-PRICED 2026-12-19 (owner: $149 with 40 inspections per inspector, intro $99 with 30, $5 each past — shared)
  ok('launch starts on the $99 price', m.startPriceKey('launch') === 'ledrix_inspect_monthly_99');
  ok('early stays on $99', m.startPriceKey('early') === 'ledrix_inspect_monthly_99' && !m.stepsUp('early'));
  ok('standard is $149', m.startPriceKey('standard') === 'ledrix_inspect_monthly_149');
  ok('included: 30 each on the intro price, 40 on the full, none for comp; before checkout by kind',
    m.includedPerSeat('launch', 'ledrix_inspect_monthly_99') === 30 && m.includedPerSeat('launch', 'ledrix_inspect_monthly_149') === 40
    && m.includedPerSeat('comp', null) === null && m.includedPerSeat('early', null) === 30 && m.includedPerSeat('standard', null) === 40);
  ok('extra inspections: only past the shared total, never negative', m.overageCount(97, 90) === 7 && m.overageCount(64, 90) === 0 && m.overageCount(5, null) === 0);
  const uw = m.usageWords({ from: '', to: '', used: 97, included: 90, per_seat: 30, by_inspector: [] }), uu = m.usageWords({ from: '', to: '', used: 64, included: 90, per_seat: 30, by_inspector: [] });
  ok('the meter: "64 of 90", 26 left; past it, amber and "$5 each = $35"', uu?.head === '64 of 90 inspections' && /26 left/.test(uu.sub) && !uu.over
    && uw?.over && /7 past your allowance · \$5 each = \$35/.test(uw.sub) && uw.pct === 100);
  ok('comp never checks out', m.startPriceKey('comp') === null);
  ok('only launch steps up', m.stepsUp('launch') && !m.stepsUp('standard') && !m.stepsUp('comp'));
  const start = Date.parse('2026-12-15T00:00:00Z') / 1000;
  ok('the step is 6 months after billing starts (Jun 15)', new Date(m.stepDate(start) * 1000).toISOString().slice(0, 10) === '2027-06-15');
  ok('a trial 10 days out carries into Checkout', m.checkoutTrialEnd('2026-12-11T12:00:00Z', NOW) === Date.parse('2026-12-11T12:00:00Z') / 1000);
  ok('a trial under 48 h away bills now (no trial_end)', m.checkoutTrialEnd('2026-12-02T12:00:00Z', NOW) === undefined);
  ok('Stripe trialing/active → active', m.planStatusFromStripe('trialing') === 'active' && m.planStatusFromStripe('active') === 'active');
  ok('Stripe past_due/unpaid → past_due', m.planStatusFromStripe('past_due') === 'past_due' && m.planStatusFromStripe('unpaid') === 'past_due');
  ok('Stripe canceled → canceled', m.planStatusFromStripe('canceled') === 'canceled' && m.planStatusFromStripe('incomplete_expired') === 'canceled');
  ok('incomplete leaves the status alone', m.planStatusFromStripe('incomplete') === null);
  ok('price line: launch says $99 with 30 for 6 months, then $149 with 40, $5 past', /\$99.*30 inspections.*6 months.*\$149 with 40.*\$5/.test(m.priceLine('launch')));
  ok('price line: early says $99 with 30 for as long as you stay', /\$99.*30 inspections.*as long as you stay/.test(m.priceLine('early')));
  // §1 banner
  const ro = m.planBand({ state: 'read_only', is_owner: true }, NOW), roI = m.planBand({ state: 'read_only', is_owner: false }, NOW);
  ok('read-only: red band, owner gets Restart my plan', ro?.tone === 'red' && ro.action?.label === 'Restart my plan');
  ok('read-only: an inspector is told to ask the owner, no action', roI?.tone === 'red' && !roI.action && /owner/.test(roI.body));
  const g = m.planBand({ state: 'grace', is_owner: true, grace_ends_at: '2026-12-04T12:00:00Z' }, NOW);
  ok('grace: yellow band with days left and Update card', g?.tone === 'yellow' && /3 days/.test(g.body) && g.action?.label === 'Update card');
  ok('grace: an inspector is told to ask the owner', /Ask your company owner/.test(m.planBand({ state: 'grace', is_owner: false }, NOW)?.body ?? ''));
  ok('trial with 2 days left: blue band to the owner', m.planBand({ state: 'trial', is_owner: true, trial_ends_at: '2026-12-03T12:00:00Z' }, NOW)?.tone === 'blue');
  ok('trial with 10 days left: no band', m.planBand({ state: 'trial', is_owner: true, trial_ends_at: '2026-12-11T12:00:00Z' }, NOW) === null);
  ok('trial ending, card already on file: no band', m.planBand({ state: 'trial', is_owner: true, subscribed: true, trial_ends_at: '2026-12-02T12:00:00Z' }, NOW) === null);
  ok('active and comp: no band', m.planBand({ state: 'active', is_owner: true }, NOW) === null && m.planBand({ state: 'comp' }, NOW) === null);
  ok('invite code: trimmed and upper-cased', m.cleanInviteCode('  early-one ') === 'EARLY-ONE');
  ok('invite code: too short or odd characters refused', m.cleanInviteCode('ab') === null && m.cleanInviteCode('EARLY ONE!') === null);

  // §2 wiring
  const wh = src.webhook;
  ok('the webhook verifies the signature with constructEvent', /webhooks\.constructEvent\(raw, req\.headers\.get\('stripe-signature'\)/.test(wh));
  ok('…over the RAW body', /const raw = await req\.text\(\)/.test(wh) && !/req\.json\(\)/.test(wh));
  ok('…and refuses a bad signature before handling', wh.indexOf('bad signature') > -1 && wh.indexOf('bad signature') < wh.indexOf('switch (event.type)'));
  ok('…and refuses to run without its secret', /if \(!configured\(\) \|\| !WEBHOOK_SECRET\)/.test(wh));
  ok('the Ledrix key is LEDRIX_STRIPE_SECRET_KEY', /process\.env\.LEDRIX_STRIPE_SECRET_KEY/.test(src.server) && !/process\.env\.STRIPE_SECRET_KEY/.test(src.server));
  ok('the webhook secret is LEDRIX_STRIPE_WEBHOOK_SECRET', /process\.env\.LEDRIX_STRIPE_WEBHOOK_SECRET/.test(src.server));
  ok('plans are written with the service role', /SUPABASE_SERVICE_ROLE_KEY/.test(src.server) && /from\('company_plans'\)\.upsert/.test(src.server));
  ok('checkout is owner-only', /if \(!who\.owner\) return fail\('Only the company owner can add a payment method\.', 403\)/.test(src.checkout));
  ok('portal is owner-only', /if \(!who\.owner\) return fail\('Only the company owner can manage billing\.', 403\)/.test(src.portal));
  ok('status is owner-only', /if \(!who\.owner\) return fail/.test(src.status));
  ok('checkout bills per seat', /line_items: \[\{ price, quantity: seats \}\]/.test(src.checkout));
  ok('checkout tags the subscription with the company', /subscription_data: \{ metadata: \{ company_id: who\.companyId/.test(src.checkout));
  ok('the launch step is scheduled after checkout', /scheduleLaunchStep\(s, sub, plan\.kind\)/.test(wh));
  ok('the browser never writes company_plans', !/company_plans/.test(src.api + src.plan + src.start + src.band));
  ok('the browser never imports lib/billing/server', clientFiles().every(f => !/lib\/billing\/server/.test(read(f))) && !/billing\/server/.test(src.plan + src.start + src.band + src.api));
  ok('Plan & billing tab is owner-only', /href: '\/app\/company\/plan', label: 'Plan & billing', show: !!access\.companyId && access\.role === 'owner'/.test(src.tabs));
  ok('the band shows on workspace pages', /\{access\.companyId && <PlanBand \/>\}/.test(src.shell));
  ok('/app/start is outside the sign-in gate', /pathname === '\/app\/start'/.test(src.shell));
  ok('Pricing shows $99 with 30, then $149 with 40, $5 each after, never "Unlimited"', />\$99</.test(src.pricing) && /Then \$149 with 40 inspections each/.test(src.pricing)
    && /30 inspections per inspector a month, shared by your team/.test(src.pricing) && !/Unlimited inspections/.test(src.pricing) && /href="\/app\/start"/.test(src.pricing));
  ok('extra inspections are billed once, on a renewal draft, for the month that ended, past the shared total',
    /case 'invoice\.created': \{[\s\S]{0,500}await billExtraInspections\(s, inv, subId\);/.test(wh)
    && /if \(inv\.status !== 'draft' \|\| inv\.billing_reason !== 'subscription_cycle'\) return 0;/.test(src.server)
    && /db\.rpc\('company_usage_between', \{ p_company: p\.company_id, p_from: from, p_to: to \}\)/.test(src.server)
    && /const extra = overageCount\(Number\(used\) \|\| 0, per \* seats\);/.test(src.server)
    && /if \(lines\.data\.some\(l => l\.metadata\?\.ledrix === 'extra_inspections'\)\) return 0;/.test(src.server)
    && /seat_price_key: item\?\.price\?\.lookup_key \?\? null,/.test(src.server));
  ok('Plan & billing shows the company meter and who did how many', /const u = plan\.usage, w = usageWords\(u\);/.test(src.plan) && /u\.by_inspector\.map/.test(src.plan));
  ok('sign-up makes the company with create_my_company', /rpc\('create_my_company'/.test(src.signup) && /createCompany\(/.test(src.start));
  ok('a new account confirms with the email’s 6-digit code (never a session from the link)', /auth\.verifyOtp\(\{ email: email\.trim\(\), token, type: 'signup' \}\)/.test(src.signup)
    && !/setSession|exchangeCodeForSession|access_token/.test(src.signup + src.start) && /verifySignupCode\(addr, otp\)/.test(src.start));
  ok('the email’s link goes to sign-in, saying the email is confirmed, then back to /app/start', /\/app\/login\?confirmed=1&next=\$\{encodeURIComponent\('\/app\/start'\)\}/.test(src.signup)
    && (src.signup.match(/emailRedirectTo: CONFIRMED_URL\(\)/g) || []).length === 2);
  const others = [...clientFiles(), ...libFiles()].filter(f => f !== 'lib/billing/signup.ts');
  ok('the website creates accounts in ONE place (lib/billing/signup.ts)', /auth\.signUp\(/.test(src.signup) && others.every(f => !/\.signUp\s*\(/.test(read(f))) && !/\.signUp\s*\(/.test(src.start));
  // §3 Ledrix Home Intelligence
  const H = src.home;
  ok('home: every webhook branch routes a home subscription first', (wh.match(/if \(isHomeSubscription\(sub\)/g) || []).length === 4
    && wh.indexOf('applyHomeSubscription(sub); break; }') < wh.indexOf('applySubscription(sub, cs.client_reference_id)'));
  ok('home: a company plan is never kind home', /export const HOME_KIND = 'home'/.test(H) && !/export type PlanKind = [^;]*'home'/.test(src.model));
  ok('home: rows keyed by the Stripe subscription id, service role only', /from\('home_subscriptions'\)\.upsert\([\s\S]*?onConflict: 'stripe_subscription_id'/.test(H) && /from '\.\/server'/.test(H));
  ok('home: subscription events re-read from Stripe', /applyHomeSubscription\(await s\.subscriptions\.retrieve\(sub\.id\)\)/.test(wh));
  ok('home: checkout tags the session AND the subscription', /const meta = \{ kind: HOME_KIND, home_id: homeId, user_id: who\.userId, founder: tier === 'founder' \? 'true' : 'false' \}/.test(src.homeCheckout)
    && /metadata: meta,\s*subscription_data: \{ metadata: meta,/.test(src.homeCheckout) && /client_reference_id: who\.userId/.test(src.homeCheckout));
  ok('home: checkout and status check the home as the person', /homeCaller\(req, homeId\)/.test(src.homeCheckout) && /homeCaller\(req, homeId \|\| null\)/.test(src.homeSub)
    && /asPerson\.rpc\('has_home_access'/.test(H));
  ok('home: the price is LEDRIX_HOME_PRICE_ID, never written in the page', /process\.env\.LEDRIX_HOME_PRICE_ID/.test(H) && !/\$\d/.test(src.homeClient + src.homePage));
  ok('home: the browser never writes home_subscriptions', clientFiles().every(f => !/from\('home_subscriptions'\)\.(upsert|insert|update|delete)/.test(read(f))));

  // §4 free after an inspection + founders' price
  const hm = await loadModel(src.homeModel);
  const DAY = 24 * 3600 * 1000;
  ok('free: 90 days from the claim (Dec 1 → Mar 1)', hm.freeWindowEnd(['2026-12-01T00:00:00Z']) === '2027-03-01T00:00:00.000Z');
  ok('free: from the EARLIEST claim in the tenure', hm.freeWindowEnd(['2026-12-10T00:00:00Z', '2026-12-01T00:00:00Z', null]) === '2027-03-01T00:00:00.000Z');
  ok('free: a later re-claim never renews the window', hm.freeWindowEnd(['2026-12-01T00:00:00Z', '2027-02-20T00:00:00Z']) === hm.freeWindowEnd(['2026-12-01T00:00:00Z']));
  ok('free: no claimed report → no window', hm.freeWindowEnd([]) === null && hm.freeWindowEnd([null, 'garbage']) === null);
  const W = '2027-03-01T00:00:00.000Z', IN = Date.parse('2027-01-15T00:00:00Z'), AFTER = Date.parse('2027-03-02T00:00:00Z');
  const a1 = hm.homeAccess({ subscribed: false, windowEnd: W, nowMs: IN });
  ok('free: in the window with no Stripe row → active, source inspection, freeUntil = window end', a1.active === true && a1.source === 'inspection' && a1.freeUntil === W);
  const a2 = hm.homeAccess({ subscribed: false, windowEnd: W, nowMs: AFTER });
  ok('free: after the window with no subscription → off', a2.active === false && a2.source === null && a2.freeUntil === null);
  const a3 = hm.homeAccess({ subscribed: true, windowEnd: W, nowMs: IN }), a4 = hm.homeAccess({ subscribed: true, windowEnd: W, nowMs: AFTER });
  ok('free: subscribed inside the window → source subscription, freeUntil still shown', a3.active && a3.source === 'subscription' && a3.freeUntil === W);
  ok('free: subscribed after the window → freeUntil null', a4.active && a4.source === 'subscription' && a4.freeUntil === null);
  ok('free: window ≥ 48 h away → Checkout trial_end = the window end', m.checkoutTrialEnd(W, IN) === Date.parse(W) / 1000);
  ok('free: window under 48 h away → no trial_end (bills now)', m.checkoutTrialEnd(W, Date.parse(W) - 30 * 3600 * 1000) === undefined && m.checkoutTrialEnd(null, IN) === undefined);
  ok('free: the window is read from the CURRENT tenure (activated, not ended) and its claimed reports', /from\('home_tenures'\)\.select\('id'\)\s*\.eq\('home_id', homeId\)\.not\('activated_at', 'is', null\)\.is\('ended_at', null\)\.maybeSingle\(\)/.test(H)
    && /from\('home_tenure_reports'\)\.select\('claimed_at'\)\s*\.eq\('tenure_id'/.test(H) && /return freeWindowEnd\(/.test(H));
  ok('free: Checkout defers billing through checkoutTrialEnd(the window)', /const trialEnd = checkoutTrialEnd\(laterEnd\(await homeFreeWindow\(homeId\), await giftWindowFor\(who\.userId, who\.email\)\), Date\.now\(\)\);/.test(src.homeCheckout)
    && /subscription_data: \{ metadata: meta, \.\.\.\(trialEnd \? \{ trial_end: trialEnd \} : \{\}\) \}/.test(src.homeCheckout) && (src.homeCheckout.match(/trial_end/g) || []).length === 2);
  ok('free: /api/home/subscription answers active from homeAccess, with freeUntil / source / founder', /homeAccess\(\{ subscribed: sum\.active, windowEnd, giftEnd, nowMs: Date\.now\(\) \}\)/.test(src.homeSub)
    && /active: a\.active, available: true/.test(src.homeSub) && /freeUntil: a\.freeUntil, source: a\.source, founder,/.test(src.homeSub) && /await homeFreeWindow\(homeId\)/.test(src.homeSub));
  ok('free: the page never calls a free window "subscribed"', /const subscribed = mode === 'done' \|\| \(!!sub\?\.active && sub\.source === 'subscription'\);/.test(src.homeClient)
    && /Free through \{freeThrough\} · \{freeFrom\}/.test(src.homeClient));
  ok('founders: 999 founders → the founders’ price', hm.pickHomePrice({ alreadyFounder: false, founderCount: 999, hasStandard: true }) === 'founder');
  ok('founders: the 1,000 cap → the standard price after', hm.FOUNDERS_CAP === 1000 && hm.pickHomePrice({ alreadyFounder: false, founderCount: 1000, hasStandard: true }) === 'standard');
  ok('founders: full and no standard price → not available', hm.pickHomePrice({ alreadyFounder: false, founderCount: 1000, hasStandard: false }) === null);
  ok('founders: a founder stays a founder past the cap', hm.pickHomePrice({ alreadyFounder: true, founderCount: 5000, hasStandard: true }) === 'founder');
  ok('founders: Checkout picks the price with pickHomePrice and refuses with no tier', /const tier = pickHomePrice\(\{ alreadyFounder, founderCount: alreadyFounder \? 0 : await foundersTaken\(\), hasStandard: !!HOME_STANDARD_PRICE_ID\(\) \}\);/.test(src.homeCheckout)
    && /if \(!tier\) return fail\('Not available yet\.', 503\);/.test(src.homeCheckout) && /line_items: \[\{ price: priceIdFor\(tier\), quantity: 1 \}\]/.test(src.homeCheckout));
  ok('founders: the standard price is LEDRIX_HOME_STANDARD_PRICE_ID', /process\.env\.LEDRIX_HOME_STANDARD_PRICE_ID/.test(H) && /tier === 'founder' \? HOME_PRICE_ID\(\) : HOME_STANDARD_PRICE_ID\(\)/.test(H));
  ok('founders: counted as DISTINCT people marked founder', /\.eq\('founder', true\)/.test(H) && /people\.add\(r\.user_id\)/.test(H) && /return people\.size;/.test(H));
  ok('founders: the webhook stores founder from the subscription metadata', /founder: sub\.metadata\?\.founder === 'true',/.test(H));
  return c;
}

const MUTANTS = [
  ['model', 'every inspector gets 40 on the intro price', s => s.replace("return seatPriceKey === PRICE_KEY.intro ? PER_SEAT.intro : PER_SEAT.full;", "return PER_SEAT.full;")],
  ['model', 'overage counted from zero', s => s.replace("included == null ? 0 : Math.max(0, Math.floor(used) - Math.floor(included));", "included == null ? 0 : Math.floor(used);")],
  ['server', 'extra inspections billed on every invoice', s => s.replace("if (inv.status !== 'draft' || inv.billing_reason !== 'subscription_cycle') return 0;", "if (inv.status !== 'draft') return 0;")],
  ['server', 'extra inspections added twice', s => s.replace("if (lines.data.some(l => l.metadata?.ledrix === 'extra_inspections')) return 0;", "")],
  ['server', 'the seat price is not recorded', s => s.replace("    seat_price_key: item?.price?.lookup_key ?? null,\n", "")],
  ['webhook', 'renewals never get extra inspections', s => s.replace("await billExtraInspections(s, inv, subId);", "")],
  ['model', 'launch starts at $119', s => s.replace(`  return PRICE_KEY.intro;                       // launch`, `  return PRICE_KEY.full;                       // launch`)],
  ['model', 'early steps up too', s => s.replace(`export const stepsUp = (kind: PlanKind | null | undefined) => kind === 'launch';`, `export const stepsUp = (kind: PlanKind | null | undefined) => kind === 'launch' || kind === 'early';`)],
  ['model', 'a 3-month intro', s => s.replace(`export const LAUNCH_INTRO_MONTHS = 6;`, `export const LAUNCH_INTRO_MONTHS = 3;`)],
  ['model', 'no 48-hour rule', s => s.replace(`t - nowMs < 48 * 3600 * 1000`, `t - nowMs < 0`)],
  ['model', 'past_due counted as active', s => s.replace(`case 'past_due': case 'unpaid': return 'past_due';`, `case 'past_due': case 'unpaid': return 'active';`)],
  ['model', 'inspectors get the restart button', s => s.replace(`action: owner ? plan : undefined,`, `action: plan,`)],
  ['model', 'trial band ignores a card on file', s => s.replace(`if (p.state === 'trial' && owner && !p.subscribed) {`, `if (p.state === 'trial' && owner) {`)],
  ['webhook', 'no signature check', s => s.replace(`try { event = s.webhooks.constructEvent(raw, req.headers.get('stripe-signature') ?? '', WEBHOOK_SECRET); }\n  catch { return NextResponse.json({ error: 'bad signature' }, { status: 400 }); }`, `event = JSON.parse(raw);`)],
  ['webhook', 'parsed body instead of raw', s => s.replace(`const raw = await req.text();`, `const raw = JSON.stringify(await req.json());`)],
  ['webhook', 'no launch step', s => s.replace(`if (plan) await scheduleLaunchStep(s, sub, plan.kind);`, ``)],
  ['server', 'the shared STRIPE_SECRET_KEY', s => s.replace(`process.env.LEDRIX_STRIPE_SECRET_KEY`, `process.env.STRIPE_SECRET_KEY`)],
  ['checkout', 'anyone can check out', s => s.replace(`  if (!who.owner) return fail('Only the company owner can add a payment method.', 403);\n`, ``)],
  ['checkout', 'one seat only', s => s.replace(`line_items: [{ price, quantity: seats }]`, `line_items: [{ price, quantity: 1 }]`)],
  ['portal', 'anyone opens the portal', s => s.replace(`  if (!who.owner) return fail('Only the company owner can manage billing.', 403);\n`, ``)],
  ['tabs', 'everyone sees Plan & billing', s => s.replace(`show: !!access.companyId && access.role === 'owner' }`, `show: !!access.companyId }`)],
  ['start', 'the page signs up by itself', s => s.replace(`import { redeemInviteCode } from '@/lib/billing/api';`, `import { redeemInviteCode } from '@/lib/billing/api';\nconst x = () => workspace.auth.signUp({ email: '', password: '' });`)],
  ['signup', 'no company made at sign-up', s => s.replace(`workspace.rpc('create_my_company', { p_name: name.trim() })`, `Promise.resolve({ error: null })`)],
  ['signup', 'a session taken from the link', s => s.replace(`/** The signed-in person's company, if they have one yet. */`, `export const adopt = (h: any) => workspace.auth.setSession(h);\n/** The signed-in person's company, if they have one yet. */`)],
  ['start', 'the code is never checked', s => s.replace(`try { await verifySignupCode(addr, otp); } catch (e) { setErr((e as Error).message); return; }`, ``)],
  ['signup', 'the link lands on the form again', s => s.replace("/app/login?confirmed=1&next=${encodeURIComponent('/app/start')}", "/app/start")],
  ['webhook', 'home subscription events fall into company plans', s => s.replace(`        if (isHomeSubscription(sub)) { await applyHomeSubscription(await s.subscriptions.retrieve(sub.id)); break; }\n`, ``)],
  ['home', 'one home row per person', s => s.replace(`{ onConflict: 'stripe_subscription_id' }`, `{ onConflict: 'user_id' }`)],
  ['homeCheckout', 'the subscription is not tagged', s => s.replace(`subscription_data: { metadata: meta, ...(trialEnd ? { trial_end: trialEnd } : {}) },`, ``)],
  ['homeCheckout', 'any home at all', s => s.replace(`homeCaller(req, homeId)`, `homeCaller(req)`)],
  ['homeClient', 'a price written in the page', s => s.replace(`{sub?.price || price?.amount}`, `$4.99`)],
  ['homeModel', 'a 30-day window', s => s.replace(`export const HOME_FREE_DAYS = 90;`, `export const HOME_FREE_DAYS = 30;`)],
  ['homeModel', 'the LATEST claim starts the window (re-claim renews)', s => s.replace(`if (Number.isFinite(t) && t < first) first = t;`, `if (Number.isFinite(t) && (first === Infinity || t > first)) first = t;`)],
  ['homeModel', 'an ended window still counts', s => s.replace(`return Number.isFinite(t) && t > p.nowMs ? new Date(t).toISOString() : null;`, `return Number.isFinite(t) ? new Date(t).toISOString() : null;`)],
  ['homeModel', 'the cap is 1,001', s => s.replace(`p.founderCount < FOUNDERS_CAP`, `p.founderCount <= FOUNDERS_CAP`)],
  ['homeModel', 'no standard price after the founders', s => s.replace(`return p.hasStandard ? 'standard' : null;`, `return 'founder';`)],
  ['homeModel', 'founders full, standard missing → founders’ price anyway', s => s.replace(`return p.hasStandard ? 'standard' : null;`, `return p.hasStandard ? 'standard' : 'founder';`)],
  ['homeModel', 'a founder loses it past the cap', s => s.replace(`if (p.alreadyFounder || p.founderCount < FOUNDERS_CAP)`, `if (p.founderCount < FOUNDERS_CAP)`)],
  ['home', 'an ended tenure’s claims count', s => s.replace(`.not('activated_at', 'is', null).is('ended_at', null).maybeSingle()`, `.not('activated_at', 'is', null).maybeSingle()`)],
  ['home', 'founder never stored', s => s.replace(`    founder: sub.metadata?.founder === 'true',\n`, ``)],
  ['home', 'founders counted as rows, not people', s => s.replace(`for (const r of (data as { user_id: string }[] | null) ?? []) people.add(r.user_id);`, `people.add(String(from));`)],
  ['homeCheckout', 'trial_end even under 48 h', s => s.replace(`const trialEnd = checkoutTrialEnd(laterEnd(await homeFreeWindow(homeId), await giftWindowFor(who.userId, who.email)), Date.now());`, `const w = await homeFreeWindow(homeId); const trialEnd = w ? Math.floor(Date.parse(w) / 1000) : undefined;`)],
  ['homeCheckout', 'no trial in the window (pays twice)', s => s.replace(`subscription_data: { metadata: meta, ...(trialEnd ? { trial_end: trialEnd } : {}) },`, `subscription_data: { metadata: meta },`)],
  ['homeCheckout', 'always the founders’ price', s => s.replace(`line_items: [{ price: priceIdFor(tier), quantity: 1 }]`, `line_items: [{ price: HOME_PRICE_ID(), quantity: 1 }]`)],
  ['homeCheckout', 'checks out with no price', s => s.replace(`  if (!tier) return fail('Not available yet.', 503);\n`, ``)],
  ['homeSub', 'the free window never turns it on', s => s.replace(`active: a.active, available: true`, `available: true`)],
  ['homeClient', 'a free window shown as subscribed', s => s.replace(`(!!sub?.active && sub.source === 'subscription')`, `!!sub?.active`)],
  ['api', 'the browser writes the plan', s => s.replace(`export async function redeemInviteCode`, `export const pay = () => workspace.from('company_plans').update({ status: 'active' });\nexport async function redeemInviteCode`)],
];

const base = await run(SRC); let bad = 0;
for (const [name, v] of base) { console.log(`  ${v ? '✓' : '✗'} ${name}`); if (!v) bad++; }
console.log('mutations'); let caught = 0;
for (const [file, name, f] of MUTANTS) {
  const mut = f(SRC[file]); if (mut === SRC[file]) { console.log(`  ✗ ${name}: anchor not found`); bad++; continue; }
  let killed; try { killed = (await run({ ...SRC, [file]: mut })).some(([, v]) => !v); } catch { killed = true; }
  console.log(`  ${killed ? '✓' : '✗'} ${name} ${killed ? 'caught' : 'NOT caught'}`); if (killed) caught++; else bad++;
}
console.log(`\n${bad ? '✗' : '✓'} verify-billing: ${base.filter(([, v]) => v).length}/${base.length} checks, ${caught}/${MUTANTS.length} mutations caught`);
process.exit(bad ? 1 : 0);
