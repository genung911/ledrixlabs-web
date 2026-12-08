// ─── houseShape — any house outline as a loop of wall runs (walk board G6/G6b, owner 2026-11-30 "Approve G6") ───────
//
// IMPORTS NOTHING, so `verify:house-shape` executes it.
//
// ── WHY ─────────────────────────────────────────────────────────────────────────────
// The rectangle outline (houseOutline) could not draw the owner's house: a two-car garage across the front, the front
// door in a notch on the right behind it, a patio set into the back-right corner. "Ledrix is missing something that you
// are able to see and draw correctly." Every shape a house uses — rectangle, L, T, U, H, cross, courtyard, cut corner,
// bay window, tip-out, round bay — is one loop of wall RUNS: a length and a heading. Covered areas that are not
// enclosed (porch, patio, deck, carport) and the garage are PARTS drawn on top.
//
// ── COORDINATES ─────────────────────────────────────────────────────────────────────
// Feet. x runs from the house's left to its right as seen from the street; y from the front-most wall (0) to the back.
// A run's heading: 0 = toward the right, 90 = toward the back, 180 = toward the left, 270 = toward the street; 45° steps
// for bays and cut corners. The loop is walked with the house on the LEFT (counter-clockwise seen from above with the
// back at the top), starting along the front toward the right, so a run's outside is 90° clockwise of its heading.
//
// ── THE CHECK ───────────────────────────────────────────────────────────────────────
// Walking every run must come back to the start. `gap` says by how much it doesn't; an edit keeps the loop closed by
// moving the walls the changed wall meets, never by guessing a new wall.

export type ItemKind = 'window' | 'door' | 'slider' | 'garage_door';
export type OutFeature = 'ac_unit' | 'gas_meter' | 'electric_meter' | 'hose_bib' | 'dryer_vent';
export type Face4 = 'front' | 'left' | 'right' | 'back';
export type RunKind = 'wall' | 'bay' | 'tipout' | 'arc';
export type RunSrc = 'photos' | 'measured' | 'owner';
/** One straight (or, with `bulge`, curved) wall. `items` and `feats` are in feet from the run's start. */
export type Run = {
  len: number; dir: number; kind?: RunKind; bulge?: number; noFoundation?: boolean; src?: RunSrc;
  items: Array<{ kind: ItemKind; a: number; b: number }>;
  feats: Array<{ f: OutFeature; at: number }>;
};
export type PartKind = 'garage' | 'porch' | 'patio' | 'deck' | 'carport';
/** A part's roof, when it has one of its own (a patio cover, a porch roof): read from the photos (owner 2026-12-01: "I
 *  should have a slider and a patio cover in the back"). */
export type PartRoof = 'gable' | 'shed' | 'flat';
export type Part = { kind: PartKind; x: number; y: number; w: number; d: number; covered?: boolean; roof?: PartRoof };
/** PHOTO NEEDED (owner 2026-12-05, board 9: "open and see the image with the copper placements showing where a pic is
 *  needed"): the spot the advice photo should show — a wall (the run's number) and feet along it. Stand outside that wall,
 *  facing it. Only with `advice`. */
export type Shot = { run: number; at: number };
export type Shape = { runs: Run[]; parts: Part[]; name?: string; advice?: string; shot?: Shot; readAt?: number; model?: string };
export type Pt = { x: number; y: number };

const KINDS: ItemKind[] = ['window', 'door', 'slider', 'garage_door'];
const FEATS: OutFeature[] = ['ac_unit', 'gas_meter', 'electric_meter', 'hose_bib', 'dryer_vent'];
const PARTS: PartKind[] = ['garage', 'porch', 'patio', 'deck', 'carport'];
const DIR_WORDS: Record<string, number> = {
  right: 0, 'back-right': 45, back: 90, 'back-left': 135, left: 180, 'front-left': 225, front: 270, 'front-right': 315,
  // The read's words since 2026-11-30: "front 26" was read as "along the front" and folded a wall back on itself.
  'toward-right': 0, 'toward-back-right': 45, 'toward-back': 90, 'toward-back-left': 135, 'toward-left': 180,
  'toward-street-left': 225, 'toward-street': 270, 'toward-front': 270, 'toward-street-right': 315,
};
const r1 = (v: number) => Math.round(v * 10) / 10;
const num = (v: unknown): number | undefined => { const n = Number(v); return Number.isFinite(n) ? n : undefined; };
const word = (v: unknown) => String(v ?? '').trim().toLowerCase().replace(/[\s_]+/g, '-');
const norm = (d: number) => ((Math.round(d / 45) * 45) % 360 + 360) % 360;
const rad = (d: number) => (d * Math.PI) / 180;
const vec = (d: number, l: number): Pt => ({ x: Math.cos(rad(d)) * l, y: Math.sin(rad(d)) * l });
/** Which way a run's outside faces, as a wall of the house. A 45° run (a bay's side, a cut corner) counts for the
 *  front or the back wall it sits on. */
export function faceOf(dir: number): Face4 {
  const out = norm(dir - 90);
  if (out === 0) return 'right';
  if (out === 180) return 'left';
  return out > 180 ? 'front' : 'back';
}

/** One run from the read (or a stored one): known words and sane numbers only. */
export function runFromRaw(raw: any): Run | null {
  if (!raw || typeof raw !== 'object') return null;
  const dir = typeof raw.go === 'string' ? DIR_WORDS[word(raw.go)] : num(raw.dir);
  const len = num(raw.ft ?? raw.len);
  if (dir == null || len == null || len < 0.5 || len > 250) return null;
  const items = (Array.isArray(raw.items) ? raw.items : []).map((it: any) => {
    const kind = String(it?.kind ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_') as ItemKind;
    const a = num(it?.from_ft ?? it?.a), b = num(it?.to_ft ?? it?.b);
    return KINDS.includes(kind) && a != null && b != null && b > a && a >= -0.5 && b <= len + 0.5
      ? { kind, a: r1(Math.max(0, a)), b: r1(Math.min(len, b)) } : null;
  }).filter(Boolean).slice(0, 12) as Run['items'];
  items.sort((p, q) => p.a - q.a);
  const feats = (Array.isArray(raw.features ?? raw.feats) ? (raw.features ?? raw.feats) : []).map((ft: any) => {
    const f = String(ft?.feature ?? ft?.f ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_') as OutFeature;
    const at = num(ft?.at_ft ?? ft?.at);
    return FEATS.includes(f) && at != null && at >= 0 && at <= len ? { f, at: r1(at) } : null;
  }).filter(Boolean).slice(0, 8) as Run['feats'];
  const note = word(raw.note ?? raw.kind);
  const kind: RunKind | undefined = note === 'bay' || note === 'bay-window' ? 'bay' : note === 'tip-out' || note === 'tipout' ? 'tipout'
    : note === 'arc' || note === 'curve' ? 'arc' : undefined;
  const bulge = num(raw.bulge);
  const src: RunSrc | undefined = raw.src === 'measured' || raw.src === 'owner' || raw.src === 'photos' ? raw.src : undefined;
  return { len: r1(len), dir: norm(dir), items, feats,
    ...(kind ? { kind } : {}), ...(kind === 'arc' && bulge ? { bulge: r1(bulge) } : {}),
    ...(raw.noFoundation === true || raw.no_foundation === true ? { noFoundation: true } : {}), ...(src ? { src } : {}) };
}

function partFromRaw(raw: any): Part | null {
  const kind = String(raw?.kind ?? '').trim().toLowerCase() as PartKind;
  const x = num(raw?.x_ft ?? raw?.x), y = num(raw?.y_ft ?? raw?.y), w = num(raw?.w_ft ?? raw?.w), d = num(raw?.d_ft ?? raw?.d);
  if (!PARTS.includes(kind) || x == null || y == null || w == null || d == null || w < 3 || d < 3 || w > 120 || d > 120) return null;
  const roof = raw?.roof === 'gable' || raw?.roof === 'shed' || raw?.roof === 'flat' ? (raw.roof as PartRoof) : undefined;
  const covered = raw?.covered === true ? true : raw?.covered === false ? false : undefined;
  return { kind, x: r1(x), y: r1(y), w: r1(w), d: r1(d), ...(covered != null ? { covered } : {}), ...(roof ? { roof } : {}) };
}

/** The read's whole-house answer (or a stored shape) → a Shape, or null when it is not one closed-enough loop. */
export function shapeFromRaw(raw: any): Shape | null {
  if (!raw || typeof raw !== 'object') return null;
  const runs = (Array.isArray(raw.outline ?? raw.runs) ? (raw.outline ?? raw.runs) : []).map(runFromRaw).filter(Boolean).slice(0, 40) as Run[];
  if (runs.length < 4) return null;
  const s: Shape = { runs: merge(runs), parts: (Array.isArray(raw.parts) ? raw.parts : []).map(partFromRaw).filter(Boolean).slice(0, 8) as Part[] };
  const g = gap(s.runs);
  if (g > Math.max(6, perimeter(s.runs) * 0.12)) return null;           // not a loop: refuse it rather than draw a guess
  // A wall that doubles straight back on the one before is not a house (the read misunderstood the directions).
  if (s.runs.some((r, i) => norm(s.runs[(i + 1) % s.runs.length].dir - r.dir) === 180)) return null;
  const b = bounds(s.runs);
  if (b.W < 8 || b.D < 8 || area(s.runs) < 300) return null;
  const name = typeof raw.shape === 'string' ? raw.shape.trim().slice(0, 40) : typeof raw.name === 'string' ? raw.name.slice(0, 40) : '';
  const adv = typeof raw.advice === 'string' ? raw.advice.trim() : '';
  const hasAdv = !!adv && !/^(null|none|n\/a)$/i.test(adv);
  const shot = shotFrom(raw, runs, s.runs);   // kept only with the advice it belongs to (below)
  return { ...s, ...(name ? { name } : {}), ...(hasAdv ? { advice: adv.slice(0, 200), ...(shot ? { shot } : {}) } : {}),
    ...(Number.isFinite(raw.readAt) ? { readAt: Number(raw.readAt) } : {}), ...(typeof raw.model === 'string' ? { model: raw.model.slice(0, 40) } : {}) };
}

/** Where the advice photo should look: a stored `shot` as is, or the read's `advice_at` ({wall: the outline entry's
 *  number, at_ft: feet along it}) carried through the same merge as the walls. Anything out of range → none. */
export function shotFrom(raw: any, pre: Run[], merged: Run[]): Shot | undefined {
  const ok = (run: number, at: number): Shot | undefined => {
    const len = merged[run]?.len; return len && Number.isFinite(at) ? { run, at: r1(Math.min(len, Math.max(0, at))) } : undefined; };
  if (raw?.shot && Number.isInteger(raw.shot.run)) return ok(raw.shot.run, Number(raw.shot.at));
  const a = raw?.advice_at; if (!a || typeof a !== 'object') return undefined;
  const w = Number(a.wall), ft = Number(a.at_ft);
  if (!Number.isInteger(w) || w < 0 || w >= pre.length || !Number.isFinite(ft)) return undefined;
  let m = -1, off = 0;
  for (let i = 0; i <= w; i++) {
    const r = pre[i], p = pre[i - 1];
    if (p && p.dir === r.dir && !p.kind && !r.kind) off += p.len; else { m++; off = 0; }
  }
  return ok(m, off + ft);
}

/** Two runs in a row heading the same way are one wall (items shifted onto it). */
function merge(runs: Run[]): Run[] {
  const out: Run[] = [];
  for (const r of runs) {
    const p = out[out.length - 1];
    if (p && p.dir === r.dir && !p.kind && !r.kind) {
      out[out.length - 1] = { ...p, len: r1(p.len + r.len), items: [...p.items, ...r.items.map(i => ({ ...i, a: r1(i.a + p.len), b: r1(i.b + p.len) }))],
        feats: [...p.feats, ...r.feats.map(f => ({ ...f, at: r1(f.at + p.len) }))] };
    } else out.push(r);
  }
  return out;
}

export const perimeter = (runs: Run[]) => runs.reduce((s, r) => s + r.len, 0);

/** The corners, from the start (0,0). Last point = where the walk ends (the start, when the loop closes). */
export function corners(runs: Run[]): Pt[] {
  const pts: Pt[] = [{ x: 0, y: 0 }];
  for (const r of runs) { const p = pts[pts.length - 1], v = vec(r.dir, r.len); pts.push({ x: p.x + v.x, y: p.y + v.y }); }
  return pts;
}
/** How far the walk ends from where it started, in feet. 0 = the walls close. */
export function gap(runs: Run[]): number {
  const pts = corners(runs), e = pts[pts.length - 1];
  return Math.round(Math.hypot(e.x, e.y) * 10) / 10;
}
/** The loop's corners moved so the house's left edge is x = 0 and its front-most wall is y = 0. */
export function placed(runs: Run[]): Pt[] {
  const pts = corners(runs).slice(0, -1);
  const mx = Math.min(...pts.map(p => p.x)), my = Math.min(...pts.map(p => p.y));
  return pts.map(p => ({ x: r1(p.x - mx), y: r1(p.y - my) }));
}
/** Enclosed area (shoelace; an arc run adds its segment). */
export function area(runs: Run[]): number {
  const p = corners(runs);
  let a = 0;
  for (let i = 0; i < p.length - 1; i++) a += p[i].x * p[i + 1].y - p[i + 1].x * p[i].y;
  const arcs = runs.reduce((s, r) => s + (r.kind === 'arc' && r.bulge ? (2 / 3) * r.len * r.bulge : 0), 0);
  return Math.round(Math.abs(a) / 2 + arcs);
}
export function bounds(runs: Run[]): { W: number; D: number } {
  const p = placed(runs);
  return { W: r1(Math.max(...p.map(q => q.x))), D: r1(Math.max(...p.map(q => q.y))) };
}

/** Living space: the loop less the garage (a garage is never living space — owner 2026-11-30). */
export function livingArea(s: Shape): number {
  const g = s.parts.filter(p => p.kind === 'garage').reduce((t, p) => t + p.w * p.d, 0);
  return Math.round(area(s.runs) - g);
}

/** Photo lengths run short: when the records give the living sq ft and no wall was measured by hand, every length
 *  scales by one factor so the living area matches (the photos give the shape, the records the size). */
export function scaleToRecords(s: Shape, recordsSqft?: number): { shape: Shape; scaled: boolean } {
  const live = livingArea(s);
  if (!recordsSqft || !Number.isFinite(recordsSqft) || recordsSqft < 200 || live <= 0) return { shape: s, scaled: false };
  if (s.runs.some(r => r.src === 'measured' || r.src === 'owner')) return { shape: s, scaled: false };   // their numbers stand
  if (Math.abs(live - recordsSqft) / recordsSqft <= 0.05) return { shape: s, scaled: false };
  const k = Math.sqrt(recordsSqft / live);
  const sc = (v: number) => r1(v * k);
  return { scaled: true, shape: { ...s,
    runs: s.runs.map(r => ({ ...r, len: sc(r.len), ...(r.bulge ? { bulge: sc(r.bulge) } : {}),
      items: r.items.map(i => ({ ...i, a: sc(i.a), b: sc(i.b) })), feats: r.feats.map(f => ({ ...f, at: sc(f.at) })) })),
    parts: s.parts.map(p => ({ ...p, x: sc(p.x), y: sc(p.y), w: sc(p.w), d: sc(p.d) })) } };
}

/** Moves the loop back to closed after run `skip` changed by `v`: the first run after it that runs along `v` (either
 *  way) takes up the difference — the wall the changed wall meets moves, nothing new is drawn. */
function rebalance(runs: Run[], skip: number[], v: Pt): Run[] {
  const n = runs.length;
  const start = Math.max(...skip);
  for (let k = 1; k <= n; k++) {
    const j = (start + k) % n; if (skip.includes(j)) continue;
    const r = runs[j]; if (r.kind) continue;
    const u = vec(r.dir, 1);
    const dot = u.x * v.x + u.y * v.y;
    if (Math.abs(Math.abs(dot) - Math.hypot(v.x, v.y)) > 0.01) continue;   // must run exactly along v
    const nl = r1(r.len - dot);
    if (nl < 0.5) continue;
    const out = runs.slice(); out[j] = { ...r, len: nl }; return out;
  }
  return runs;
}

/** The owner set a wall's length. The walls it meets move with it, so the loop stays closed. */
export function setLength(s: Shape, i: number, len: number, src: RunSrc = 'owner'): Shape {
  const r = s.runs[i]; if (!r || !Number.isFinite(len) || len < 0.5 || len > 250) return s;
  const runs = s.runs.slice();
  runs[i] = { ...r, len: r1(len), src, items: r.items.filter(it => it.b <= len), feats: r.feats.filter(f => f.at <= len) };
  return { ...s, runs: rebalance(runs, [i], vec(r.dir, r1(len) - r.len)) };
}

/** A wall across the house moved sideways (owner 2026-12-07, "Across the front", mockup PiC26g4eFhefrDQukV2Eze): every
 *  inside corner's wall standing at `xOld` (not the house's own left or right side) moves to `xNew` — the two walls it
 *  joins get longer and shorter so the loop stays closed — and the garage, porch or patio whose side was there follows. */
export function moveWallX(s: Shape, xOld: number, xNew: number): Shape {
  const d = r1(xNew - xOld); if (!d) return s;
  const pr = plannedRuns(s.runs), { W } = bounds(s.runs), n = s.runs.length, runs = s.runs.slice();
  const flat = (r: Run) => !r.kind && (norm(r.dir) === 0 || norm(r.dir) === 180);
  for (const { i, p, q } of pr) {
    if (Math.abs(p.x - q.x) > 0.05 || Math.abs(p.x - xOld) > 0.3 || p.x < 0.05 || p.x > W - 0.05) continue;
    const a = (i - 1 + n) % n, b = (i + 1) % n; if (!flat(runs[a]) || !flat(runs[b])) continue;
    const la = runs[a].len + d * Math.cos(rad(runs[a].dir)), lb = runs[b].len - d * Math.cos(rad(runs[b].dir));
    if (la < 0.5 || lb < 0.5) continue;
    // The next wall starts `sh` feet further along, so what is on it (a garage door, a meter) keeps its place on the house.
    const sh = d * Math.cos(rad(runs[b].dir)), nb = runs[b];
    runs[a] = { ...runs[a], len: r1(la) };
    runs[b] = { ...nb, len: r1(lb), items: nb.items.map(it => ({ ...it, a: r1(Math.max(0, it.a - sh)), b: r1(Math.max(0, it.b - sh)) })).filter(it => it.b > it.a),
      feats: nb.feats.map(f => ({ ...f, at: r1(Math.max(0, f.at - sh)) })) };
  }
  const parts = s.parts.map(pt => Math.abs(pt.x - xOld) < 0.3 ? { ...pt, x: r1(xNew), w: r1(pt.w - d) }
    : Math.abs(pt.x + pt.w - xOld) < 0.3 ? { ...pt, w: r1(pt.w + d) } : pt);
  return { ...s, runs, parts };
}

// ─── WHAT CAME FROM OUTSIDE, EDITED ON THE DRAWING (owner 2026-12-07: "We should be able to edit items drawn from exterior
//     as well like the garage size or a window" → mockup P7Up4sbQkJWTAirASHUu6w → "All 3") ─────────────────────────────
/** One outside part changed (`patch`) or taken off (null). */
export function setPart(s: Shape, k: number, patch: Partial<Part> | null): Shape {
  if (!s.parts[k]) return s;
  const parts = patch === null ? s.parts.filter((_, i) => i !== k)
    : s.parts.map((p, i) => (i === k ? { ...p, ...patch, x: r1(patch.x ?? p.x), y: r1(patch.y ?? p.y), w: r1(Math.max(1, patch.w ?? p.w)), d: r1(Math.max(1, patch.d ?? p.d)) } : p));
  return { ...s, parts };
}
/** One window or door on a wall changed (`patch`, feet along the wall) or taken off (null) — a photo misread. */
export function setItem(s: Shape, i: number, j: number, patch: Partial<Run['items'][number]> | null): Shape {
  const r = s.runs[i]; if (!r?.items[j]) return s;
  const runs = s.runs.slice();
  const items = patch === null ? r.items.filter((_, k) => k !== j)
    : r.items.map((it, k) => { if (k !== j) return it; const a = r1(Math.max(0, patch.a ?? it.a)), b = r1(Math.min(r.len, patch.b ?? it.b)); return { ...it, ...patch, a, b }; });
  runs[i] = { ...r, items: items.filter(it => it.b > it.a) };
  return { ...s, runs };
}
/** How far along wall `i` the plan point (x, y) is, in feet from the wall's start. */
export function alongRun(s: Shape, i: number, x: number, y: number): number {
  const r = plannedRuns(s.runs)[i]; if (!r) return 0;
  const L = r.run.len || 1, ux = (r.q.x - r.p.x) / L, uy = (r.q.y - r.p.y) / L;
  return Math.max(0, Math.min(L, (x - r.p.x) * ux + (y - r.p.y) * uy));
}
export type GarageDoors = 'double' | 'two' | 'side';
/** The garage's street wall and its outer side wall (the one at the house's edge), and its garage doors now. */
export function garageWalls(s: Shape, g: Part): { front: number | null; side: number | null; doors: Array<{ i: number; j: number; w: number }>; mode: GarageDoors | null } {
  const pr = plannedRuns(s.runs), { W } = bounds(s.runs);
  const span = (a: number, b: number, lo: number, hi: number) => Math.min(Math.max(a, b), hi) - Math.max(Math.min(a, b), lo) > 1;
  const front = pr.find(r => Math.abs(r.p.y - r.q.y) < 0.05 && Math.abs(r.p.y - g.y) < 0.3 && span(r.p.x, r.q.x, g.x, g.x + g.w))?.i ?? null;
  const outerX = Math.abs(g.x + g.w - W) < 0.3 ? W : g.x < 0.3 ? 0 : null;
  const side = outerX == null ? null : pr.find(r => Math.abs(r.p.x - r.q.x) < 0.05 && Math.abs(r.p.x - outerX) < 0.3 && span(r.p.y, r.q.y, g.y, g.y + g.d))?.i ?? null;
  const doors = [front, side].flatMap(i => i == null ? [] : s.runs[i].items.map((it, j) => ({ i, j, it })).filter(z => z.it.kind === 'garage_door').map(z => ({ i: z.i, j: z.j, w: r1(z.it.b - z.it.a) })));
  const onFront = doors.filter(d => d.i === front).length;
  const mode = !doors.length ? null : side != null && doors.some(d => d.i === side) && !onFront ? 'side' : onFront >= 2 ? 'two' : 'double';
  return { front, side, doors, mode };
}
/** The garage doors set: one double (`w` wide), two singles, or one on the side (side load). */
export function setGarageDoors(s: Shape, g: Part, mode: GarageDoors, w = 16): Shape {
  const gw = garageWalls(s, g); if (gw.front == null) return s;
  const runs = s.runs.map((r, i) => (i === gw.front || i === gw.side ? { ...r, items: r.items.filter(it => it.kind !== 'garage_door') } : r));
  const put = (i: number, at: number, width: number) => { const r = runs[i], a = r1(Math.max(0, at - width / 2)), b = r1(Math.min(r.len, at + width / 2)); runs[i] = { ...r, items: [...r.items, { kind: 'garage_door', a, b }] }; };
  const s2 = { ...s, runs };
  if (mode === 'side' && gw.side != null) put(gw.side, alongRun(s2, gw.side, g.x + g.w / 2, g.y + g.d / 2), w);
  else if (mode === 'two') { put(gw.front, alongRun(s2, gw.front, g.x + g.w * 0.27, g.y), 8); put(gw.front, alongRun(s2, gw.front, g.x + g.w * 0.73, g.y), 8); }
  else put(gw.front, alongRun(s2, gw.front, g.x + g.w / 2, g.y), w);
  return { ...s, runs };
}

export type AddKind = 'step_out' | 'step_in' | 'bay' | 'tipout' | 'cut_corner' | 'curve';
/** Add a step, bay window, tip-out, cut corner or curve to wall `i`, `at` feet from its start, `w` wide, `depth` deep. */
export function addTo(s0: Shape, i: number, kind: AddKind, at: number, w: number, depth: number): Shape {
  // The walls renumber when one is added to, so a photo spot by wall number would point at the wrong wall: drop it.
  const { shot: _shot, ...s } = s0;
  const r = s.runs[i]; if (!r || r.kind) return s0;
  const d = r.dir, outward = norm(d - 90), inward = norm(d + 90);
  const items = (lo: number, hi: number, shift: number) => r.items.filter(it => it.a >= lo - 0.01 && it.b <= hi + 0.01).map(it => ({ ...it, a: r1(it.a - shift), b: r1(it.b - shift) }));
  const feats = (lo: number, hi: number, shift: number) => r.feats.filter(f => f.at >= lo - 0.01 && f.at <= hi + 0.01).map(f => ({ ...f, at: r1(f.at - shift) }));
  const piece = (len: number, dir: number, lo: number, hi: number, extra: Partial<Run> = {}): Run =>
    ({ len: r1(len), dir, items: items(lo, hi, lo), feats: feats(lo, hi, lo), ...extra });
  const runs = s.runs.slice();
  if (kind === 'cut_corner') {
    const nx = (i + 1) % runs.length, q = runs[nx];
    if (!q || q.kind || depth >= r.len || depth >= q.len) return s;
    const diag = norm((d + q.dir) / 2 + (Math.abs(d - q.dir) > 180 ? 180 : 0));
    runs[i] = { ...r, len: r1(r.len - depth), items: items(0, r.len - depth, 0), feats: feats(0, r.len - depth, 0) };
    runs[nx] = { ...q, len: r1(q.len - depth), items: q.items.filter(it => it.a >= depth).map(it => ({ ...it, a: r1(it.a - depth), b: r1(it.b - depth) })),
      feats: q.feats.filter(f => f.at >= depth).map(f => ({ ...f, at: r1(f.at - depth) })) };
    runs.splice(i + 1, 0, { len: r1(depth * Math.SQRT2), dir: diag, items: [], feats: [] });
    return { ...s, runs };
  }
  if (!(at >= 0) || at > r.len || !(depth > 0)) return s;
  const a = at, b = at + w;
  if (kind === 'step_out' || kind === 'step_in') {
    const dirStep = kind === 'step_out' ? outward : inward;
    const parts = [piece(a, d, 0, a), { len: r1(depth), dir: dirStep, items: [], feats: [] } as Run, piece(r.len - a, d, a, r.len)].filter(p => p.len >= 0.5);
    runs.splice(i, 1, ...parts);
    const idx = runs.indexOf(parts[parts.length - 1]);
    return { ...s, runs: rebalance(runs, parts.map(p => runs.indexOf(p)).filter(x => x >= 0).concat(idx), vec(dirStep, depth)) };
  }
  if (!(w > 0) || b > r.len + 0.01) return s;
  if (kind === 'curve') {
    const parts = [piece(a, d, 0, a), piece(w, d, a, b, { kind: 'arc', bulge: r1(depth) }), piece(r.len - b, d, b, r.len)].filter(p => p.len >= 0.5);
    runs.splice(i, 1, ...parts); return { ...s, runs };
  }
  if (kind === 'bay') {
    if (w <= depth * 2 + 0.5) return s;
    const mid: Run[] = [
      { len: r1(depth * Math.SQRT2), dir: norm(d - 45), items: [], feats: [], kind: 'bay', noFoundation: true },
      { ...piece(w - depth * 2, d, a + depth, b - depth), kind: 'bay', noFoundation: true },
      { len: r1(depth * Math.SQRT2), dir: norm(d + 45), items: [], feats: [], kind: 'bay', noFoundation: true },
    ];
    runs.splice(i, 1, ...[piece(a, d, 0, a), ...mid, piece(r.len - b, d, b, r.len)].filter(p => p.len >= 0.5));
    return { ...s, runs };
  }
  // tip-out: out, along, back in — closed by itself
  const mid: Run[] = [
    { len: r1(depth), dir: outward, items: [], feats: [], kind: 'tipout', noFoundation: true },
    { ...piece(w, d, a, b), kind: 'tipout', noFoundation: true },
    { len: r1(depth), dir: inward, items: [], feats: [], kind: 'tipout', noFoundation: true },
  ];
  runs.splice(i, 1, ...[piece(a, d, 0, a), ...mid, piece(r.len - b, d, b, r.len)].filter(p => p.len >= 0.5));
  return { ...s, runs };
}

/** What the shape is called: the read's own word when it is a known one (an L with its patio set in is still an L),
 *  else from the inside corners — 0 a rectangle, 1 an L, 2 a T/U/Z, 4 an H or cross; past that "custom". */
export function shapeWord(s: Shape): string {
  const known: Record<string, string> = { rectangle: 'Rectangle', l: 'L-shape', t: 'T-shape', u: 'U-shape', h: 'H-shape', z: 'Z-shape',
    cross: 'Cross', x: 'Cross', plus: 'Cross', courtyard: 'Courtyard' };
  const said = known[String(s.name ?? '').trim().toLowerCase().replace(/[-\s]*shape(d)?$/, '')];
  const main = s.runs.filter(r => !r.kind);
  let inside = 0;
  for (let i = 0; i < main.length; i++) { const t = norm(main[(i + 1) % main.length].dir - main[i].dir); if (t === 270) inside++; }
  const base = said ?? (inside === 0 ? 'Rectangle' : inside === 1 ? 'L-shape' : inside === 2 ? 'T, U or Z shape' : inside === 4 ? 'H or cross' : 'Custom shape');
  const extra = s.runs.some(r => r.kind === 'bay') ? ' with a bay window' : s.runs.some(r => r.kind === 'tipout') ? ' with a tip-out' : '';
  const garageFwd = s.parts.some(p => p.kind === 'garage' && p.y <= 0.5) ? ' · garage forward' : '';
  return base + extra + garageFwd;
}

/** Each run's place on the plan: its two ends after `placed`, its face, and its number. */
export function plannedRuns(runs: Run[]): Array<{ i: number; p: Pt; q: Pt; face: Face4; run: Run }> {
  const raw = corners(runs).slice(0, -1);
  const mx = Math.min(...raw.map(p => p.x)), my = Math.min(...raw.map(p => p.y));
  const all = corners(runs).map(p => ({ x: p.x - mx, y: p.y - my }));
  return runs.map((run, i) => ({ i, p: all[i], q: all[i + 1], face: faceOf(run.dir), run }));
}

/** The whole-house read's instructions (houseRead.readHouseShape), here so `scripts/test-house-read.mjs` sends exactly
 *  what the app sends. */
/** What the owner confirmed about each wall, said as fact to the whole-house read (owner 2026-11-30: the read had put
 *  the electric meter and AC on the wrong side). Only owner-checked walls; nothing guessed. */
export function confirmedFacts(sides: Partial<Record<'front' | 'left' | 'right' | 'back', { features?: string[]; confirmedAt?: number; skipped?: boolean }>> | undefined): string {
  const WORD: Record<string, string> = { ac_unit: 'the AC unit', gas_meter: 'the gas meter', electric_meter: 'the electric meter', hose_bib: 'an outdoor tap (hose bib)', dryer_vent: 'a dryer vent' };
  const lines: string[] = [];
  for (const f of ['front', 'left', 'right', 'back'] as const) {
    const sd = sides?.[f];
    if (!sd?.confirmedAt || sd.skipped) continue;
    const ws = (sd.features ?? []).map(x => WORD[x]).filter(Boolean);
    if (ws.length) lines.push(`the ${f === 'back' || f === 'front' ? f : `${f} side`} has ${ws.join(', ').replace(/, ([^,]*)$/, ' and $1')}`);
  }
  return lines.length ? `The owner checked the walls and confirmed: ${lines.join('; ')}. Put these features on those walls — they are facts, not guesses.` : '';
}

export function houseReadPrompt(n: number, recordsSqft?: number, facts?: string): string {
  return (
      `These ${n} photos are the outside of ONE single-family house, taken by its owner from the street, the sides, the back and the corners. ` +
      'Work out the house\'s FOOTPRINT the way an architect would from site photos: put the photos together, use corner photos to see how walls meet, ' +
      'and look for where a wall steps toward or away from the camera (an inside corner, two roof lines meeting, a porch column at an outer corner), ' +
      'a garage that sticks out in front, an entry set back in a notch, a patio or porch set into a corner under the main roof, bay windows and tip-outs. ' +
      'The filing may be wrong: decide yourself which walls each photo shows. Left and right are as seen from the street. ' +
      'Side yards are often narrow, so side walls are usually shot ALONG the wall (from a corner, or from halfway down the side looking toward the front or the back): read the wall\'s length and where it steps in or out from how it recedes in those shots.\n' +
      'Use rulers: a garage door (single 8-9 ft, double 16 ft wide, 7 ft tall), an entry door (3 ft wide, 6 ft 8 in tall), lap siding (about 7 in per course), standard windows.\n' +
      'MEASURE CAREFULLY, the way a surveyor reads a photo: (1) Read each length from the photo that shows that wall most squarely; a wall seen at a steep ' +
      'angle is foreshortened, so never take its length from that photo. (2) Things farther from the camera look smaller: compare a porch column (about 8-9 ft ' +
      'tall) or an entry door with the garage door to judge how far BEHIND the garage front it stands — if it looks half the size, it is about twice as far from ' +
      'the camera. (3) The photo from the street shows the house\'s full width: whatever is not seen beside the garage in it is not there, and a part set back ' +
      'still shows beside the garage if it is wider. (4) Count siding courses along a side wall to get its length. Then check the whole loop against every photo.' +
      (recordsSqft ? ` The county records say ${recordsSqft} sq ft of LIVING space (the garage is not included).` : '') +
      (facts ? ` ${facts}` : '') + '\n' +
      'Return JSON only:\n' +
      '{"shape": "rectangle"|"L"|"T"|"U"|"H"|"Z"|"cross"|"courtyard"|"other", ' +
      '"outline": [{"go": "toward_right"|"toward_back"|"toward_left"|"toward_street"|"toward_back_right"|"toward_back_left"|"toward_street_left"|"toward_street_right", "ft": number, "note": "bay"|"tip-out"|null, ' +
      '"items": [{"kind": "window"|"door"|"slider"|"garage_door", "from_ft": number, "to_ft": number}], ' +
      '"features": [{"feature": "ac_unit"|"gas_meter"|"electric_meter"|"hose_bib"|"dryer_vent", "at_ft": number}]}], ' +
      '"parts": [{"kind": "garage"|"porch"|"patio"|"deck"|"carport", "x_ft": number, "y_ft": number, "w_ft": number, "d_ft": number, "covered": true|false, "roof": "gable"|"shed"|"flat"|null}], ' +
      '"photos": [{"photo": number, "walls": ["front"|"left"|"right"|"back"]}], ' +
      '"advice": one short sentence naming the photo that would settle what you were least sure of, or null, ' +
      '"advice_at": where that photo should look — {"wall": the number of the outline entry it should show (0 = the first), "at_ft": feet along that entry from where it starts on the walk} — or null}\n' +
      'outline: the ENCLOSED footprint (living space and an attached garage) as one walk around the outside with the house on your LEFT: ' +
      'start at the left end of the wall nearest the street, walk along it toward the right, and keep going until you are back at the start. ' +
      'Each entry is one straight wall: the direction you are WALKING along it (toward_right while walking along the front, toward_back while walking up the right side, toward_left along the back, toward_street coming down the left side) and its length in feet. Every turn is a new entry. The walk MUST come back to ' +
      'where it started: check that the rights equal the lefts and the backs equal the fronts. from_ft/to_ft/at_ft are measured from where that ' +
      'wall starts on the walk. A covered patio or porch that is open on its sides is NOT inside the outline: walk around it.\n' +
      'parts: the garage (inside the outline) and porches, patios and decks (outside it), as boxes. x_ft from the house\'s left edge, y_ft back from the ' +
      'wall nearest the street. FROM THE BACK EVERYTHING IS MIRRORED (owner 2026-12-01: the patio cover came out on the wrong side): ' +
      'in a photo taken from the backyard, the house\'s left (as seen from the street) is on the RIGHT of the photo, so x_ft for anything at the back counts from the photo\'s right edge of the house; ' +
      'and the back wall is walked toward_left, starting at the street-right corner — the LEFT end in a backyard photo — so its from_ft/to_ft run from the photo\'s left to its right. Check every back item against this before answering. covered: whether it has a roof over it; roof: that cover\'s own roof — "gable" (a peak, its triangle facing out), "shed" (one slope down and away from the house) or "flat" — or null when it sits under the main roof. ' +
      'A "slider" is a sliding glass door (usually 6 or 8 ft wide); a "door" is a hinged door. photos: for every photo, the walls it shows (two for a corner photo). ' +
      'Only this house. Leave out what you cannot see; never invent a wall.');
}

// ── ROOMS ON THE SHAPE (walk board G6c, approved with G6 2026-11-30) ─────────────────────────────────────────────
// A room lands on the real footprint the same three ways it lands on the rectangle (houseOutline): by its windows
// (a run of that many windows together on one wall, no door between), the first room walked at the front door, or
// where the owner taps. A room is a box against the inside of a wall; it must sit inside the loop, off the garage and
// off rooms already placed. Never placed by guess: no windows, no door, no tap → not placed.
export type RoomBox = { x: number; y: number; w: number; d: number };

/** Inside the loop (ray casting on the placed corners). */
export function pointInShape(runs: Run[], x: number, y: number): boolean {
  const p = placed(runs);
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    if ((p[i].y > y) !== (p[j].y > y) && x < ((p[j].x - p[i].x) * (y - p[i].y)) / (p[j].y - p[i].y) + p[i].x) inside = !inside;
  }
  return inside;
}
/** A room box sits inside the loop: its corners (pulled in a hair), edge midpoints and centre are all inside. */
export function boxInShape(runs: Run[], b: RoomBox): boolean {
  const e = 0.3, xs = [b.x + e, b.x + b.w / 2, b.x + b.w - e], ys = [b.y + e, b.y + b.d / 2, b.y + b.d - e];
  return xs.every(x => ys.every(y => pointInShape(runs, x, y)));
}
const overlaps = (r: RoomBox, s: RoomBox) => r.x < s.x + s.w - 0.5 && s.x < r.x + r.w - 0.5 && r.y < s.y + s.d - 0.5 && s.y < r.y + r.d - 0.5;
const fits = (s: Shape, b: RoomBox, taken: RoomBox[]) =>
  boxInShape(s.runs, b) && !taken.some(t => overlaps(b, t)) && !s.parts.some(p => p.kind === 'garage' && overlaps(b, p));
/** Inside the outline, clear of the garage and of every box in `taken` (the settle step at the end of the inside walk
 *  checks each room with it). */
export const boxFits = fits;
/** A box is against an outside wall: inside the outline, and pushed half a foot out on some side it leaves it. A room
 *  with windows must be (the settle step slides it there). */
export const boxOnOutsideWall = (s: Shape, b: RoomBox) => boxInShape(s.runs, b)
  && [{ ...b, x: b.x - 0.5, w: b.w + 0.5 }, { ...b, w: b.w + 0.5 }, { ...b, y: b.y - 0.5, d: b.d + 0.5 }, { ...b, d: b.d + 0.5 }].some(x => !boxInShape(s.runs, x));

/** A room of `size` against the inside of planned run `r`, centred on its span a..b (feet from the run's start);
 *  slid along the wall (never off it entirely) until it fits, or null. Only straight walls along the axes. */
function againstRun(s: Shape, r: { p: Pt; q: Pt; run: Run }, a: number, b: number, size: { w: number; d: number }, taken: RoomBox[]): RoomBox | null {
  const d = r.run.dir; if (d % 90 !== 0 || r.run.kind) return null;
  // A room is at least the door's width plus a foot each side — a hall (under 8 ft) just the door's width, so a 4′7″ hall
  // isn't drawn 7′ wide (build 1125).
  const len = Math.max(size.w, b - a + (size.w < 8 ? 0 : 2)), dep = size.d;
  const u = vec(d, 1), mid = (a + b) / 2;
  const cx = r.p.x + u.x * mid, cy = r.p.y + u.y * mid;
  for (const shift of [0, 1, -1, 2, -2, 3, -3, 4, -4, 6, -6, 8, -8]) {
    let box: RoomBox;
    if (d === 0 || d === 180) {
      const x = cx - len / 2 + shift;
      box = { x: r1(x), y: r1(d === 0 ? cy : cy - dep), w: r1(len), d: r1(dep) };            // heading right: inside is behind (+y)
    } else {
      const y = cy - len / 2 + shift;
      box = { x: r1(d === 90 ? cx - dep : cx), y: r1(y), w: r1(dep), d: r1(len) };            // heading back: inside is to the left (−x)
    }
    if (fits(s, box, taken)) return box;
  }
  return null;
}

/** A room of `size` against one side of `from` (the room it was walked into from), slid along that side until it fits
 *  inside the loop without overlapping another room or the garage; null if it can't go there. */
/** `at`: where along that side the doorway is (y for a left or right side, x for the back or front) — the room is centred
 *  on its doorway, not on the room it came from (owner 2026-12-04, halls: "Build 1 and 2"). */
export function shapeRoomBeside(s: Shape, from: RoomBox, side: Face4, size: { w: number; d: number }, taken: RoomBox[], at?: number): RoomBox | null {
  const along = at != null && Number.isFinite(at);
  const cx = along && (side === 'back' || side === 'front') ? at! : from.x + from.w / 2;
  const cy = along && (side === 'left' || side === 'right') ? at! : from.y + from.d / 2;
  for (const shift of [0, 1, -1, 2, -2, 3, -3, 4, -4, 6, -6, 8, -8, 10, -10]) {
    const box: RoomBox =
      side === 'left'  ? { x: from.x - size.w, y: cy - size.d / 2 + shift, w: size.w, d: size.d } :
      side === 'right' ? { x: from.x + from.w, y: cy - size.d / 2 + shift, w: size.w, d: size.d } :
      side === 'back'  ? { x: cx - size.w / 2 + shift, y: from.y + from.d, w: size.w, d: size.d } :
                         { x: cx - size.w / 2 + shift, y: from.y - size.d, w: size.w, d: size.d };
    const b = { x: r1(box.x), y: r1(box.y), w: r1(box.w), d: r1(box.d) };
    if (fits(s, b, taken)) return b;
  }
  return null;
}

/** The places a room with `count` windows on one wall can go (see above). */
export function shapeCandidates(s: Shape, count: number, size: { w: number; d: number }, taken: RoomBox[], maxSpanFt = 20):
  Array<{ face: Face4; box: RoomBox }> {
  if (!Number.isInteger(count) || count < 1) return [];
  const out: Array<{ face: Face4; box: RoomBox }> = [];
  for (const r of plannedRuns(s.runs)) {
    const row = r.run.items.slice().sort((p, q) => p.a - q.a);
    for (let i = 0; i + count <= row.length; i++) {
      const run = row.slice(i, i + count);
      if (run.some(x => x.kind !== 'window')) continue;
      const a = run[0].a, b = run[run.length - 1].b;
      if (b - a > maxSpanFt) continue;
      const box = againstRun(s, r, a, b, size, taken);
      if (box && !out.some(o => o.box.x === box.x && o.box.y === box.y)) out.push({ face: r.face, box });
    }
  }
  return out;
}

/** The first room walked starts at the front door: the entry door on a wall that faces the street. */
export function shapeFrontRoom(s: Shape, size: { w: number; d: number }, taken: RoomBox[] = []): RoomBox | null {
  for (const r of plannedRuns(s.runs)) {
    if (r.face !== 'front') continue;
    const door = r.run.items.find(i => i.kind === 'door');
    if (door) return againstRun(s, r, door.a, door.b, size, taken);
  }
  return null;
}

/** Just inside the front door, on the plan (feet): where the inside walk starts (walk board G15). The middle of the
 *  front-facing wall's door, a step in. Null when the outline has no front door. */
export function frontDoorPoint(s: Shape): Pt | null {
  for (const r of plannedRuns(s.runs)) {
    if (r.face !== 'front') continue;
    const door = r.run.items.find(i => i.kind === 'door');
    if (!door) continue;
    const u = vec(r.run.dir, 1), mid = (door.a + door.b) / 2;
    return { x: r1(r.p.x + u.x * mid), y: r1(r.p.y + u.y * mid + 1.5) };
  }
  return null;
}

/** A room put where the owner tapped: centred there, nudged until it fits inside the loop; null if it can't. */
export function shapeRoomAtPoint(s: Shape, px: number, py: number, size: { w: number; d: number }, taken: RoomBox[] = []): RoomBox | null {
  for (let ring = 0; ring <= 10; ring++) {
    for (let dx = -ring; dx <= ring; dx++) for (let dy = -ring; dy <= ring; dy++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
      const box = { x: r1(px - size.w / 2 + dx), y: r1(py - size.d / 2 + dy), w: size.w, d: size.d };
      if (fits(s, box, taken)) return box;
    }
  }
  return null;
}

/** The owner paced or measured the whole front (garage plus entry): every length scales so the house is that wide,
 *  and the walls count as measured (records no longer resize them). Board G10, owner 2026-11-30. */
export function scaleToWidth(s: Shape, widthFt: number): Shape {
  const { W } = bounds(s.runs);
  if (!(widthFt >= 8 && widthFt <= 250) || !(W > 0)) return s;
  const k = widthFt / W, sc = (v: number) => r1(v * k);
  return { ...s,
    runs: s.runs.map(r => ({ ...r, len: sc(r.len), src: 'measured' as const, ...(r.bulge ? { bulge: sc(r.bulge) } : {}),
      items: r.items.map(i => ({ ...i, a: sc(i.a), b: sc(i.b) })), feats: r.feats.map(f => ({ ...f, at: sc(f.at) })) })),
    parts: s.parts.map(p => ({ ...p, x: sc(p.x), y: sc(p.y), w: sc(p.w), d: sc(p.d) })) };
}

/** Two drawings of the same house agree when they're the same kind of shape and within 10 % on width and depth. */
export function drawingsAgree(a: Shape, b: Shape): boolean {
  const x = bounds(a.runs), y = bounds(b.runs);
  const close = (p: number, q: number) => Math.abs(p - q) / Math.max(1, (p + q) / 2) <= 0.10;
  return shapeWord(a).split(' ·')[0] === shapeWord(b).split(' ·')[0] && close(x.W, y.W) && close(x.D, y.D);
}

/** What's on each wall of a drawing, by the wall it faces (front, left, right, back). */
export function featsByFace(s: Shape): Record<Face4, OutFeature[]> {
  const out: Record<Face4, OutFeature[]> = { front: [], left: [], right: [], back: [] };
  for (const r of plannedRuns(s.runs)) for (const f of r.run.feats) if (!out[r.face].includes(f.f)) out[r.face].push(f.f);
  return out;
}

/** A shape back in the read's own words (go/ft/items/features + parts), for showing earlier readings to the reconcile. */
export function shapeToRaw(s: Shape): any {
  const WORD: Record<number, string> = { 0: 'toward_right', 45: 'toward_back_right', 90: 'toward_back', 135: 'toward_back_left', 180: 'toward_left', 225: 'toward_street_left', 270: 'toward_street', 315: 'toward_street_right' };
  return {
    outline: s.runs.map(r => ({ go: WORD[r.dir] ?? r.dir, ft: r.len, ...(r.kind ? { note: r.kind === 'tipout' ? 'tip-out' : r.kind } : {}),
      items: r.items.map(i => ({ kind: i.kind, from_ft: i.a, to_ft: i.b })), features: r.feats.map(f => ({ feature: f.f, at_ft: f.at })) })),
    parts: s.parts.map(p => ({ kind: p.kind, x_ft: p.x, y_ft: p.y, w_ft: p.w, d_ft: p.d })),
  };
}

/** The outline stretched to a measured width (across the front) and depth (front to back), each its own way — the
 *  tracked outside walk's sizes (board G18). Every wall and part scales with it; its lengths then count as measured. */
export function scaleToSize(s: Shape, W: number, D: number): Shape {
  const b = bounds(s.runs); if (!(b.W > 0 && b.D > 0 && W > 0 && D > 0)) return s;
  const kx = W / b.W, ky = D / b.D;
  const runs = s.runs.map(r => {
    const a = rad(r.dir), k = Math.hypot(kx * Math.cos(a), ky * Math.sin(a));
    return { ...r, len: r1(r.len * k), src: 'measured' as RunSrc, items: r.items.map(i => ({ ...i, a: r1(i.a * k), b: r1(i.b * k) })), feats: r.feats.map(f => ({ ...f, at: r1(f.at * k) })) };
  });
  return { ...s, runs, parts: s.parts.map(p => ({ ...p, x: r1(p.x * kx), y: r1(p.y * ky), w: r1(p.w * kx), d: r1(p.d * ky) })) };
}
