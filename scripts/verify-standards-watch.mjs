#!/usr/bin/env node
// verify-standards-watch — the monthly standards check and its two admin decisions (owner 2026-12-10, #178,
// artboard-StandardsWatch "Approved"). Read in source; each rule is then broken to prove the check can fail.
//   · only the scheduler runs the check (CRON_SECRET), monthly; the check only READS the library and records checks;
//   · a change emails the Ledrix admins; nothing reaches companies until the admin approves;
//   · only a Ledrix admin can send the owners' notice; it goes to owners of companies on that standard;
//   · the admin page is admin-only (is_ledrix_admin) and approving retires the old version before publishing the new.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFileSync(join(ROOT, p), 'utf8');
const SRC = { w: read('lib/standards/watch.ts'), cron: read('app/api/standards-check/route.ts'), notify: read('app/api/standards-notify/route.ts'),
  page: read('app/app/admin/standards/page.tsx') + read('lib/standards/admin.ts'), vercel: read('vercel.json') };
function checks(S) {
  const out = []; const ok = (n, v) => out.push([n, !!v]);
  ok('only the scheduler runs it: no CRON_SECRET or a wrong one is refused', S.cron.includes("if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'Not allowed.' }, { status: 401 });"));
  ok('monthly, on the 1st', /"path": "\/api\/standards-check", "schedule": "0 15 1 \* \*"/.test(S.vercel));
  ok('the check never changes the library — it only reads published versions and writes checks',
    !/operate_library_versions[^\n]*method: '(POST|PATCH|DELETE)'/.test(S.w) && S.w.includes("rest('operate_library_versions?status=eq.published") && S.w.includes("await rest('standard_checks', { method: 'POST'"));
  ok('a first check is a baseline; a change needs an earlier one', S.w.includes('changed: !!lastHash && changes.length > 0'));
  ok('a quote no longer on the page word for word is a change', S.w.includes("if (!text.includes(norm(e.quote))) {"));
  ok('a change (or a failed check) emails the admins', S.w.includes('const changed = out.filter(r => r.changed || r.error);') && S.w.includes('if (changed.length) await emailAdmins(changed);'));
  ok('only a Ledrix admin sends the owners\' notice', S.notify.includes("const isAdmin = await admin.from('ledrix_admins').select('user_id').eq('user_id', user.id).maybeSingle();") && S.notify.includes("if (!isAdmin.data) return fail(403,"));
  ok('…to owners of companies whose templates follow that standard', S.notify.includes(".contains('standards', [standard])") && S.notify.includes(".eq('role', 'owner')"));
  ok('the page is admin-only', S.page.includes("const a = await workspace.rpc('is_ledrix_admin');") && S.page.includes("if (!(await amLedrixAdmin())) { setState('denied'); return; }"));
  ok('approving retires the old version first, and puts it back if the new one fails',
    S.page.indexOf(".update({ status: 'retired' })") < S.page.indexOf(".insert({ standard: args.standard") && S.page.includes("if (current) await workspace.from('operate_library_versions').update({ status: 'published' }).eq('id', current.id);   // put it back"));
  return out;
}
let bad = 0; for (const [n, v] of checks(SRC)) { console.log(`  ${v ? '✓' : '✗'} ${n}`); if (!v) bad++; }
const MUT = [
  ['cron', "if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`)", 'if (false)'],
  ['vercel', '"0 15 1 * *"', '"0 15 * * *"'],
  ['w', 'changed: !!lastHash && changes.length > 0', 'changed: changes.length > 0'],
  ['w', 'if (changed.length) await emailAdmins(changed);', ''],
  ['notify', "if (!isAdmin.data) return fail(403,", "if (false) return fail(403,"],
  ['notify', ".eq('role', 'owner')", ''],
  ['page', "if (!(await amLedrixAdmin())) { setState('denied'); return; }", ''],
];
let caught = 0;
for (const [k, a, b] of MUT) { const next = SRC[k].replace(a, b); if (next === SRC[k]) { console.log(`  ✗ anchor missing: ${a}`); bad++; continue; }
  if (checks({ ...SRC, [k]: next }).some(([, v]) => !v)) caught++; else { console.log(`  ✗ mutant survived: ${a}`); bad++; } }
console.log(`\n${bad ? '✗' : '✓'} verify-standards-watch: ${checks(SRC).filter(([, v]) => v).length}/${checks(SRC).length} checks, ${caught}/${MUT.length} mutations caught`);
process.exit(bad ? 1 : 0);
