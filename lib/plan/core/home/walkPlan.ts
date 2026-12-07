// walkPlan — the photo walk's house in the ONE format the LiDAR scan uses (owner 2026-12-05: "Do this one … written once and
// used by both"). The outline's walls are the outside walls; each placed room's box is a room outline and its edges the
// inside walls (an edge lying on an outside wall is that wall); the windows and doors are the checked walls' where the
// owner checked them, the outside read's elsewhere (cutaway.openingsOf); the garage is a room when no walked room is one.
// From here the Floor plan page, the cutaway, the 2D plan and its sizes treat both builders the same.
import { plannedRuns, bounds, type Shape } from './houseShape';
import { openingsOf, type CheckedItem, type Face, type Pt } from './cutaway';
import type { HousePlan, PlanRoom, PlanWall } from './lidarHouse';

type Box = { x: number; y: number; w: number; d: number; name: string };

export function planFromWalk(shape: Shape, rooms: Box[], checked?: Partial<Record<Face, CheckedItem[]>> | null, upper = false): HousePlan {
  const { W, D } = bounds(shape.runs);
  // UPSTAIRS AND THE BASEMENT ARE THEIR OWN ROOMS (owner 2026-12-06: "the garage is on the second floor and should not be"):
  // the house outline, its garage and the outside read's doors and windows are the main floor's; another floor's outside
  // walls are the edge of the rooms drawn on it, and its doors and windows the ones drawn there.
  const runs = upper ? outlineOf(rooms) : plannedRuns(shape.runs);
  const near = (p: Pt, q: Pt, r: { p: Pt; q: Pt }) => {
    const m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, vx = r.q.x - r.p.x, vy = r.q.y - r.p.y, l2 = vx * vx + vy * vy || 1;
    const t = Math.max(0, Math.min(1, ((m.x - r.p.x) * vx + (m.y - r.p.y) * vy) / l2));
    return Math.hypot(m.x - (r.p.x + vx * t), m.y - (r.p.y + vy * t)) < 0.8;
  };
  const box = (b: { x: number; y: number; w: number; d: number }): Pt[] => [{ x: b.x, y: b.y }, { x: b.x + b.w, y: b.y }, { x: b.x + b.w, y: b.y + b.d }, { x: b.x, y: b.y + b.d }];
  const walls: PlanWall[] = runs.map(r => ({ p: r.p, q: r.q, ext: true }));
  const seen = new Set<string>();
  for (const rm of rooms) {
    const c = box(rm);
    c.forEach((p, i) => { const q = c[(i + 1) % 4];
      const key = [p, q].map(v => `${Math.round(v.x * 2)}:${Math.round(v.y * 2)}`).sort().join('|');
      if (seen.has(key) || runs.some(r => near(p, q, r))) return; seen.add(key);
      walls.push({ p, q, ext: false }); });
  }
  const garage = upper ? null : shape.parts.find(p => p.kind === 'garage');
  // A room inside another (a closet in a bedroom, drawPlan.NESTS) is drawn after it, on top, and its floor isn't counted twice.
  const inner = (a: Box, b: Box) => a !== b && a.w * a.d < b.w * b.d && a.x >= b.x - 0.01 && a.y >= b.y - 0.01 && a.x + a.w <= b.x + b.w + 0.01 && a.y + a.d <= b.y + b.d + 0.01;
  const out: PlanRoom[] = rooms.map((r, i) => ({ id: `walk_${i}`, name: r.name, poly: box(r), finds: [],
    sqft: Math.round(r.w * r.d - rooms.filter(o => inner(o, r)).reduce((s, o) => s + o.w * o.d, 0)) }))
    .map((p, i) => ({ p, a: rooms[i].w * rooms[i].d })).sort((m, n) => n.a - m.a).map(m => m.p);
  if (garage && !rooms.some(r => /garage/i.test(r.name))) out.push({ id: 'walk_garage', name: 'Garage', poly: box(garage), sqft: Math.round(garage.w * garage.d), finds: [] });
  // Each opening keeps what the outside read saw (owner 2026-12-06: "Garage doors open up. Sliders are basically a window"):
  // folding a garage door or a slider into 'door' drew them as giant swing doors on the cutaway.
  const openings = upper ? [] : openingsOf(runs as any, W, D, checked).map(o => ({ p: o.p, q: o.q, kind: o.kind }));
  return { rooms: out, walls, openings, W, D, sqft: out.reduce((s, r) => s + r.sqft, 0) };
}

/** The outside edge of a floor's rooms: each room's sides cut where other rooms' corners meet them, the pieces with no room
 *  on their outer side kept, and pieces in a line joined into one wall. */
export function outlineOf(rooms: ReadonlyArray<{ x: number; y: number; w: number; d: number }>): Array<{ p: Pt; q: Pt }> {
  const inside = (x: number, y: number) => rooms.some(r => x > r.x + 1e-3 && x < r.x + r.w - 1e-3 && y > r.y + 1e-3 && y < r.y + r.d - 1e-3);
  const xs = rooms.flatMap(r => [r.x, r.x + r.w]), ys = rooms.flatMap(r => [r.y, r.y + r.d]);
  const segs: Array<{ p: Pt; q: Pt }> = [];
  const keep = (p: Pt, q: Pt, ox: number, oy: number) => { const m = { x: (p.x + q.x) / 2 + ox * 0.3, y: (p.y + q.y) / 2 + oy * 0.3 };
    if (!inside(m.x, m.y) && Math.hypot(q.x - p.x, q.y - p.y) > 1e-3) segs.push({ p, q }); };
  for (const r of rooms) {
    const cut = (lo: number, hi: number, at: number[]) => [lo, ...at.filter(v => v > lo + 1e-3 && v < hi - 1e-3).sort((a, b) => a - b), hi];
    for (const [y, oy] of [[r.y, -1], [r.y + r.d, 1]] as const) { const c = cut(r.x, r.x + r.w, xs);
      for (let i = 0; i + 1 < c.length; i++) keep({ x: c[i], y }, { x: c[i + 1], y }, 0, oy); }
    for (const [x, ox] of [[r.x, -1], [r.x + r.w, 1]] as const) { const c = cut(r.y, r.y + r.d, ys);
      for (let i = 0; i + 1 < c.length; i++) keep({ x, y: c[i] }, { x, y: c[i + 1] }, ox, 0); }
  }
  // Join pieces end to end along the same line (dropping any piece two rooms both put down).
  const out: Array<{ p: Pt; q: Pt }> = [];
  const same = (a: Pt, b: Pt) => Math.abs(a.x - b.x) < 1e-3 && Math.abs(a.y - b.y) < 1e-3;
  for (const s of segs) if (!out.some(o => (same(o.p, s.p) && same(o.q, s.q)) || (same(o.p, s.q) && same(o.q, s.p)))) out.push({ ...s });
  for (let merged = true; merged;) { merged = false;
    for (let i = 0; i < out.length && !merged; i++) for (let j = 0; j < out.length && !merged; j++) {
      if (i === j) continue; const a = out[i], b = out[j];
      const flat = Math.abs(a.p.y - a.q.y) < 1e-3 && Math.abs(b.p.y - b.q.y) < 1e-3 && Math.abs(a.p.y - b.p.y) < 1e-3;
      const tall = Math.abs(a.p.x - a.q.x) < 1e-3 && Math.abs(b.p.x - b.q.x) < 1e-3 && Math.abs(a.p.x - b.p.x) < 1e-3;
      if ((flat || tall) && same(a.q, b.p)) { out[i] = { p: a.p, q: b.q }; out.splice(j, 1); merged = true; }
    } }
  return out;
}
