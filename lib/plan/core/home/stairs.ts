// ─── stairs — a flight of stairs inside a drawn stairs room (owner 2026-12-06, mockup KdgFLiVrbrQYngfyyqtvfR, "Approved":
//     "I have a set, a landing and turn then another set") ─────────────────────────────────────────────────────────────
//
// A stairs room the owner draws is a box. Its shape says what climbs inside it: straight; a first run, a landing and a
// quarter turn into a second run (an L); or a landing across the top and a half turn back (a U). `turn` is which way you
// turn at the landing as you climb; `from` is the side of the box you step on from. The parts fill the box, so sizing the
// room sizes the stairs. All in the drawing's feet (x from the left, y back from the street), as drawPlan draws rooms.
// The builder, the 2D plan and the cutaway all draw from `flightOf`, so they always agree.

export type StairShape = {
  shape: 'straight' | 'L' | 'U';
  turn: 'R' | 'L';
  /** The side you step on from: B the street side, T the back, L the left, R the right. */
  from: 'B' | 'T' | 'L' | 'R';
  /** An L leaves a corner beside the first run: a closet under the stairs, or open. */
  under?: 'closet' | 'open';
  /** Each side of the stairs room, by the plan's sides (B the street side): a wall, a railing or open. Where you step on
   *  (and, upstairs, where you step off) is open on its own. None said: a wall downstairs; upstairs, a railing beside a
   *  hall, else a wall (owner 2026-12-06, mockup JgdGFDfbDo5Sx7wLC5ad6x, "Approved"). */
  sides?: Partial<Record<PlanSide, SideKind>>;
};
export type PlanSide = 'B' | 'T' | 'L' | 'R';
export type SideKind = 'wall' | 'rail' | 'open';
type Box = { x: number; y: number; w: number; d: number };
type Pt = { x: number; y: number };
/** A run of `steps` treads climbing along `dir`, starting `z0` steps up; or the landing, `z0` steps up. */
export type FlightPart = { kind: 'run'; box: Box; dir: Pt; steps: number; z0: number } | { kind: 'landing'; box: Box; z0: number };
/** `under`: an L's corner beside the first run; `closet` when the owner says it's a closet. */
export type Flight = { parts: FlightPart[]; total: number; walk: Pt[]; under: Box | null; closet: boolean };

export const STRAIGHT: StairShape = { shape: 'straight', turn: 'R', from: 'B' };
/** Steps between floors: about 9 ft at 7¾ in. */
export const STEPS = 14;

/** What climbs inside the box. */
export function flightOf(b: Box, s: StairShape = STRAIGHT, total = STEPS): Flight {
  const side = s.from === 'L' || s.from === 'R';
  const a = side ? b.d : b.w, len = side ? b.w : b.d;              // across and along, as you climb
  // Local (u across to your right, v along as you climb) → the drawing.
  const to = (u: number, v: number): Pt => s.from === 'B' ? { x: b.x + u, y: b.y + v } : s.from === 'T' ? { x: b.x + b.w - u, y: b.y + b.d - v }
    : s.from === 'L' ? { x: b.x + v, y: b.y + b.d - u } : { x: b.x + b.w - v, y: b.y + u };
  const dirTo = (du: number, dv: number): Pt => s.from === 'B' ? { x: du, y: dv } : s.from === 'T' ? { x: -du, y: -dv }
    : s.from === 'L' ? { x: dv, y: -du } : { x: -dv, y: du };
  const flip = s.turn === 'L';
  const U = (u: number) => (flip ? a - u : u), dU = (du: number) => (flip ? -du : du);
  const rect = (u0: number, v0: number, u1: number, v1: number): Box => { const p = to(U(u0), v0), q = to(U(u1), v1);
    return { x: Math.min(p.x, q.x), y: Math.min(p.y, q.y), w: Math.abs(q.x - p.x), d: Math.abs(q.y - p.y) }; };
  const at = (u: number, v: number) => to(U(u), v);
  if (s.shape === 'straight') {
    return { total, under: null, closet: false, parts: [{ kind: 'run', box: rect(0, 0, a, len), dir: dirTo(0, 1), steps: total, z0: 0 }], walk: [at(a / 2, 0.3), at(a / 2, len - 0.3)] };
  }
  if (s.shape === 'L') {
    const t = Math.min(3.5, a * 0.45, len * 0.45), r1 = len - t, r2 = a - t;
    const n1 = Math.min(total - 3, Math.max(3, Math.round((total * r1) / (r1 + r2))));
    return { total, under: rect(t, 0, a, len - t), closet: s.under === 'closet', walk: [at(t / 2, 0.3), at(t / 2, len - t / 2), at(a - 0.3, len - t / 2)], parts: [
      { kind: 'run', box: rect(0, 0, t, len - t), dir: dirTo(0, 1), steps: n1, z0: 0 },
      { kind: 'landing', box: rect(0, len - t, t, len), z0: n1 },
      { kind: 'run', box: rect(t, len - t, a, len), dir: dirTo(dU(1), 0), steps: total - n1, z0: n1 }] };
  }
  const t = Math.min(3.5, (a - 0.3) / 2), n1 = Math.round(total / 2);
  return { total, under: null, closet: false, walk: [at(t / 2, 0.3), at(t / 2, len - t / 2), at(a - t / 2, len - t / 2), at(a - t / 2, 0.3)], parts: [
    { kind: 'run', box: rect(0, 0, t, len - t), dir: dirTo(0, 1), steps: n1, z0: 0 },
    { kind: 'landing', box: rect(0, len - t, a, len), z0: n1 },
    { kind: 'run', box: rect(a - t, 0, a, len - t), dir: dirTo(0, -1), steps: total - n1, z0: n1 }] };
}

/** A run's tread lines (each a segment across the run), bottom step first. */
export function treadsOf(p: Extract<FlightPart, { kind: 'run' }>): Array<{ p: Pt; q: Pt; i: number }> {
  const { box: b, dir, steps } = p, out: Array<{ p: Pt; q: Pt; i: number }> = [];
  for (let i = 1; i < steps; i++) {
    const f = i / steps;
    if (dir.y !== 0) { const y = dir.y > 0 ? b.y + b.d * f : b.y + b.d * (1 - f); out.push({ p: { x: b.x, y }, q: { x: b.x + b.w, y }, i }); }
    else { const x = dir.x > 0 ? b.x + b.w * f : b.x + b.w * (1 - f); out.push({ p: { x, y: b.y }, q: { x, y: b.y + b.d }, i }); }
  }
  return out;
}

/** Each step of a run as its own box, bottom first, with how many steps up its top is. */
export function stepsOf(p: Extract<FlightPart, { kind: 'run' }>): Array<{ box: Box; up: number }> {
  const { box: b, dir, steps, z0 } = p;
  return Array.from({ length: steps }, (_, i) => {
    const f0 = i / steps, f1 = (i + 1) / steps;
    const box = dir.y > 0 ? { x: b.x, y: b.y + b.d * f0, w: b.w, d: b.d / steps } : dir.y < 0 ? { x: b.x, y: b.y + b.d * (1 - f1), w: b.w, d: b.d / steps }
      : dir.x > 0 ? { x: b.x + b.w * f0, y: b.y, w: b.w / steps, d: b.d } : { x: b.x + b.w * (1 - f1), y: b.y, w: b.w / steps, d: b.d };
    return { box, up: z0 + i + 1 };
  });
}

/** Stairs on this floor that only arrive from the floor below (they sit over its stairs): drawn as the stairwell, not steps. */
export function arrives(room: Box, below: Box[]): boolean {
  return below.some(o => { const ix = Math.max(0, Math.min(o.x + o.w, room.x + room.w) - Math.max(o.x, room.x)), iy = Math.max(0, Math.min(o.y + o.d, room.y + room.d) - Math.max(o.y, room.y));
    return ix * iy > 0.5 * Math.min(o.w * o.d, room.w * room.d); });
}

// ── WHERE THE STAIRS ARE OPEN (owner 2026-12-06: "shouldn't the wall come down at the bottom and top of the stairs"; mockup
// JgdGFDfbDo5Sx7wLC5ad6x, "Approved") ────────────────────────────────────────────────────────────────────────────────────
// The bottom is open across the first run, where you step on; upstairs, the stairwell is open where you step off. Every
// other side is what the owner says: a wall, a railing or open. Each comes back as a stretch of the room's edge.
export type StairEdge = { p: Pt; q: Pt; kind: 'open' | 'rail' };
export const SIDES: readonly PlanSide[] = ['B', 'T', 'L', 'R'];
/** One side of a box, as drawn (x from the left, y back from the street). */
export function sideOf(b: Box, side: PlanSide): { p: Pt; q: Pt } {
  return side === 'B' ? { p: { x: b.x, y: b.y }, q: { x: b.x + b.w, y: b.y } } : side === 'T' ? { p: { x: b.x, y: b.y + b.d }, q: { x: b.x + b.w, y: b.y + b.d } }
    : side === 'L' ? { p: { x: b.x, y: b.y }, q: { x: b.x, y: b.y + b.d } } : { p: { x: b.x + b.w, y: b.y }, q: { x: b.x + b.w, y: b.y + b.d } };
}
const sideEdges = (b: Box, s: StairShape, skip: PlanSide, dflt: (side: PlanSide) => SideKind): StairEdge[] =>
  SIDES.filter(sd => sd !== skip).flatMap(sd => { const k = s.sides?.[sd] ?? dflt(sd); return k === 'wall' ? [] : [{ ...sideOf(b, sd), kind: k }]; });
/** Stairs that climb in this room: open across the first run where you step on, the other sides as said (a wall unless said). */
export function stairEdges(b: Box, s: StairShape = STRAIGHT): StairEdge[] {
  const first = flightOf(b, s).parts[0].box;
  return [{ ...sideOf(first, s.from), kind: 'open' }, ...sideEdges(b, s, s.from, () => 'wall')];
}
/** The side of this room where the flight from below comes out at the top. */
export function stepOffSide(b: Box, below: Flight): PlanSide {
  const e = below.walk[below.walk.length - 1];
  const gap: Record<PlanSide, number> = { B: Math.abs(e.y - b.y), T: Math.abs(b.y + b.d - e.y), L: Math.abs(e.x - b.x), R: Math.abs(b.x + b.w - e.x) };
  return SIDES.reduce((m, sd) => (gap[sd] < gap[m] ? sd : m), 'B' as PlanSide);
}
/** The stairwell upstairs (the stairs from below arrive here): open across the top run where you step off; the other sides
 *  as said, else a railing where `railBy` says the side faces a hall, else a wall. */
export function arrivalEdges(b: Box, s: StairShape | undefined, below: Flight, railBy: (side: PlanSide) => boolean): StairEdge[] {
  const off = stepOffSide(b, below), runs = below.parts.filter(p => p.kind === 'run'), last = runs[runs.length - 1].box;
  const o = sideOf(b, off), l = sideOf(last, off), flat = off === 'B' || off === 'T';
  // The top run's width, laid on this room's edge (the rooms may differ by inches).
  const p = flat ? { x: Math.max(o.p.x, l.p.x), y: o.p.y } : { x: o.p.x, y: Math.max(o.p.y, l.p.y) };
  const q = flat ? { x: Math.min(o.q.x, l.q.x), y: o.q.y } : { x: o.q.x, y: Math.min(o.q.y, l.q.y) };
  return [{ p, q, kind: 'open' }, ...sideEdges(b, s ?? STRAIGHT, off, sd => (railBy(sd) ? 'rail' : 'wall'))];
}
/** Does a side of the box face a hall-like space (a hall, landing, loft, family or bonus room) on the same floor? */
export function facesHall(b: Box, side: PlanSide, rooms: ReadonlyArray<Box & { kind: string }>): boolean {
  const e = sideOf(b, side), flat = side === 'B' || side === 'T';
  return rooms.some(o => /^(hall|entry|family|bonus|living|other)$/.test(o.kind) && SIDES.some(os => { const f = sideOf(o, os);
    if (flat ? Math.abs(f.p.y - f.q.y) > 1e-6 || Math.abs(f.p.y - e.p.y) > 0.6 : Math.abs(f.p.x - f.q.x) > 1e-6 || Math.abs(f.p.x - e.p.x) > 0.6) return false;
    const lo = flat ? Math.max(e.p.x, f.p.x) : Math.max(e.p.y, f.p.y), hi = flat ? Math.min(e.q.x, f.q.x) : Math.min(e.q.y, f.q.y);
    return hi - lo > 1; }));
}
