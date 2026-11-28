#!/usr/bin/env node
// verify-home-gifts — Ledrix Home "Give 3 months free" and the "Ledrix caught this" share page (owner 2026-11-28,
// mockup boards 8–11 "approved"; SQL #167, ledrix-app supabase_home_gifts.sql).
//   §1 lib/billing/giftModel.ts EXECUTED: 5 gifts a calendar year (Boise), 90 days, no self-gift, one gift per person,
//      first names only, the giver's status words, the code alphabet.
//   §2 the wiring, read as text: the year count is since Jan 1; one gift per email is the database's unique index and the
//      route maps its conflict; the giver's answer carries { name, status } only, and SQL grants the giver no
//      recipient_email; a gift turns Ledrix Home Intelligence on with source 'gift' (lib/billing/homeModel.ts EXECUTED
//      for the precedence subscription > inspection > gift and freeUntil = the later window); checkout defers billing.
//   §3 /c "Ledrix caught this" (lib/caught.ts EXECUTED): the wording by kind, every param cleaned and capped, and the page
//      and its preview image import nothing that can read a database or the network.
// The SQL file lives in the app checkout (../ledrix-app or LEDRIX_APP); without it the SQL checks are skipped and say so.
// Mutants edit COPIES in memory; every one must be caught.
import { readFileSync, writeFileSync, mkdtempSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { stripTypeScriptTypes } from 'node:module';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const SQL_PATH = join(resolve(ROOT, process.env.LEDRIX_APP || '../ledrix-app'), 'supabase_home_gifts.sql');
const HAVE_SQL = existsSync(SQL_PATH);
const SRC = {
  giftModel: read('lib/billing/giftModel.ts'), gifts: read('lib/billing/gifts.ts'), homeModel: read('lib/billing/homeModel.ts'),
  giftsRoute: read('app/api/home/gifts/route.ts'), redeem: read('app/api/home/gifts/redeem/route.ts'),
  homeSub: read('app/api/home/subscription/route.ts'), homeCheckout: read('app/api/home/subscribe/checkout/route.ts'),
  giftPage: read('app/g/[code]/page.tsx'), giftClient: read('app/g/[code]/GiftClient.tsx'), giftLayout: read('app/g/layout.tsx'),
  caught: read('lib/caught.ts'), caughtPage: read('app/c/page.tsx'), caughtOg: read('app/c/og/route.tsx'),
  sql: HAVE_SQL ? readFileSync(SQL_PATH, 'utf8') : '',
};
let n = 0;
async function load(src) {
  const dir = mkdtempSync(join(tmpdir(), 'gifts-')); const f = join(dir, `m${n++}.mjs`);
  writeFileSync(f, stripTypeScriptTypes(src)); return import(pathToFileURL(f).href);
}

async function run(src) {
  const c = []; const ok = (name, v) => c.push([name, !!v]);
  const g = await load(src.giftModel), hm = await load(src.homeModel), k = await load(src.caught);
  const DAY = 24 * 3600 * 1000, NOW = Date.parse('2027-01-15T12:00:00Z');

  // §1 five a calendar year
  ok('5 gifts a year', g.GIFTS_PER_YEAR === 5 && g.giftsLeft(0) === 5 && g.giftsLeft(4) === 1 && g.giftsLeft(5) === 0);
  ok('never below 0 left', g.giftsLeft(9) === 0);
  ok('0 left → refused', g.redeemRefusal({ email: 'a@b.co', giverEmail: 'g@b.co', alreadyGifted: false, left: 0 }) !== null);
  ok('1 left → allowed', g.redeemRefusal({ email: 'a@b.co', giverEmail: 'g@b.co', alreadyGifted: false, left: 1 }) === null);
  ok('the year starts Jan 1 in Boise (07:00 UTC)', g.giftYearStart(NOW) === Date.parse('2027-01-01T07:00:00Z'));
  ok('Dec 31 evening in Boise is still last year', g.giftYearStart(Date.parse('2027-01-01T03:00:00Z')) === Date.parse('2026-01-01T07:00:00Z'));
  ok('the route counts only gifts since the year began', /\.eq\('giver', giver\)\.gte\('created_at', new Date\(giftYearStart\(nowMs\)\)\.toISOString\(\)\)/.test(src.gifts)
    && /return giftsLeft\(count \?\? 0\)/.test(src.gifts));
  ok('redeem checks what is left for the LINK’s giver', /left: await giftsLeftFor\(link\.giver\)/.test(src.redeem));
  // one per recipient, ever
  ok('already gifted → refused', g.redeemRefusal({ email: 'a@b.co', giverEmail: 'g@b.co', alreadyGifted: true, left: 5 }) !== null);
  ok('redeem looks the email up before inserting, and maps the unique conflict', /from\('home_gifts'\)\.select\('id'\)\.eq\('recipient_email', email\)\.maybeSingle\(\)/.test(src.redeem)
    && /alreadyGifted: !!had/.test(src.redeem) && /error\?\.code === '23505'\) return fail\('That email already has a Ledrix Home gift\.', 409\)/.test(src.redeem));
  ok('emails are lower-cased', g.cleanEmail('  Pat@Example.COM ') === 'pat@example.com' && g.cleanEmail('nope') === null && g.cleanEmail('a@b.co,c@d.co') === null);
  if (HAVE_SQL) {
    ok('SQL: unique(recipient_email) — one gift per person ever', /constraint home_gifts_recipient_email_key unique \(recipient_email\)/.test(src.sql));
    ok('SQL: recipient_email stored lower-case', /check \(recipient_email = lower\(recipient_email\)\)/.test(src.sql));
  }
  // no self-gift
  ok('own email → refused (any case)', g.redeemRefusal({ email: 'me@x.co', giverEmail: ' ME@x.co', alreadyGifted: false, left: 5 }) !== null);
  ok('redeem passes the giver’s auth email', /giverEmail: giver\?\.user\?\.email \?\? null/.test(src.redeem) && /auth\.admin\.getUserById\(link\.giver\)/.test(src.redeem));
  ok('redeem also refuses when the email’s account IS the giver', /if \(recipientUser && recipientUser === link\.giver\) return fail/.test(src.redeem));
  // 90 days
  ok('a gift is 90 days', g.GIFT_DAYS === 90 && Date.parse(g.giftFreeUntil(NOW)) - NOW === 90 * DAY);
  ok('redeem stores free_until = giftFreeUntil(now)', /const freeUntil = giftFreeUntil\(Date\.now\(\)\);/.test(src.redeem) && /free_until: freeUntil/.test(src.redeem));
  // the giver never sees the recipient's email
  ok('first name from the profile', g.firstName('pat smith', 'x@y.co') === 'Pat');
  ok('first name from the email: letters before the first non-letter, capitalised', g.firstName(null, 'kelly.smith7@example.com') === 'Kelly' && g.firstName('', 'jo@x.co') === 'Jo');
  ok('never the email', !g.firstName(null, 'kelly.smith7@example.com').includes('@') && !/smith|example/i.test(g.firstName(null, 'kelly.smith7@example.com')) && g.firstName(null, '7@x.co') === 'Someone');
  const ans = src.giftsRoute.slice(src.giftsRoute.indexOf('const given = '));
  ok('the giver’s answer is { name, status } only', /const given = gifts\.map\(g => \(\{\n\s*name: firstName\([^\n]*\),\n\s*status: giftStatus\([^\n]*\),\n\s*\}\)\);/.test(src.giftsRoute)
    && /NextResponse\.json\(\{ code: link\.code, url: `\$\{GIFT_SITE\}\/g\/\$\{link\.code\}`, left, given \}/.test(src.giftsRoute)
    && !/recipient_email|recipient_user|\.id\b/.test(ans.slice(ans.indexOf('}));'))));
  if (HAVE_SQL) {
    ok('SQL: the giver may select only id, code, giver, created_at, free_until of their gifts', /grant select \(id, code, giver, created_at, free_until\) on public\.home_gifts to authenticated;/.test(src.sql)
      && !/grant select on public\.home_gifts to/.test(src.sql) && /revoke all on public\.home_gifts from anon, authenticated;/.test(src.sql));
    ok('SQL: RLS — own link, own gifts, no writes', /create policy home_gifts_select_own on public\.home_gifts\s+for select to authenticated using \(giver = auth\.uid\(\)\)/.test(src.sql)
      && /create policy home_gift_links_select_own on public\.home_gift_links\s+for select to authenticated using \(giver = auth\.uid\(\)\)/.test(src.sql)
      && src.sql.split('\n').filter(l => /^\s*grant /i.test(l)).every(l => /^\s*grant select( \([a-z_, ]+\))? on public\.home_gift(s|_links) to authenticated;\s*$/.test(l)) && /enable row level security/.test(src.sql));
  }
  // status words
  ok('status: subscribed wins', g.giftStatus({ subscribed: true, opened: true, freeUntil: null, nowMs: NOW }) === 'subscribed');
  ok('status: using = signed in + still running', g.giftStatus({ subscribed: false, opened: true, freeUntil: new Date(NOW + DAY).toISOString(), nowMs: NOW }) === 'using');
  ok('status: not signed in → not_opened', g.giftStatus({ subscribed: false, opened: false, freeUntil: new Date(NOW + DAY).toISOString(), nowMs: NOW }) === 'not_opened');
  // the code
  const codes = Array.from({ length: 200 }, (_, i) => g.makeGiftCode((m) => (i * 7 + 3) % m));
  ok('codes: 6 characters, no 0 O 1 I L', codes.every(s => s.length === 6 && !/[0O1IL]/.test(s)) && g.GIFT_CODE_LENGTH === 6);
  ok('codes: made on the server with crypto randomInt', /import \{ randomInt \} from 'node:crypto';/.test(src.gifts) && /makeGiftCode\(randomInt\)/.test(src.gifts));
  ok('codes: 5–6 chars cleaned upper-case, others refused', g.cleanGiftCode('ab2cd') === 'AB2CD' && g.cleanGiftCode('ABCD') === null && g.cleanGiftCode('ABCDE0') === null && g.cleanGiftCode('ABCDEFG') === null);

  // §2 gift → active
  const GE = new Date(NOW + 30 * DAY).toISOString(), WE = new Date(NOW + 10 * DAY).toISOString(), PAST = new Date(NOW - DAY).toISOString();
  const a1 = hm.homeAccess({ subscribed: false, windowEnd: null, giftEnd: GE, nowMs: NOW });
  ok('a running gift alone → active, source gift, freeUntil = its end', a1.active && a1.source === 'gift' && a1.freeUntil === GE);
  const a2 = hm.homeAccess({ subscribed: false, windowEnd: WE, giftEnd: GE, nowMs: NOW });
  ok('inspection AND gift → source inspection, freeUntil the LATER end', a2.active && a2.source === 'inspection' && a2.freeUntil === GE);
  const a3 = hm.homeAccess({ subscribed: true, windowEnd: null, giftEnd: GE, nowMs: NOW });
  ok('subscribed with a gift → source subscription, freeUntil still shown', a3.active && a3.source === 'subscription' && a3.freeUntil === GE);
  const a4 = hm.homeAccess({ subscribed: false, windowEnd: null, giftEnd: PAST, nowMs: NOW });
  ok('an ended gift → off', !a4.active && a4.source === null && a4.freeUntil === null);
  ok('no gift param → as before', hm.homeAccess({ subscribed: false, windowEnd: WE, nowMs: NOW }).source === 'inspection');
  ok('/api/home/subscription reads the gift (with or without ?home) and passes it', /const giftEnd = giftsConfigured\(\) \? await giftWindowFor\(who\.userId, who\.email\) : null;/.test(src.homeSub)
    && (src.homeSub.match(/windowEnd, giftEnd, nowMs: Date\.now\(\)/g) || []).length === 2);
  ok('the gift is found by user, else by email — and recipient_user set on first sight', /\.eq\('recipient_user', userId\)/.test(src.gifts)
    && /if \(!g\.recipient_user\) await db\.from\('home_gifts'\)\.update\(\{ recipient_user: userId \}\)\.eq\('id', g\.id\)\.is\('recipient_user', null\)/.test(src.gifts));
  ok('checkout defers billing to the later of the home’s and the gift’s window (≥48 h rule)', /checkoutTrialEnd\(laterEnd\(await homeFreeWindow\(homeId\), await giftWindowFor\(who\.userId, who\.email\)\), Date\.now\(\)\)/.test(src.homeCheckout));
  ok('laterEnd picks the later', hm.laterEnd(WE, GE, null) === GE && hm.laterEnd(null, undefined) === null);
  ok('redeem is rate-limited per IP', /allow\(`gift-redeem:\$\{clientIp\(req\)\}`, 10, 10 \* 60 \* 1000\)/.test(src.redeem));
  ok('the gift page is noindex', /robots: \{ index: false, follow: false \}/.test(src.giftLayout));
  ok('the gift page reads the price, never writes one', /homeOfferForPage\(\)/.test(src.giftPage) && !/\$\d/.test(src.giftPage + src.giftClient));
  ok('referral count stays possible: home_gifts.giver', HAVE_SQL ? /giver\s+uuid not null,/.test(src.sql) : true);

  // §3 /c
  const card = (q) => k.caughtCard(q);
  const f = card({ k: 'freeze', r: 'Crawlspace', v: '34', u: '°F', lo: '48', hi: '55', t: '2:14 am' });
  ok('/c freeze: the mockup’s preview', f.title === 'Ledrix caught a freeze in our crawlspace at 2:14 am' && f.line === '34°, when it’s usually 48–55°.');
  ok('/c water', card({ k: 'water', r: 'Basement' }).title === 'Ledrix caught likely water in our basement');
  ok('/c heat', card({ k: 'heat', r: 'Attic' }).title === 'Ledrix caught our attic overheating');
  ok('/c offline', card({ k: 'offline', r: 'Garage' }).title === 'Ledrix caught a sensor going quiet in our garage');
  ok('/c hub', card({ k: 'hub', r: 'Kitchen' }).title === 'Ledrix caught our hub going quiet');
  ok('/c unknown kind → generic', card({ k: 'fire', r: 'Kitchen' }).title === 'Ledrix caught something at home' && card({}).kind === null);
  ok('/c humidity in %', card({ k: 'water', r: 'Bath', v: '82', u: '%', lo: '40', hi: '55' }).line === '82%, when it’s usually 40–55%.');
  const long = card({ k: 'freeze', r: 'a'.repeat(300), d: 'b '.repeat(300) });
  ok('/c room capped at 40, what-they-did at 80', long.title.length <= 'Ledrix caught a freeze in our '.length + 40 && long.line.length <= 81);
  const leak = card({ k: 'freeze', r: '123 Main St $500 <b>', d: 'Paid $1,200 to bob@x.co', v: '$34' });
  ok('/c no digits, $, @ or markup from free text; bad numbers dropped', !/[0-9$@<>]/.test(leak.title + leak.line));
  ok('/c a bad time is dropped', !/at/.test(card({ k: 'hub', t: '<script>' }).title.replace('caught', '')) && card({ k: 'hub', t: '99:99' }).title === 'Ledrix caught our hub going quiet');
  ok('/c the image URL carries only cleaned params', card({ k: 'freeze', r: '9 Elm', evil: 'x' }).query === 'k=freeze&r=elm');
  ok('/c lib/caught.ts has no imports', !/^\s*import /m.test(src.caught));
  const pageImports = (s) => [...s.matchAll(/from '([^']+)'/g)].map(m => m[1]);
  ok('/c page and image import only next, react and lib/caught', [...pageImports(src.caughtPage), ...pageImports(src.caughtOg)].every(p => ['next', 'next/link', 'next/og', '@/lib/caught'].includes(p)));
  ok('/c never fetches, never reads a database, never stores', !/fetch\(|supabase|admin\(|cookies\(|localStorage|process\.env/.test(src.caughtPage + src.caughtOg + src.caught));
  return c;
}

const MUTANTS = [
  ['giftModel', '6 gifts a year', s => s.replace('export const GIFTS_PER_YEAR = 5;', 'export const GIFTS_PER_YEAR = 6;')],
  ['giftModel', 'the year starts at UTC midnight', s => s.replace('return Date.UTC(year, 0, 1, 7, 0, 0);', 'return Date.UTC(year, 0, 1, 0, 0, 0);')],
  ['gifts', 'every gift ever counts toward the 5', s => s.replace(".eq('giver', giver).gte('created_at', new Date(giftYearStart(nowMs)).toISOString());", ".eq('giver', giver);")],
  ['giftModel', 'none left still allowed', s => s.replace('if (p.left <= 0) return', 'if (p.left < 0) return')],
  ['giftModel', 'a second gift to the same person', s => s.replace("if (p.alreadyGifted) return 'That email already has a Ledrix Home gift.';", '')],
  ['sql', 'no unique email in SQL', s => s.replace('constraint home_gifts_recipient_email_key unique (recipient_email)', 'constraint home_gifts_recipient_email_key check (true)')],
  ['redeem', 'the conflict is not mapped', s => s.replace("if (error?.code === '23505') return fail('That email already has a Ledrix Home gift.', 409);", '')],
  ['giftModel', 'self-gift allowed', s => s.replace("if (p.giverEmail && p.email === p.giverEmail.trim().toLowerCase()) return 'This is your own gift link — send it to someone else.';", '')],
  ['giftModel', 'self-gift check is case-sensitive', s => s.replace('p.email === p.giverEmail.trim().toLowerCase()', 'p.email === p.giverEmail')],
  ['redeem', 'the giver’s email never checked', s => s.replace('giverEmail: giver?.user?.email ?? null', 'giverEmail: null')],
  ['giftModel', '30 days', s => s.replace('export const GIFT_DAYS = 90;', 'export const GIFT_DAYS = 30;')],
  ['giftModel', 'the whole local part is the name', s => s.replace("const m = local.match(/^[A-Za-z]+/);", "const m = local ? [local] : null;")],
  ['giftsRoute', 'the giver gets the email', s => s.replace('    status: giftStatus(', '    email: g.recipient_email,\n    status: giftStatus(')],
  ['sql', 'the giver can select every column', s => s.replace('grant select (id, code, giver, created_at, free_until) on public.home_gifts to authenticated;', 'grant select on public.home_gifts to authenticated;')],
  ['sql', 'a giver can write gifts', s => s.replace('grant select on public.home_gift_links to authenticated;', 'grant select, insert on public.home_gift_links to authenticated;')],
  ['giftModel', 'using without signing in', s => s.replace('if (p.opened && Number.isFinite(end)', 'if (Number.isFinite(end)')],
  ['homeModel', 'a gift beats the inspection', s => s.replace("  if (inspection) return { active: true, source: 'inspection', freeUntil };\n  if (gift) return { active: true, source: 'gift', freeUntil };", "  if (gift) return { active: true, source: 'gift', freeUntil };\n  if (inspection) return { active: true, source: 'inspection', freeUntil };")],
  ['homeModel', 'a gift never turns it on', s => s.replace("  if (gift) return { active: true, source: 'gift', freeUntil };\n", '')],
  ['homeModel', 'freeUntil is the inspection’s only', s => s.replace('const freeUntil = laterEnd(inspection, gift);', 'const freeUntil = inspection ?? gift;')],
  ['homeSub', 'the subscription route ignores gifts', s => s.replace('const a = homeAccess({ subscribed: sum.active, windowEnd, giftEnd, nowMs: Date.now() });', 'const a = homeAccess({ subscribed: sum.active, windowEnd, nowMs: Date.now() });')],
  ['gifts', 'recipient_user never set', s => s.replace("  if (!g.recipient_user) await db.from('home_gifts').update({ recipient_user: userId }).eq('id', g.id).is('recipient_user', null);\n", '')],
  ['homeCheckout', 'checkout bills a gift now', s => s.replace('checkoutTrialEnd(laterEnd(await homeFreeWindow(homeId), await giftWindowFor(who.userId, who.email)), Date.now())', 'checkoutTrialEnd(await homeFreeWindow(homeId), Date.now())')],
  ['redeem', 'no rate limit', s => s.replace("  if (!allow(`gift-redeem:${clientIp(req)}`, 10, 10 * 60 * 1000)) return fail('Too many tries. Wait a few minutes and try again.', 429);\n", '')],
  ['caught', 'room cap 400', s => s.replace('export const ROOM_MAX = 40, DID_MAX = 80;', 'export const ROOM_MAX = 400, DID_MAX = 80;')],
  ['caught', 'digits and $ allowed in free text', s => s.replace("replace(/[^\\p{L}\\s.,'’\\-]/gu, '')", "replace(/[<>]/gu, '')")],
  ['caught', 'room not lower-cased', s => s.replace('cleanWords(one(sp.r), ROOM_MAX).toLowerCase()', 'cleanWords(one(sp.r), ROOM_MAX)')],
  ['caught', 'raw params in the image URL', s => s.replace('return { kind, title, line, query: q.toString() };', 'return { kind, title, line, query: new URLSearchParams(sp as Record<string, string>).toString() };')],
  ['caughtPage', 'the page reads the database', s => s.replace("import { caughtCard } from '@/lib/caught';", "import { caughtCard } from '@/lib/caught';\nimport { admin } from '@/lib/billing/server';")],
  ['caughtOg', 'the image fetches', s => s.replace('const c = caughtCard(sp);', "const c = caughtCard(sp); void fetch('https://x');")],
  ['caught', 'unknown kind says freeze', s => s.replace(": 'caught something at home';", ": `caught a freeze in our ${room}`;")],
];

const base = await run(SRC); let bad = 0;
if (!HAVE_SQL) console.log(`  · no ${SQL_PATH} — SQL checks skipped`);
for (const [name, v] of base) { console.log(`  ${v ? '✓' : '✗'} ${name}`); if (!v) bad++; }
console.log('mutations'); let caught = 0, ran = 0;
for (const [file, name, f] of MUTANTS) {
  if (file === 'sql' && !HAVE_SQL) { console.log(`  · ${name}: skipped (no SQL file)`); continue; }
  ran++;
  const mut = f(SRC[file]); if (mut === SRC[file]) { console.log(`  ✗ ${name}: anchor not found`); bad++; continue; }
  let killed; try { killed = (await run({ ...SRC, [file]: mut })).some(([, v]) => !v); } catch { killed = true; }
  console.log(`  ${killed ? '✓' : '✗'} ${name} ${killed ? 'caught' : 'NOT caught'}`); if (killed) caught++; else bad++;
}
console.log(`\n${bad ? '✗' : '✓'} verify-home-gifts: ${base.filter(([, v]) => v).length}/${base.length} checks, ${caught}/${ran} mutations caught`);
process.exit(bad ? 1 : 0);
