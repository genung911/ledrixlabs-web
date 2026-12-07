#!/usr/bin/env node
// verify-plan-web — the floor plan on the website (ledrix-app 2026-12-06, "Floor plan on the website": "Oh we can mention
// floor plan now… Building too"; desktop mockup JXnr2ncyMdQ4438GQJtBTy, "Approved").
//
//   node scripts/verify-plan-web.mjs        (LEDRIX_APP=<dir> for another app checkout; ALLOW_NO_APP=1 skips §1)
//
//   §1 PARITY: lib/plan/core/home/** are byte-identical copies of ledrix-app src/core/home/** (scripts/export-plan-bundle.mjs)
//   §2 EXECUTED: a drawing as the phone saves it (toFloorPlan) read back and built into 3D floors by the copied code —
//      rooms, walls, a window at its height, stairs climbing to the floor above, a stairwell where they arrive
//   §3 the HOUSE TAB: the drawing and the outline loaded; the 3D house built with the shared scene; edits saved as the
//      phone saves them (home_floor_plan); viewers get the house without the bar; mouse, wheel, keys
//   §4 mutations
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { registerHooks } from 'node:module';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const APP = process.env.LEDRIX_APP ?? join(ROOT, '..', 'ledrix-app');
const read = (f) => readFileSync(join(ROOT, f), 'utf8');
registerHooks({ resolve(spec, ctx, next) { if (/^\.\.?\//.test(spec) && !/\.[cm]?[jt]sx?$|\.json$/.test(spec)) return next(spec + '.ts', ctx); return next(spec, ctx); } });

const out = []; const ok = (name, c, d = '') => out.push({ name, pass: !!c, detail: d });
const FILES = ['drawnHouse.ts', 'drawPlan.ts', 'stairs.ts', 'walkPlan.ts', 'houseShape.ts', 'cutaway.ts', 'lidarHouse.ts', 'insideWalk.ts', 'floorPlan.ts',
  'house3d.ts', 'house3dScene.ts', 'houseSky.ts', 'houseTags.ts'];

// §1
if (process.env.ALLOW_NO_APP && !existsSync(APP)) ok('§1 skipped: no ledrix-app checkout (ALLOW_NO_APP)', true);
else {
  const diff = FILES.filter(f => !existsSync(join(APP, 'src/core/home', f)) || readFileSync(join(APP, 'src/core/home', f), 'utf8') !== read(`lib/plan/core/home/${f}`));
  ok('§1 every plan module on the website is the phone\'s, byte for byte (re-run ledrix-app scripts/export-plan-bundle.mjs when one changes)', !diff.length, diff.join(', '));
}

// §2 — the copied code, run.
const imp = (f) => import(pathToFileURL(join(ROOT, 'lib/plan/core/home', f)).href);
const [DP, DH, H3, ST] = await Promise.all([imp('drawPlan.ts'), imp('drawnHouse.ts'), imp('house3d.ts'), imp('stairs.ts')]);
// A 30 × 24 outline; a living room and stairs downstairs, a hall and the stairs' landing room upstairs.
const shape = { runs: [{ len: 30, dir: 0, items: [], feats: [{ f: 'hose_bib', at: 6 }] }, { len: 24, dir: 90, items: [], feats: [] }, { len: 30, dir: 180, items: [], feats: [] }, { len: 24, dir: 270, items: [], feats: [] }], parts: [] };
const HS = await imp('houseShape.ts');
const sh = HS.shapeFromRaw(shape);
const rooms = { main: [{ id: 'lr', name: 'Living room', kind: 'living', x: 0, y: 0, w: 20, d: 24 }, { id: 'st', name: 'Stairs', kind: 'stairs', x: 20, y: 12, w: 4, d: 12, stair: ST.STRAIGHT }],
  upper: [{ id: 'hl', name: 'Hall', kind: 'hall', x: 0, y: 0, w: 20, d: 24 }, { id: 'st2', name: 'Stairs 2', kind: 'stairs', x: 20, y: 12, w: 4, d: 12 }] };
const doors = { main: [{ id: 'w1', roomId: 'lr', side: 'B', at: 10, w: 5, kind: 'window', style: 'high' }] };
const fp = DP.toFloorPlan(rooms, 30, 24, 1, doors);
const back = { rooms: DP.fromFloorPlan(fp), doors: DP.doorsFromFloorPlan(fp) };
const levels = sh ? DH.drawnLevels(sh, back.rooms, back.doors) : [];
const house = H3.house3d(levels);
const glass = house.boxes.find(b => b.mat === 'glass' && b.open === 'w1');
ok('§2 the outline is read, the drawing round-trips (as the phone saves it), and the copied code builds two floors: rooms, walls, a high strip window at 6 to 7½ ft, steps climbing a storey, the stairwell open upstairs',
   !!sh && back.rooms.main.length === 2 && levels.map(l => l.key).join() === 'main,upper' && house.floors.some(f => f.name === 'Living room')
   && glass && Math.abs(glass.s[1] - 1.5) < 0.01 && Math.abs(glass.c[2] - 6.75) < 0.01
   && house.boxes.filter(b => b.mat === 'step').length >= 10 && Math.max(...house.boxes.filter(b => b.mat === 'step').map(b => b.s[1])) > 9 && !house.floors.some(f => f.name === 'Stairs 2'));

// §3 — the House tab, in source.
const SRC = { studio: read('components/plan/HouseStudio.tsx'), web: read('lib/plan/web.ts'), data: read('lib/hub/data.ts'), page: read('app/hub/house/page.tsx') };
function checks(s) {
  const c = [];
  c.push(['§3 the hub loads the drawing (home_floor_plan) and the outline (home_exterior) for the house',
    /if \(node === 'home_floor_plan'\) drawing = json\(value\);/.test(s.data) && /supabase\.from\('home_exterior'\)\.select\('payload'\)\.eq\('home_id', h\)\.maybeSingle\(\)/.test(s.data) && /drawing, exterior,/.test(s.data)]);
  c.push(['§3 the house is built by the shared code: the floors from the drawing (drawnLevels), the pieces (house3d), the meshes (buildScene)',
    /export const levelsOf = \(shape: Shape, draw: Drawing\) => drawnLevels\(shape, draw\.rooms, draw\.doors\);/.test(s.web) && /const pieces = useMemo\(\(\) => house3d\(levels, yard\), \[levels, yard\]\);/.test(s.studio) && /outsideFeats\(runsOf\(shape\), data\.wallSides\)/.test(s.studio)
    && /const bt = buildScene\(pieces, levels, \{ night, wx, still: false,/.test(s.studio)]);
  c.push(['§3 an edit saves the whole drawing as the phone does (toFloorPlan → home_floor_plan, upserted on home + node), with an undo step; ⌘Z and ⇧⌘Z',
    /const fp = toFloorPlan\(draw\.rooms, W, D, Date\.now\(\), draw\.doors\);/.test(s.web) && /node_id: FLOOR_PLAN_KEY/.test(s.web) && /\{ onConflict: 'home_id,node_id' \}/.test(s.web)
    && /setPast\(p => \[\.\.\.p\.slice\(-29\), draw\]\); setFuture\(\[\]\); setDraw\(next\); persist\(next\);/.test(s.studio) && /if \(\(e\.metaKey \|\| e\.ctrlKey\) && k === 'z' && editable\)/.test(s.studio)]);
  c.push(['§3 the House tab shows it when there is a drawing; someone who can only view gets the house without the bar or editing',
    /\{data\.drawing \? <HouseStudio data=\{data\} editable=\{data\.home\.level !== 'viewer'\} \/> : null\}/.test(s.page) && /\{editable \? <div role="toolbar" aria-label="Build"/.test(s.studio)
    && /\.\.\.\(editable \? c\.built\.openMeshes\.filter/.test(s.studio)]);
  c.push(['§3 mouse and keys: drag turns, the wheel zooms, a click picks or places on the wall under it, W A S D walks into walls that stop it',
    /c\.want\.yaw -= dx \* 0\.008;/.test(s.studio) && /c\.want\.dist = Math\.max\(diag \* 0\.25, Math\.min\(diag \* 4, c\.want\.dist \* \(1 \+ e\.deltaY \* 0\.0012\)\)\);/.test(s.studio)
    && /if \(wh && w\) place\(w\.level, wh\.point\.x \+ cx, cy - wh\.point\.z\);/.test(s.studio) && /if \(clear\(s\.pieces\.solids, k\.level, nx, k\.y\)\) k\.x = nx;/.test(s.studio)]);
  c.push(['§3 the weather and the thin lines, as on the phone (houseSky from the town\'s weather; houseTags; layers)',
    /setSky\(houseSky\(s\.code, s\.tempF, w\.lat, w\.lon, Date\.now\(\),/.test(s.studio) && /houseTags\(\{ runs: runsOf\(shape\)/.test(s.studio) && /LAYER_WORD\.map/.test(s.studio)]);
  c.push(['§3 the labels are on the house: pins and lines in 3D, the words following their point every frame; outside and low runs out along the ground',
    /gp\.add\(new THREE\.Line\(new THREE\.BufferGeometry\(\)\.setFromPoints\(\[v3\(m\.a\), v3\(m\.l\)\]\)/.test(s.studio) && /if \(c\.moved\) \{ c\.moved = false; fns\.current\.placeMarks\(\); \}/.test(s.studio)
    && /ground \? \{ x: t\.x \+ t\.nx! \* 4\.5, y: t\.y \+ t\.ny! \* 4\.5, z: h\(t\.level\) \+ 0\.05 \}/.test(s.studio)]);
  return c;
}
for (const [n, v] of checks(SRC)) ok(n, v);

// §4
const M = (f, from, to) => [f, from, to];
const MUT = [
  M('web', 'node_id: FLOOR_PLAN_KEY', "node_id: 'home_plan'"),
  M('web', "{ onConflict: 'home_id,node_id' }", '{}'),
  M('studio', 'const bt = buildScene(pieces, levels, { night, wx, still: false,', 'const bt = buildScene(pieces, [], { night, wx, still: false,'),
  M('studio', 'setPast(p => [...p.slice(-29), draw]); setFuture([]); setDraw(next); persist(next);', 'setDraw(next);'),
  M('studio', "if ((e.metaKey || e.ctrlKey) && k === 'z' && editable)", "if (false)"),
  M('studio', '{editable ? <div role="toolbar" aria-label="Build"', '{true ? <div role="toolbar" aria-label="Build"'),
  M('studio', 'if (wh && w) place(w.level, wh.point.x + cx, cy - wh.point.z);', ''),
  M('studio', 'if (clear(s.pieces.solids, k.level, nx, k.y)) k.x = nx;', 'k.x = nx;'),
  M('page', "editable={data.home.level !== 'viewer'}", 'editable'),
  M('data', "if (node === 'home_floor_plan') drawing = json(value);", ''),
  M('studio', 'if (c.moved) { c.moved = false; fns.current.placeMarks(); }', 'if (c.moved) { c.moved = false; }'),
];
let caught = 0;
for (const [f, from, to] of MUT) {
  if (!SRC[f].includes(from)) { ok(`§4 anchor missing: ${from.slice(0, 60)}`, false); continue; }
  const killed = checks({ ...SRC, [f]: SRC[f].replace(from, to) }).some(([, v]) => !v);
  if (killed) caught++; else ok(`§4 mutant survived: ${from.slice(0, 60)}`, false);
}
ok(`§4 ${caught}/${MUT.length} mutations caught`, caught === MUT.length);

for (const r of out) console.log(r.pass ? '  ✓' : '  ✗', r.name, r.pass || !r.detail ? '' : `— ${r.detail}`);
const bad = out.filter(r => !r.pass);
console.log(`\n${bad.length ? '✗' : '✓'} verify-plan-web: ${out.length - bad.length}/${out.length}`);
process.exit(bad.length ? 1 : 0);
