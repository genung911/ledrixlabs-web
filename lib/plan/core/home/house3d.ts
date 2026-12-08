// ─── house3d — the floor plan as real 3D pieces (owner 2026-12-06, prototype 6t2GWzVU4XHs2BcZiZwVq6: "That looks great.
//     Those using the 3d in the phone to do this was the piece I needed to know about. Approved") ─────────────────────
//
// The Floor plan page draws the house on the phone's graphics chip (House3D, expo-gl + three). This file turns the same
// plan the cutaway drew — rooms, walls, openings, stairs, per floor — into plain pieces: boxes (a wall stretch, a door
// head, a pane, a step, a rail), floors (a room's outline at a height), the outside (lawn, drive, walk, trees, roof) and
// what stops you when you walk (each solid wall stretch). House3D only turns pieces into meshes.
//
// Plan feet throughout: x across, y back from the street, z up. An angle is the wall's direction on the plan.
//
// IMPORTS NOTHING, so `verify:house-3d` runs it as it is.

export type Pt = { x: number; y: number };
export type Kind3 = 'door' | 'window' | 'opening' | 'slider' | 'garage_door' | 'barn' | 'open' | 'half' | 'rail';
export type Level3 = {
  key: string;
  rooms: Array<{ name: string; poly: Pt[] }>;
  walls: Array<{ p: Pt; q: Pt; ext: boolean }>;
  /** `id`: a drawn door or window (tap it to edit); `sill`/`head`: a window's height off the floor (WIN_STYLES). */
  openings: Array<{ p: Pt; q: Pt; kind: string; id?: string; sill?: number; head?: number }>;
  /** Each step (and landing) climbing from this floor: its box and how high its top is, 0–1 of the way up. */
  steps?: Array<{ box: { x: number; y: number; w: number; d: number }; up: number; landing?: boolean }>;
  /** Where stairs from the floor below arrive: no floor drawn there. */
  wells?: Array<{ x: number; y: number; w: number; d: number }>;
};
export type Mat = 'wall' | 'side' | 'copper' | 'glass' | 'frame' | 'garage' | 'step' | 'rail' | 'hit' | 'patio' | 'deck' | 'post' | 'cover' | 'ac' | 'fan' | 'meter';
/** A box `s` [along, up, across] centred on `c` [x, y, z], turned `ang` on the plan; `out`: which long face looks out of
 *  the house (+1 the face toward the wall's left as you walk it from p to q, −1 the other), for siding. */
/** `open`: the drawn door or window this piece is (or, for a 'hit' box, the invisible target that picks it); `wall`: a
 *  stretch of wall a new door or window can be put on. */
export type Box3 = { c: [number, number, number]; s: [number, number, number]; ang: number; mat: Mat; level: string; out?: 1 | -1; shadow?: boolean; open?: string; wall?: boolean };
export type Floor3 = { name: string; poly: Pt[]; z: number; mat: 'wood' | 'tile' | 'carpet' | 'concrete'; level: string };
export type Solid = { p: Pt; q: Pt; t: number; level: string };
export type House3 = { boxes: Box3[]; floors: Floor3[]; solids: Solid[]; heights: Record<string, number>; bounds: { x0: number; y0: number; x1: number; y1: number };
  outside: { pads: Array<{ poly: Pt[] }>; trees: Array<{ x: number; y: number; s: number }>; shrubs: Pt[] }; roof: { x0: number; y0: number; x1: number; y1: number; z: number } | null;
  start: { x: number; y: number; ang: number } };

/** The level the outside's pieces belong to (shown with the Outside switch, not with a floor). */
export const OUT = '__outside';
export const WALL_H = 8.5, STOREY = 9.5, EXT_T = 0.55, INT_T = 0.35, SILL = 2.8, HEAD = 7, HALF_H = 3.4, RAIL_H = 3;

/** Which flooring a room gets until a photo says otherwise (the walk reads the real one). */
export function floorOf(name: string): Floor3['mat'] {
  return /garage/i.test(name) ? 'concrete' : /bath|powder|laundry|kitchen|entry|foyer|mud/i.test(name) ? 'tile' : /bed|primary|master|closet|bonus|office|den/i.test(name) ? 'carpet' : 'wood';
}

const OPEN = new Set(['open', 'half', 'rail']), GAPS = new Set(['door', 'opening', 'barn', 'garage_door']), GLASS = new Set(['window', 'slider']);

/** Where along the wall (feet from p) an opening lies, if it lies on the wall at all. */
export function spanOn(w: { p: Pt; q: Pt }, o: { p: Pt; q: Pt }): [number, number] | null {
  const vx = w.q.x - w.p.x, vy = w.q.y - w.p.y, L = Math.hypot(vx, vy) || 1;
  const off = (pt: Pt) => Math.abs((pt.x - w.p.x) * vy - (pt.y - w.p.y) * vx) / L, t = (pt: Pt) => ((pt.x - w.p.x) * vx + (pt.y - w.p.y) * vy) / L;
  if (off(o.p) > 0.8 || off(o.q) > 0.8) return null;
  const a = Math.max(0, Math.min(t(o.p), t(o.q))), b = Math.min(L, Math.max(t(o.p), t(o.q)));
  return b - a > 0.3 ? [a, b] : null;
}

/** WHAT'S OUTSIDE (owner 2026-12-06: "Speaking of ac. Shouldn't that be on my map? Same as patio cover"): the outline's
 *  parts — a patio, porch, deck or carport, with its cover on posts when it's covered — and the features on the outside
 *  walls (houseTags.outsideFeats): the AC unit, the gas and electric meters, the hose bibs. */
export type Outside3 = { parts?: ReadonlyArray<{ kind: string; x: number; y: number; w: number; d: number; covered?: boolean }>; feats?: ReadonlyArray<{ f: string; x: number; y: number; nx: number; ny: number }> };

/** `floorMats`: each room's floor as Floors, walls & paint records it (finishes.roomFloors, by room name in lower case) —
 *  the walk's read, or the homeowner's (2026-12-07); a room without one keeps floorOf's guess. */
export function house3d(levels: Level3[], outsideIn: Outside3 = {}, floorMats: Readonly<Record<string, Floor3['mat']>> = {}): House3 {
  const boxes: Box3[] = [], floors: Floor3[] = [], solids: Solid[] = [], heights: Record<string, number> = {};
  const all = levels.flatMap(l => l.walls.flatMap(w => [w.p, w.q]));
  const bounds = all.length ? { x0: Math.min(...all.map(p => p.x)), y0: Math.min(...all.map(p => p.y)), x1: Math.max(...all.map(p => p.x)), y1: Math.max(...all.map(p => p.y)) } : { x0: 0, y0: 0, x1: 1, y1: 1 };
  const cx = (bounds.x0 + bounds.x1) / 2, cy = (bounds.y0 + bounds.y1) / 2;
  const pads: Array<{ poly: Pt[] }> = [];
  // WALK STARTS INSIDE (owner 2026-12-07: "I do not see where to tap into the home to walk around"): just inside the front
  // door, facing in; with no drawn front door, the middle of the entry (else the biggest room on the first floor), facing
  // the back. It used to start 8 ft out on the street, and a front door drawn as an opening left you there.
  let start = { x: cx, y: bounds.y0 - 8, ang: Math.PI / 2 }, doorStart = false;

  levels.forEach((lv, li) => {
    const z = li * STOREY; heights[lv.key] = z;
    // A room that is mostly stairwell (over half its outline's box) is the stairwell: open, no floor.
    const wellRoom = (poly: Pt[]) => { const xs = poly.map(v => v.x), ys = poly.map(v => v.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      return (lv.wells ?? []).some(b => Math.max(0, Math.min(x1, b.x + b.w) - Math.max(x0, b.x)) * Math.max(0, Math.min(y1, b.y + b.d) - Math.max(y0, b.y)) > 0.5 * (x1 - x0) * (y1 - y0)); };
    for (const r of lv.rooms) {
      if (li > 0 && wellRoom(r.poly)) continue;
      floors.push({ name: r.name, poly: r.poly, z, mat: floorMats[r.name.toLowerCase()] ?? floorOf(r.name), level: lv.key });
    }
    for (const w of lv.walls) {
      const vx = w.q.x - w.p.x, vy = w.q.y - w.p.y, L = Math.hypot(vx, vy); if (L < 0.2) continue;
      const ux = vx / L, uy = vy / L, ang = Math.atan2(vy, vx), t = w.ext ? EXT_T : INT_T;
      // The long face toward the wall's left (−uy, ux): out of the house when it points away from the middle.
      const out: 1 | -1 = (-uy) * (cx - (w.p.x + w.q.x) / 2) + ux * (cy - (w.p.y + w.q.y) / 2) < 0 ? 1 : -1;
      const piece = (a: number, b: number, z0: number, z1: number, mat: Mat, solid = false, open?: string) => {
        if (b - a < 0.05 || z1 - z0 < 0.05) return;
        const m = (a + b) / 2;
        boxes.push({ c: [w.p.x + ux * m, w.p.y + uy * m, z + (z0 + z1) / 2], s: [b - a, z1 - z0, mat === 'glass' ? 0.06 : mat === 'frame' ? t + 0.04 : mat === 'hit' ? t + 0.3 : t], ang, mat, level: lv.key,
          ...(w.ext && mat === 'wall' ? { out } : {}), ...(mat === 'glass' || mat === 'hit' ? { shadow: false } : {}), ...(open ? { open } : {}), ...(mat === 'wall' && z1 - z0 > WALL_H - 0.01 ? { wall: true } : {}) });
        if (solid) solids.push({ p: { x: w.p.x + ux * a, y: w.p.y + uy * a }, q: { x: w.p.x + ux * b, y: w.p.y + uy * b }, t, level: lv.key });
      };
      const ops = lv.openings.map(o => ({ o, s: spanOn(w, o) })).filter((x): x is { o: typeof x.o; s: [number, number] } => !!x.s).sort((m, n) => m.s[0] - n.s[0]);
      let at = 0;
      for (const { o, s: [a, b] } of ops) {
        if (a < at - 0.01) continue;                                         // overlapping marks: the first one wins
        piece(at, a, 0, WALL_H, 'wall', true);
        const k = o.kind, id = o.id;
        // A drawn door or window: an invisible target over it, so a tap on the house picks it.
        if (id) { const top = GLASS.has(k) ? o.head ?? HEAD : HEAD; piece(a, b, GLASS.has(k) ? (k === 'slider' ? 0 : o.sill ?? SILL) : 0, top, 'hit', false, id); }
        if (GLASS.has(k)) { const sill = k === 'slider' ? 0 : o.sill ?? SILL, head = k === 'slider' ? HEAD : o.head ?? HEAD;
          piece(a, b, 0, sill, 'wall'); piece(a, b, head, WALL_H, 'wall'); piece(a, b, sill, head, 'glass', true, id); piece(a, b, sill, sill + 0.12, 'frame'); }
        else if (k === 'garage_door') { piece(a, b, 8, WALL_H, 'wall'); piece(a, b, 0, 8, 'garage', true); }
        else if (GAPS.has(k)) { if (k !== 'opening') piece(a, b, HEAD, WALL_H, 'copper', false, id); else piece(a, b, HEAD, WALL_H, 'wall'); }
        else if (k === 'half') piece(a, b, 0, HALF_H, 'wall', true);
        else if (k === 'rail') {
          const n = Math.max(1, Math.round((b - a) / 1.4));
          for (let i = 0; i <= n; i++) { const f = a + ((b - a) * i) / n; boxes.push({ c: [w.p.x + ux * f, w.p.y + uy * f, z + RAIL_H / 2], s: [0.12, RAIL_H, 0.12], ang, mat: 'rail', level: lv.key }); }
          piece(a, b, RAIL_H - 0.08, RAIL_H + 0.08, 'rail', true);
        }
        // 'open': nothing stands there.
        if (w.ext && li === 0 && (k === 'door' || k === 'garage_door')) {
          // The way in from outside: a drive from a garage door, a walk from the front door; the walk starts there.
          const nx = out * -uy, ny = out * ux, m = (a + b) / 2, px = w.p.x + ux * m, py = w.p.y + uy * m, half = (b - a) / 2 + (k === 'garage_door' ? 1 : 0.5), len = k === 'garage_door' ? 24 : 12;
          pads.push({ poly: [{ x: px - ux * half, y: py - uy * half }, { x: px + ux * half, y: py + uy * half }, { x: px + ux * half + nx * len, y: py + uy * half + ny * len }, { x: px - ux * half + nx * len, y: py - uy * half + ny * len }] });
          if (k === 'door' && (!doorStart || ny < 0)) { start = { x: px - nx * 3, y: py - ny * 3, ang: Math.atan2(-ny, -nx) }; doorStart = true; }
        }
        at = b;
      }
      piece(at, L, 0, WALL_H, 'wall', true);
    }
    for (const st of lv.steps ?? []) {
      const top = Math.max(0.2, st.up * STOREY), { x, y, w: bw, d } = st.box;
      boxes.push({ c: [x + bw / 2, y + d / 2, z + top / 2], s: [bw, top, d], ang: 0, mat: 'step', level: lv.key });
    }
  });
  // The outside's own pieces.
  const put = (x: number, y: number, z0: number, z1: number, w: number, d: number, ang: number, mat: Mat) => boxes.push({ c: [x, y, (z0 + z1) / 2], s: [w, z1 - z0, d], ang, mat, level: OUT });
  for (const p of outsideIn.parts ?? []) {
    if (p.kind === 'garage') continue;                                   // the garage is a room of the house
    const mx = p.x + p.w / 2, my = p.y + p.d / 2, raised = p.kind === 'deck' ? 1.5 : p.kind === 'porch' ? 0.6 : 0.05;
    if (p.kind !== 'carport') put(mx, my, 0, raised + 0.15, p.w, p.d, 0, p.kind === 'deck' ? 'deck' : 'patio');
    else put(mx, my, 0, 0.12, p.w, p.d, 0, 'patio');
    if (p.covered || p.kind === 'carport') {
      const ph = WALL_H + 0.2, inset = 0.4;
      for (const [cx2, cy2] of [[p.x + inset, p.y + inset], [p.x + p.w - inset, p.y + inset], [p.x + inset, p.y + p.d - inset], [p.x + p.w - inset, p.y + p.d - inset]])
        put(cx2, cy2, raised, ph, 0.35, 0.35, 0, 'post');
      put(mx, my, ph, ph + 0.35, p.w + 1, p.d + 1, 0, 'cover');
    }
  }
  for (const f of outsideIn.feats ?? []) {
    const ang = Math.atan2(-f.nx, f.ny);                                 // the wall's own direction
    if (f.f === 'ac_unit') { const x = f.x + f.nx * 1.6, y = f.y + f.ny * 1.6; put(x, y, 0, 2.8, 2.9, 2.9, ang, 'ac'); put(x, y, 2.8, 2.86, 2.3, 2.3, ang, 'fan'); }
    else if (f.f === 'gas_meter') put(f.x - f.nx * 0.2, f.y - f.ny * 0.2, 1.8, 3.1, 1.1, 0.7, ang, 'meter');
    else if (f.f === 'electric_meter') put(f.x - f.nx * 0.35, f.y - f.ny * 0.35, 4, 5.6, 1.1, 0.45, ang, 'meter');
    else if (f.f === 'hose_bib') put(f.x - f.nx * 0.4, f.y - f.ny * 0.4, 1.45, 1.75, 0.3, 0.5, ang, 'copper');
  }
  const top = levels.length - 1;
  const g = 9, trees = [[bounds.x0 - g, bounds.y0 - g * 0.6, 1.2], [bounds.x1 + g, bounds.y0 - g * 0.5, 1], [bounds.x0 - g, bounds.y1 + g * 0.6, 1.4], [bounds.x1 + g * 0.8, bounds.y1 + g, 1.5]].map(([x, y, s]) => ({ x, y, s }));
  // Shrubs along the front, clear of its doors and drive.
  const shrubs: Pt[] = [];
  for (let x = bounds.x0 + 3; x < bounds.x1 - 2; x += 6) { const p = { x, y: bounds.y0 - 1.6 };
    if (!pads.some(pd => { const xs = pd.poly.map(v => v.x); return x > Math.min(...xs) - 2 && x < Math.max(...xs) + 2; })) shrubs.push(p); }
  if (!doorStart && levels[0]?.rooms.length) {
    const area = (poly: Pt[]) => Math.abs(poly.reduce((a, v, i) => { const w2 = poly[(i + 1) % poly.length]; return a + v.x * w2.y - w2.x * v.y; }, 0)) / 2;
    const rs = levels[0].rooms, r0 = rs.find(r => /entry|foyer/i.test(r.name)) ?? [...rs].sort((a, b) => area(b.poly) - area(a.poly))[0];
    const mx = r0.poly.reduce((a, v) => a + v.x, 0) / r0.poly.length, my = r0.poly.reduce((a, v) => a + v.y, 0) / r0.poly.length;
    start = { x: mx, y: my, ang: Math.PI / 2 };
  }
  return { boxes, floors, solids, heights, bounds, outside: { pads, trees, shrubs },
    roof: levels.length ? { ...bounds, z: top * STOREY + WALL_H } : null, start };
}

/** May a walker (radius `r` feet) stand here on this floor? Walls, windows, half walls and railings stop them. */
export function clear(solids: readonly Solid[], level: string, x: number, y: number, r = 0.7): boolean {
  return !solids.some(s => { if (s.level !== level) return false;
    const vx = s.q.x - s.p.x, vy = s.q.y - s.p.y, l2 = vx * vx + vy * vy || 1, t = Math.max(0, Math.min(1, ((x - s.p.x) * vx + (y - s.p.y) * vy) / l2));
    return Math.hypot(x - (s.p.x + vx * t), y - (s.p.y + vy * t)) < r + s.t / 2; });
}
