#!/usr/bin/env node
// verify-house-shell — /api/house-shell, the Inspect House sketch's starting shape (owner 2026-12-13).
// §1 executes lib/houseSketch/shell.ts on MADE-UP masks (no real house leaves the phone or enters the repo): an
//    L-shaped roof, turned 20°, is found under the centre, squared to its own axes, and comes back as closed Ledrix Home
//    runs with the street side as the front; a neighbour's roof beside it is left out; a skylight hole is filled; a
//    Deflate GeoTIFF reads back pixel for pixel; the roof summary reads pitch and form.
// §2 reads the route: Ledrix admins only (paid calls, ~10¢ a house), the token checked, the key never sent back.
// Then mutants.
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { deflateSync } from 'node:zlib';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = readFileSync(join(ROOT, 'lib/houseSketch/shell.ts'), 'utf8');
const ROUTE = readFileSync(join(ROOT, 'app/api/house-shell/route.ts'), 'utf8');
const TMP = mkdtempSync(join(tmpdir(), 'house-shell-'));
let n = 0;
async function load(src) { const f = join(TMP, `shell_${n++}.ts`); writeFileSync(f, src); return import(pathToFileURL(f).href); }

// A 200 × 200 mask at 0.25 m: an L (14 m × 10 m with a 6 m × 5 m bite out of the front-right), turned 20°, centred;
// a 1 m skylight hole in it; and a neighbour's 8 × 8 m roof to the north-west, 3–4 m away.
function makeMask({ turnDeg = 20, neighbour = true, hole = true } = {}) {
  const W = 200, H = 200, px = new Uint8Array(W * H), a = turnDeg * Math.PI / 180;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const mx = (x + 0.5 - W / 2) * 0.25, my = -(y + 0.5 - H / 2) * 0.25;       // metres, north up
    const u = mx * Math.cos(-a) - my * Math.sin(-a), v = mx * Math.sin(-a) + my * Math.cos(-a);   // house frame
    const inL = u >= -7 && u <= 7 && v >= -5 && v <= 5 && !(u > 1 && v < 0);
    const inHole = hole && Math.abs(u + 3) < 0.5 && Math.abs(v - 2) < 0.5;
    const inN = neighbour && mx >= -20 && mx <= -12 && my >= 4 && my <= 12;   // up and to the left: first in reading order
    if ((inL && !inHole) || inN) px[y * W + x] = 255;
  }
  return { w: W, h: H, px };
}
// A one-strip Deflate TIFF of a mask (big-endian, like Google's).
function tiffOf(m) {
  const data = deflateSync(Buffer.from(m.px));
  const tags = [[256, 3, m.w], [257, 3, m.h], [258, 3, 8], [259, 3, 8], [273, 4, 0], [277, 3, 1], [278, 3, m.h], [279, 4, data.length]];
  const ifdAt = 8, ifdLen = 2 + tags.length * 12 + 4, dataAt = ifdAt + ifdLen;
  const b = Buffer.alloc(dataAt + data.length);
  b.write('MM', 0); b.writeUInt16BE(42, 2); b.writeUInt32BE(ifdAt, 4); b.writeUInt16BE(tags.length, ifdAt);
  tags.forEach(([tag, type, val], i) => {
    const e = ifdAt + 2 + i * 12; b.writeUInt16BE(tag, e); b.writeUInt16BE(type, e + 2); b.writeUInt32BE(1, e + 4);
    const v = tag === 273 ? dataAt : val;
    if (type === 3) b.writeUInt16BE(v, e + 8); else b.writeUInt32BE(v, e + 8);
  });
  data.copy(b, dataAt);
  return new Uint8Array(b);
}
const closes = runs => { let x = 0, y = 0; for (const r of runs) { x += Math.cos(r.dir * Math.PI / 180) * r.len; y += Math.sin(r.dir * Math.PI / 180) * r.len; } return Math.hypot(x, y); };

async function checks(M) {
  const out = []; const ok = (name, v) => out.push([name, !!v]);
  const m = makeMask();
  const back = M.readTiff(tiffOf(m));
  ok('a Deflate GeoTIFF reads back pixel for pixel', back.w === 200 && back.h === 200 && back.px.every((v, i) => v === m.px[i]));
  // Front toward the south-ish (the L's v = −5 side, turned 20°: compass 160°).
  const r = M.shellFromMask(back, 0.25, 160);
  ok('the house under the centre is found and traced', !!r && r.runs.length >= 6);
  // The roof is 110 m²; the walls sit 0.45 m in (the eave): 110 − 48 m perimeter × 0.45 + 4 corners × 0.45² ≈ 89 m².
  ok('the neighbour\'s roof is left out, and the walls sit under the eaves (about 89 m², not the roof\'s 110 or 174)', r && Math.abs(r.sqft - 89.2 * 10.7639) < 89.2 * 10.7639 * 0.06);
  const sq = M.inset([[0, 0], [10, 0], [10, 8], [0, 8]], 0.5);
  ok('the eave inset moves every wall in by the same amount (10 × 8 → 9 × 7)', Math.abs(M.areaOf(sq) - 63) < 0.01 && Math.abs(sq[0][0] - 0.5) < 1e-9 && Math.abs(sq[0][1] - 0.5) < 1e-9);
  ok('the walls come back square to the house (90° steps, no 45° from a 20° turn)', r && r.runs.every(u => u.dir % 90 === 0));
  ok('six walls for an L (the skylight hole leaves no inner loop)', r && r.runs.length === 6);
  ok('the runs close as Ledrix Home\'s Shape needs (within a foot)', r && closes(r.runs) < 1);
  ok('the front is the street side: the first wall heads right along the front', r && r.runs[0].dir === 0 && Math.abs(r.frontHeading - 160) <= 2);
  ok('the bite is at the front-right: the front wall is the shorter, then a step back', r && r.runs[0].len < 30 && r.runs[1].dir === 90 && r.runs[2].dir === 0);
  const r2 = M.shellFromMask(back, 0.25, 250);
  ok('a different street side turns the same house (front heading follows the road)', r2 && Math.abs(((r2.frontHeading - 250 + 540) % 360) - 180) <= 45 && r2.frontHeading !== r.frontHeading);
  const empty = { w: 200, h: 200, px: new Uint8Array(200 * 200) };
  ok('no roof under the centre → no shape, never a guess', M.shellFromMask(empty, 0.25, null) === null);
  const roof = M.roofOf({ solarPotential: { wholeRoofStats: { areaMeters2: 200 }, roofSegmentStats: [
    { pitchDegrees: 26.6, azimuthDegrees: 0, stats: { areaMeters2: 50 } }, { pitchDegrees: 26.6, azimuthDegrees: 90, stats: { areaMeters2: 50 } },
    { pitchDegrees: 26.6, azimuthDegrees: 180, stats: { areaMeters2: 50 } }, { pitchDegrees: 26.6, azimuthDegrees: 270, stats: { areaMeters2: 50 } },
    { pitchDegrees: 60, azimuthDegrees: 10, stats: { areaMeters2: 1 } }] } });
  ok('the roof: 4 real planes facing four ways is a hip at 6/12 (a 1 m² sliver ignored)', roof.planes === 4 && roof.pitch12 === 6 && roof.form === 'hip');
  const gable = M.roofOf({ solarPotential: { roofSegmentStats: [{ pitchDegrees: 33.7, azimuthDegrees: 90, stats: { areaMeters2: 60 } }, { pitchDegrees: 33.7, azimuthDegrees: 270, stats: { areaMeters2: 60 } }] } });
  ok('two planes facing opposite ways is a gable at 8/12', gable.form === 'gable' && gable.pitch12 === 8);
  // LOW ROOFS: a patio cover 1.8 m under the main roof, at the back; a garage plane at main height is not one.
  const ctr = { latitude: 43.6, longitude: -116.4 }, dLat = 1 / 110540, dLng = 1 / (111320 * Math.cos(43.6 * Math.PI / 180));
  const bb = (e0, n0, e1, n1) => ({ sw: { latitude: ctr.latitude + n0 * dLat, longitude: ctr.longitude + e0 * dLng }, ne: { latitude: ctr.latitude + n1 * dLat, longitude: ctr.longitude + e1 * dLng } });
  const seg = (h, area, pitch, box) => ({ planeHeightAtCenterMeters: h, pitchDegrees: pitch, azimuthDegrees: 180, boundingBox: box, stats: { areaMeters2: area, groundAreaMeters2: area * 0.9 } });
  const ins = { center: ctr, solarPotential: { roofSegmentStats: [
    seg(795, 60, 26, bb(-7, -5, 0, 5)), seg(795, 60, 26, bb(0, -5, 7, 5)), seg(795, 30, 26, bb(-7, -5, 7, 0)),
    seg(793.2, 17, 10, bb(-3, 5, 3, 8)),                // the patio cover: 1.8 m lower, 15 m², at the back
    seg(793.5, 70, 20, bb(-12, -5, -7, 5)),             // too big for a patio (a garage roof)
  ] } };
  const toHouse = (e, n) => [(e + 7) * 3.28084, (n + 5) * 3.28084];     // the house frame: front (south) at 0
  const lows = M.lowRoofsOf(ins, toHouse, 46, 43);
  ok('a roof 1.8 m under the main one, about 165 sq ft, at the back: offered as the covered patio', lows.length === 1 && lows[0].side === 'back' && Math.abs(lows[0].sqft - 165) < 10 && Math.abs(lows[0].y - 32.8) < 0.5);
  ok('the size check gets nothing when every plane is up at the main roof', M.lowRoofsOf({ ...ins, solarPotential: { roofSegmentStats: ins.solarPotential.roofSegmentStats.slice(0, 3) } }, toHouse, 46, 43).length === 0);
  return out;
}

function gate(src) {
  const out = []; const ok = (name, v) => out.push([name, !!v]);
  ok('the token is checked before anything is fetched', /const \{ data: \{ user \}, error \} = await admin\.auth\.getUser\(token\);\s*if \(error \|\| !user\) return fail/.test(src)
    && src.indexOf('getUser(token)') < src.indexOf('maps.googleapis.com'));
  ok('Ledrix admins only (paid calls)', /from\('ledrix_admins'\)\.select\('user_id'\)\.eq\('user_id', user\.id\)/.test(src) && /if \(!isAdmin\.data\) return fail\(/.test(src)
    && src.indexOf("from('ledrix_admins')") < src.indexOf('maps.googleapis.com'));
  ok('the key never goes back to the phone', !/NextResponse\.json\(\{[^}]*KEY/.test(src) && !/maskUrl[^\n]*NextResponse/.test(src));
  return out;
}

let bad = 0;
const report = (t, rows) => { console.log(t); for (const [name, p] of rows) { console.log(`  ${p ? 'PASS' : 'FAIL'}  ${name}`); if (!p) bad++; } };
report('§1 the trace', await checks(await load(SRC)));
report('§2 the route', gate(ROUTE));

const MUT = [
  ['the blob takes every roof (the neighbour\'s too)', SRC.replace('if (q >= 0 && !inB[q] && px[q]) { inB[q] = 1; stack.push(q); }', 'if (q >= 0 && !inB[q]) { inB[q] = px[q] ? 1 : 0; if (px[q]) stack.push(q); }').replace('const inB = new Uint8Array(w * h);', 'const inB = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) if (px[i]) inB[i] = 1;')],
  ['walls are not squared to the house\'s axes', SRC.replace('return Math.atan2(sy, sx) / 4;   // radians', 'return 0;')],
  ['the front ignores the street', SRC.replace('const want = frontBearing ?? 180;', 'const want = 180;')],
  ['a clockwise loop is kept', SRC.replace('if (areaOf(poly) < 0) poly = poly.reverse();', '')],
  ['Deflate is skipped', SRC.replace('if (comp !== 1) block = inflateSync(block);', '')],
  ['no eave inset', SRC.replace('  poly = inset(poly, eave);', '')],
  ['the inset pushes walls out', SRC.replace('const nx = -(q[1] - p[1]) / L * sgn, ny = (q[0] - p[0]) / L * sgn;', 'const nx = (q[1] - p[1]) / L * sgn, ny = -(q[0] - p[0]) / L * sgn;')],
  ['any lower plane counts as a patio, garage too', SRC.replace('ground >= 6 && ground <= 40 &&', 'ground >= 6 &&')],
  ['a patio needs no drop in height', SRC.replace('mainH - g.planeHeightAtCenterMeters >= 1.2 &&', '')],
  ['pitch read in radians', SRC.replace('pitch12 = Math.round(12 * Math.tan(g.pitchDegrees * Math.PI / 180));', 'pitch12 = Math.round(12 * Math.tan(g.pitchDegrees));')],
  ['every plane counts as a hip', SRC.replace("form = big.length ? (quad.size >= 4 ? 'hip' : quad.size <= 2 ? 'gable' : null) : null;", "form = big.length ? 'hip' : null;")],
];
const MUT_ROUTE = [
  ['anyone signed in may call it', ROUTE.replace("if (!isAdmin.data) return fail('Not available on this account.', 403);", '')],
  ['the token is not checked', ROUTE.replace("if (error || !user) return fail('Sign in first.', 401);", "if (false) return fail('x', 401);")],
];
let killed = 0, total = 0;
for (const [name, src] of MUT) {
  total++;
  if (src === SRC) { console.log(`  MUTANT NOT APPLIED: ${name}`); bad++; continue; }
  let dead = false;
  try { dead = (await checks(await load(src))).some(([, p]) => !p); } catch { dead = true; }
  if (dead) killed++; else { console.log(`  MUTANT SURVIVED: ${name}`); bad++; }
}
for (const [name, src] of MUT_ROUTE) {
  total++;
  if (src === ROUTE) { console.log(`  MUTANT NOT APPLIED: ${name}`); bad++; continue; }
  if (gate(src).some(([, p]) => !p)) killed++; else { console.log(`  MUTANT SURVIVED: ${name}`); bad++; }
}
console.log(`mutants: ${killed}/${total} killed`);
if (bad) { console.log(`verify:house-shell FAILED (${bad})`); process.exit(1); }
console.log('verify:house-shell OK');
