#!/usr/bin/env node
// verify-usage-alerts — the allowance emails (owner 2026-12-19, mockup DYYyuSuSao7uABqTPGu5hU "Mockup approved").
//   §1 lib/billing/usageEmail.ts EXECUTED: the 80% and 100% emails say what the mockup says — the count, the billing
//      month, how many are left, $5 each after, the next seat's price and inspections, who did how many (100% only), the
//      break-even, the plan link; a company name is escaped in the HTML.
//   §2 the daily job, read as text: refused without `Bearer $CRON_SECRET` (and when the secret is unset); it sends only
//      what usage_alerts_due() lists and marks an alert only when Resend took it; the seat price follows the price the
//      company is on; vercel.json runs it once a day.
//   §3 SQL #202 (ledrix-app supabase_usage_alerts.sql, when the checkout is beside this one), read as text: only a paying
//      company (not comp, a subscription, active or past due) gets an alert; one per company, month and level; 100%
//      supersedes an unsent 80%; the table and functions are the service role's alone.
// Mutants edit COPIES in memory; every one must be caught.
import { readFileSync, writeFileSync, mkdtempSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { stripTypeScriptTypes } from 'node:module';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const APP = process.env.LEDRIX_APP ? process.env.LEDRIX_APP : join(ROOT, '..', 'ledrix-app');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const SQL_PATH = join(APP, 'supabase_usage_alerts.sql');
const SRC = {
  email: read('lib/billing/usageEmail.ts'), route: read('app/api/billing/usage-alerts/route.ts'), vercel: read('vercel.json'),
  sql: existsSync(SQL_PATH) ? readFileSync(SQL_PATH, 'utf8') : null,
};
if (!SRC.sql) console.log('  · no ledrix-app checkout beside this one — §3 (the SQL) skipped');
let n = 0;
async function load(src) {
  const dir = mkdtempSync(join(tmpdir(), 'usage-')); const f = join(dir, `e${n++}.mjs`);
  writeFileSync(f, stripTypeScriptTypes(src)); return import(pathToFileURL(f).href);
}
const strip = s => s.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '');
const sqlStrip = s => s.replace(/--[^\n]*/g, '');

async function run(src) {
  const c = []; const ok = (name, v) => c.push([name, !!v]);
  // §1
  const m = await load(src.email);
  const URL = 'https://www.ledrixlabs.com/app/company/plan';
  const base = { company: 'Greand', periodFrom: '2026-12-11T07:00:00Z', periodTo: '2027-01-11T07:00:00Z', seats: 3, perSeat: 30, seatCents: 9900, overageCents: 500,
    byInspector: [{ name: 'Kelly', n: 41 }, { name: 'Dana', n: 30 }, { name: 'Sam', n: 19 }] };
  const e80 = m.usageEmail({ ...base, level: 80, used: 72, included: 90 }, URL);
  ok('80%: the subject and heading give the count ("Greand has used 72 of 90 inspections this month")',
    e80.subject === 'Greand has used 72 of 90 inspections this month' && e80.text.startsWith('72 of 90 inspections used'));
  ok('80%: the billing month (end shown as its last day) and who shares it', e80.text.includes('Dec 11 – Jan 10 · shared by your 3 inspectors'));
  ok('80%: what is left, $5 each after, work never stops', e80.text.includes('Your team has 18 inspections left this month. After that, each inspection is $5 and goes on your next bill. Inspections never stop.'));
  ok('80%: the next seat at this company\'s price ("A 4th inspector adds 30 inspections for $99")', e80.text.includes('Busy month? A 4th inspector adds 30 inspections for $99.'));
  // A Stripe month ends at a time of day (00:42 UTC = the evening before, in Mountain time): that evening is its last day.
  const stripeMonth = m.usageEmail({ ...base, periodFrom: '2026-12-11T00:42:17Z', periodTo: '2027-01-11T00:42:17Z', level: 100, used: 90, included: 90 }, URL);
  ok('a month ending in the evening keeps that day as its last (Dec 10 – Jan 10, billed Jan 10)', stripeMonth.text.includes('Dec 10 – Jan 10 ·')
    && stripeMonth.text.includes('from here to Jan 10 is $5, added to your bill on Jan 10.'));
  ok('80%: no list of who did how many; the once-a-month line; the plan link', !e80.text.includes('Kelly: 41') && e80.text.includes('You get this once a month at 80%')
    && e80.text.includes(URL) && e80.html.includes(`href="${URL}"`));
  const e100 = m.usageEmail({ ...base, level: 100, used: 90, included: 90 }, URL);
  ok('100%: "Greand has used all 90 inspections this month"; work goes on, $5 each to the last day, billed on the next bill day',
    e100.subject === 'Greand has used all 90 inspections this month' && e100.text.startsWith('All 90 inspections used')
    && e100.text.includes('Keep working as usual. Each inspection from here to Jan 10 is $5, added to your bill on Jan 11.') && !e100.text.includes('So far'));
  ok('100%: who did how many, as on Plan & billing', e100.text.includes('Kelly: 41\nDana: 30\nSam: 19') && e100.html.includes('>Kelly</td>'));
  ok('100%: another inspector is cheaper past 20 extra ($99 / $5), 30 more for $99', e100.text.includes('another inspector is cheaper past 20 extra inspections a month: 30 more for $99.'));
  ok('100%: amber meter, no once-a-month line', e100.html.includes('#b86e00') && !e100.text.includes('You get this once a month') && !e80.html.includes('#b86e00'));
  const over = m.usageEmail({ ...base, level: 100, used: 97, included: 90 }, URL);
  ok('100% sent after more were done: "So far that\'s 7 past it: $35."', over.text.includes("So far that's 7 past it: $35."));
  const full = m.usageEmail({ ...base, level: 100, used: 40, included: 40, seats: 1, perSeat: 40, seatCents: 14900, byInspector: [{ name: 'Kelly', n: 40 }] }, URL);
  ok('the full price: past 30 extra ($149 / $5), 40 more for $149; one seat reads "for your inspector"',
    full.text.includes('cheaper past 30 extra inspections a month: 40 more for $149.') && full.text.includes('· for your inspector'));
  const one = m.usageEmail({ ...base, level: 80, used: 32, included: 40, seats: 1, perSeat: 40, seatCents: 14900 }, URL);
  ok('one seat at 80%: "A 2nd inspector adds 40 inspections for $149"; one left is "1 inspection"',
    one.text.includes('A 2nd inspector adds 40 inspections for $149.') && m.usageEmail({ ...base, level: 80, used: 89, included: 90 }, URL).text.includes('has 1 inspection left'));
  const nth = (seats) => m.usageEmail({ ...base, level: 80, used: 1, included: 90, seats }, URL).text.match(/A (\d+\w\w) inspector/)?.[1];
  ok('the next seat reads 3rd, 4th, 11th, 12th, 21st, 22nd', nth(2) === '3rd' && nth(3) === '4th' && nth(10) === '11th' && nth(11) === '12th' && nth(20) === '21st' && nth(21) === '22nd');
  const bad100 = m.usageEmail({ ...base, level: 100, used: 90, included: 90, byInspector: [{ name: '<i>x</i>', n: 3 }] }, URL);
  ok('inspector names are text in the HTML, never markup', !bad100.html.includes('<i>x</i>') && bad100.html.includes('&lt;i&gt;x&lt;/i&gt;'));

  // §2
  const rt = strip(src.route);
  ok('the job is refused without Bearer $CRON_SECRET, and when the secret is unset',
    /const secret = process\.env\.CRON_SECRET \?\? '';/.test(rt) && rt.includes("if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });"));
  ok('it sends only what usage_alerts_due() lists, to that row\'s owner email', rt.includes("await db.rpc('usage_alerts_due')") && rt.includes('to: d.email,') && !/\.from\('usage_alerts'\)/.test(rt));
  ok('an alert is marked only when Resend took it; a failed send stays for tomorrow',
    rt.includes("if (r?.ok) { await db.rpc('mark_usage_alert', { p_id: d.id, p_error: null }); sent++; }") && /else failed\+\+;/.test(rt)
    && (rt.match(/mark_usage_alert/g) ?? []).length === 2);
  ok('the seat price follows the price the company is on (else launch / early start on the intro)',
    rt.includes("const intro = d.seat_price_key ? d.seat_price_key === PRICE_KEY.intro : d.kind === 'launch' || d.kind === 'early';")
    && rt.includes('seatCents: intro ? INTRO_CENTS : FULL_CENTS, overageCents: OVERAGE_CENTS'));
  let cron = null; try { cron = JSON.parse(src.vercel).crons ?? null; } catch { cron = null; }
  ok('vercel.json runs the job once a day', Array.isArray(cron) && cron.some(x => x.path === '/api/billing/usage-alerts' && /^\d+ \d+ \* \* \*$/.test(x.schedule)));

  // §3
  if (src.sql) {
    const q = sqlStrip(src.sql);
    ok('SQL: only a paying company gets an alert (not comp, a subscription, active or past due) — when written and when sent',
      q.includes("if not found or cp.kind = 'comp' or cp.stripe_subscription_id is null or cp.status not in ('active', 'past_due') then")
      && q.includes("and cp.kind <> 'comp' and cp.stripe_subscription_id is not null and cp.status in ('active', 'past_due')"));
    ok('SQL: one alert per company, billing month and level; 80 at 80% of the shared total, 100 at the total',
      q.includes('unique (company_id, period_start, level)') && q.includes('if n >= inc then') && q.includes('elsif n * 100 >= inc * 80 then')
      && q.includes('inc := ps * public.company_seat_count(new.company_id);'));
    ok('SQL: reaching 100% supersedes an unsent 80% (one email, the newer one)',
      q.includes("update public.usage_alerts set sent_at = now(), error = 'superseded by 100%'") && q.includes("and level = 80 and sent_at is null"));
    ok('SQL: the table and functions belong to the service role',
      q.includes('revoke all on public.usage_alerts from public, anon, authenticated;') && q.includes('grant execute on function public.usage_alerts_due() to service_role;')
      && q.includes('revoke all on function public.usage_alerts_due() from public, anon, authenticated;') && !/grant [^;]*to (anon|authenticated|public)/.test(q)
      && q.includes('revoke all on function public.mark_usage_alert(bigint, text) from public, anon, authenticated;') && q.includes('alter table public.usage_alerts enable row level security;'));
    ok('SQL: an alert is marked once (never re-sent)', q.includes('update public.usage_alerts set sent_at = now(), error = p_error where id = p_id and sent_at is null'));
  }
  return c;
}

const MUTANTS = [
  ['email', 'the 100% subject says "of"', s => s.replace('`${a.company} has used all ${a.included} inspections this month`', '`${a.company} has used ${a.used} of ${a.included} inspections this month`')],
  ['email', 'the last day is the bill day', s => s.replace('const period = periodWords(a), shared = sharedWords(a.seats), billDay = DAY(a.periodTo), lastDay = DAY(a.periodTo, 1);', 'const period = periodWords(a), shared = sharedWords(a.seats), billDay = DAY(a.periodTo), lastDay = DAY(a.periodTo);')],
  ['email', 'the period shows its exclusive end', s => s.replace('`${DAY(a.periodFrom)} – ${DAY(a.periodTo, 1)}`', '`${DAY(a.periodFrom)} – ${DAY(a.periodTo)}`')],
  ['email', 'left counts past the total', s => s.replace('left = Math.max(0, a.included - a.used)', 'left = a.included')],
  ['email', 'the next seat is numbered by seats', s => s.replace('const nth = ordinal(a.seats + 1);', 'const nth = ordinal(a.seats);')],
  ['email', 'the 12th-style ordinals break', s => s.replace("o === 1 ? 'st'", "o === 1 ? 'th'")],
  ['email', 'break-even rounds down', s => s.replace('Math.ceil(seatCents / overageCents)', 'Math.floor(seatCents / overageCents)')],
  ['email', 'the list of who did how many shows at 80%', s => s.replace('const rows = full ? a.byInspector.filter(r => r.n > 0) : [];', 'const rows = a.byInspector.filter(r => r.n > 0);')],
  ['email', 'no "so far" line past the total', s => s.replace("        + (over ? ` So far that's ${over} past it: ${money(over * a.overageCents)}.` : ''),\n", '')],
  ['email', 'an inspector name is markup', s => s.replace('${esc(r.name)}</td>', '${r.name}</td>')],
  ['email', '100% meter in black', s => s.replace("background:${full ? '#b86e00' : '#111'}", "background:#111")],
  ['email', 'one seat says "shared by your 1 inspectors"', s => s.replace("(seats > 1 ? `shared by your ${seats} inspectors` : 'for your inspector')", '`shared by your ${seats} inspectors`')],
  ['route', 'no secret, no check', s => s.replace("if (!secret || req.headers.get('authorization')", "if (secret && req.headers.get('authorization')")],
  ['route', 'a failed send is marked done', s => s.replace('    else failed++;', "    else { await db.rpc('mark_usage_alert', { p_id: d.id, p_error: 'x' }); failed++; }")],
  ['route', 'marked before Resend answers', s => s.replace("if (r?.ok) { await db.rpc('mark_usage_alert', { p_id: d.id, p_error: null }); sent++; }", "await db.rpc('mark_usage_alert', { p_id: d.id, p_error: null }); sent++;")],
  ['route', 'every company billed at the full seat price', s => s.replace('seatCents: intro ? INTRO_CENTS : FULL_CENTS', 'seatCents: FULL_CENTS')],
  ['route', 'the intro read from the kind alone', s => s.replace("const intro = d.seat_price_key ? d.seat_price_key === PRICE_KEY.intro : d.kind === 'launch' || d.kind === 'early';", "const intro = d.kind === 'launch' || d.kind === 'early';")],
  ['vercel', 'no daily run', s => s.replace('"path": "/api/billing/usage-alerts"', '"path": "/api/billing/usage"')],
  ['sql', 'a trial is emailed', s => s.replace("cp.status not in ('active', 'past_due') then", "cp.status not in ('active', 'past_due', 'trialing') then")],
  ['sql', 'comp companies are emailed', s => s.replace("if not found or cp.kind = 'comp' or ", 'if not found or ')],
  ['sql', 'the 80% line is 70%', s => s.replace('elsif n * 100 >= inc * 80 then', 'elsif n * 100 >= inc * 70 then')],
  ['sql', '100% leaves the 80% to send too', s => s.replace("    update public.usage_alerts set sent_at = now(), error = 'superseded by 100%'\n     where company_id = new.company_id and period_start = lower(pr) and level = 80 and sent_at is null;\n", '')],
  ['sql', 'an alert per inspection', s => s.replace('  unique (company_id, period_start, level)\n', '')],
  ['sql', 'the due list reachable by anyone signed in', s => s.replace('revoke all on function public.usage_alerts_due() from public, anon, authenticated;\ngrant execute on function public.usage_alerts_due() to service_role;', 'grant execute on function public.usage_alerts_due() to authenticated;\ngrant execute on function public.usage_alerts_due() to service_role;')],
  ['sql', 'a sent alert can be re-marked', s => s.replace('where id = p_id and sent_at is null', 'where id = p_id')],
];

const base = await run(SRC); let bad = 0;
for (const [name, v] of base) { console.log(`  ${v ? '✓' : '✗'} ${name}`); if (!v) bad++; }
console.log('mutations'); let caught = 0, tried = 0;
for (const [file, name, f] of MUTANTS) {
  if (SRC[file] == null) continue;
  tried++;
  const mut = f(SRC[file]); if (mut === SRC[file]) { console.log(`  ✗ ${name}: anchor not found`); bad++; continue; }
  let killed; try { killed = (await run({ ...SRC, [file]: mut })).some(([, v]) => !v); } catch { killed = true; }
  console.log(`  ${killed ? '✓' : '✗'} ${name} ${killed ? 'caught' : 'NOT caught'}`); if (killed) caught++; else bad++;
}
console.log(`\n${bad ? '✗' : '✓'} verify-usage-alerts: ${base.filter(([, v]) => v).length}/${base.length} checks, ${caught}/${tried} mutations caught`);
process.exit(bad ? 1 : 0);
