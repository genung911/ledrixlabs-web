// drawPlan — the floor plan the owner draws on their own footprint (owner 2026-12-05: "We build the damn floor plan on
// foot print we have. It turns into a manual floor plan builder… we select hall way, drag and drop, stretch, shrink, set.
// Add a bedroom, drag, drop, set size and so on. Then Ledrix can walk us through the rooms and ask for pictures"; "Just
// build it").
//
// The rooms are drawn in the outline's own feet (x from the left, y back from the street) and kept as the walk's
// FloorPlan (floorPlan.ts: y down from the back), marked `drawn`, never flipped — so the photo walk follows it room by room
// and takes each room's size from it, exactly as it follows a builder's plan.
//
// IMPORTS NOTHING but types, so `verify:draw-plan` runs it.
import type { Floor, InKind } from './insideWalk';
import type { FloorPlan, PlanLevel, PlanRoom } from './floorPlan';
import type { StairShape } from './stairs';

/** A drawn room, in the outline's feet. */
/** `stair`: a stairs room's shape (stairs.ts) — straight, or a landing and a turn; none = straight from the street side. */
export type DrawRoom = { id: string; name: string; kind: InKind; x: number; y: number; w: number; d: number; stair?: StairShape };

/** What the owner can add, in the order a house is usually drawn: halls first, then what hangs off them. */
export const DRAW_KINDS: Array<{ kind: InKind; label: string }> = [
  { kind: 'hall', label: 'Hallway' }, { kind: 'entry', label: 'Entry' }, { kind: 'living', label: 'Living room' }, { kind: 'kitchen', label: 'Kitchen' },
  { kind: 'dining', label: 'Dining room' }, { kind: 'family', label: 'Family room' }, { kind: 'bedroom', label: 'Bedroom' }, { kind: 'bathroom', label: 'Bathroom' },
  { kind: 'half_bath', label: 'Half bathroom' }, { kind: 'closet', label: 'Closet' }, { kind: 'pantry', label: 'Pantry' }, { kind: 'laundry', label: 'Laundry room' },
  { kind: 'office', label: 'Office' }, { kind: 'stairs', label: 'Stairway' }, { kind: 'bonus', label: 'Bonus room' }, { kind: 'utility', label: 'Utility room' },
];

// A ROOM INSIDE A ROOM (owner 2026-12-06: "I need a way to put a closet in a bedroom… I can't drop that though because of
// overlap"): a closet, pantry, bathroom, half bath or laundry may sit wholly inside a bigger room that isn't one of those —
// the bedroom's walk-in, the kitchen's pantry, the primary's bath. Anything else on top of another room is an overlap.
export const NESTS: readonly InKind[] = ['closet', 'pantry', 'bathroom', 'half_bath', 'laundry'];
type KBox = { x: number; y: number; w: number; d: number; kind: InKind };
const within = (a: KBox, b: KBox) => a.x >= b.x - 0.01 && a.y >= b.y - 0.01 && a.x + a.w <= b.x + b.w + 0.01 && a.y + a.d <= b.y + b.d + 0.01;
/** `a` sits inside `b` as one of its spaces. */
export const nestedIn = (a: KBox, b: KBox) => NESTS.includes(a.kind) && !NESTS.includes(b.kind) && within(a, b);
/** Two rooms that may not be drawn where they are: more than a square foot shared, and neither inside the other. */
export function clashes(a: KBox, b: KBox): boolean {
  const shared = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.d, b.y + b.d) - Math.max(a.y, b.y));
  return shared > 1 && !nestedIn(a, b) && !nestedIn(b, a);
}

/** The next free name of a kind: "Bedroom", then "Bedroom 2", "Bedroom 3". */
export function nameFor(kind: InKind, rooms: readonly DrawRoom[]): string {
  const base = DRAW_KINDS.find(k => k.kind === kind)?.label ?? 'Room';
  const used = new Set(rooms.map(r => r.name.toLowerCase()));
  if (!used.has(base.toLowerCase())) return base;
  for (let n = 2; n < 100; n++) if (!used.has(`${base} ${n}`.toLowerCase())) return `${base} ${n}`;
  return `${base} ${rooms.length + 1}`;
}

/** The room under a point (the smallest one, so a closet inside a bedroom's box is the one tapped). */
export function roomAt(rooms: readonly DrawRoom[], x: number, y: number): DrawRoom | null {
  return rooms.filter(r => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.d).sort((a, b) => a.w * a.d - b.w * b.d)[0] ?? null;
}

/** A room turned a quarter about its middle (width and depth swap). */
export const turned = (r: DrawRoom): DrawRoom => ({ ...r, x: r.x + r.w / 2 - r.d / 2, y: r.y + r.d / 2 - r.w / 2, w: r.d, d: r.w });

const r1 = (v: number) => Math.round(v * 10) / 10;
/** The drawn floors as the walk's floor plan: each level the outline's size, rooms measured down from the back. */
export function toFloorPlan(floors: Partial<Record<Floor, DrawRoom[]>>, W: number, D: number, at = Date.now(), doors: Partial<Record<Floor, DrawDoor[]>> = {}): FloorPlan | null {
  const levels: PlanLevel[] = (['main', 'upper', 'lower'] as Floor[]).filter(f => floors[f]?.length).map(level => {
    const rooms = floors[level]!, mine = (doors[level] ?? []).filter(dd => rooms.some(r => r.id === dd.roomId));
    return {
      level, W: r1(W), D: r1(D),
      rooms: rooms.map((r): PlanRoom => ({ id: r.id, planName: r.name, name: r.name, kind: r.kind, x: r1(r.x), y: r1(D - r.y - r.d), w: r1(r.w), d: r1(r.d), fromLabel: false, ...(r.stair ? { stair: r.stair } : {}) })),
      // As drawn (to edit again), and where each is on the plan with the rooms it joins (for the walk and the cutaway).
      ...(mine.length ? { draw: mine, doors: mine.map(dd => { const s = doorSeg(rooms.find(r => r.id === dd.roomId)!, dd);
        return { id: dd.id, kind: dd.kind, rooms: joinsOf(dd, rooms), x1: r1(s.p.x), y1: r1(D - s.p.y), x2: r1(s.q.x), y2: r1(D - s.q.y) }; }) } : {}),
    };
  });
  return levels.length ? { at, levels, flipped: false, drawn: true } : null;
}
/** A drawn plan's doors and windows, as drawn (to edit again). */
export function doorsFromFloorPlan(p: FloorPlan | null | undefined): Partial<Record<Floor, DrawDoor[]>> {
  const out: Partial<Record<Floor, DrawDoor[]>> = {};
  if (!p?.drawn) return out;
  for (const lv of p.levels) if (Array.isArray(lv.draw) && lv.draw.length) out[lv.level] = lv.draw as DrawDoor[];
  return out;
}
/** A drawn plan back into rooms on the outline (for editing it again). */
export function fromFloorPlan(p: FloorPlan | null | undefined): Partial<Record<Floor, DrawRoom[]>> {
  const out: Partial<Record<Floor, DrawRoom[]>> = {};
  if (!p?.drawn) return out;
  for (const lv of p.levels) out[lv.level] = lv.rooms.map(r => ({ id: r.id, name: r.name, kind: r.kind, x: r.x, y: r1(lv.D - r.y - r.d), w: r.w, d: r.d, ...(r.stair ? { stair: r.stair } : {}) }));
  return out;
}

// ── DOORS AND WINDOWS (owner 2026-12-05: RoomSketcher/magicplan put doors on walls; "Straight to build") ─────────────────
// A door belongs to a room's wall: which side, how far along it (its middle, feet from the wall's start) and how wide. It
// moves and stretches with the room. On a wall two rooms share it joins them (the walk goes through it); on an outside
// wall it's a way out. Windows are the same, on any wall.
/** `open`: no wall at all where two rooms meet (open concept); `half`: a waist-high wall there (a bar or counter). Both run
 *  the whole stretch the two rooms share (owner 2026-12-06: "How could I tell it I have an open concept"; mockup
 *  JgdGFDfbDo5Sx7wLC5ad6x, "Approved"). */
export type DoorKind = 'door' | 'opening' | 'sliding' | 'bifold' | 'barn' | 'window' | 'open' | 'half' | 'french' | 'pocket';
/** A window's kind (owner 2026-12-06, mockup CrtWBLJrB6EGtH3NhyKKnT, "Approved"): what it looks like and how high it sits —
 *  sill and head in feet off the floor. The high strip is the short, wide one up high (a shower, a modern house). */
export type WinStyle = 'standard' | 'tall' | 'picture' | 'high' | 'slider' | 'small';
export const WIN_STYLES: Record<WinStyle, { name: string; sill: number; head: number }> = {
  standard: { name: 'Standard', sill: 3, head: 7 }, tall: { name: 'Tall', sill: 1.5, head: 7.5 }, picture: { name: 'Picture', sill: 2, head: 7 },
  high: { name: 'High strip', sill: 6, head: 7.5 }, slider: { name: 'Sliding', sill: 3.5, head: 6.5 }, small: { name: 'Small', sill: 4.5, head: 6.5 },
};
export type Side = 'L' | 'R' | 'B' | 'T';
/** `style`: a window's kind (WIN_STYLES); none is a standard window. */
export type DrawDoor = { id: string; roomId: string; side: Side; at: number; w: number; kind: DoorKind; style?: WinStyle };
type Pt = { x: number; y: number };
type Box = { x: number; y: number; w: number; d: number };

/** A room's wall: left, right, bottom (the street side) or top. */
export function edgeOf(r: Box, side: Side): { p: Pt; q: Pt } {
  return side === 'L' ? { p: { x: r.x, y: r.y }, q: { x: r.x, y: r.y + r.d } } : side === 'R' ? { p: { x: r.x + r.w, y: r.y }, q: { x: r.x + r.w, y: r.y + r.d } }
    : side === 'B' ? { p: { x: r.x, y: r.y }, q: { x: r.x + r.w, y: r.y } } : { p: { x: r.x, y: r.y + r.d }, q: { x: r.x + r.w, y: r.y + r.d } };
}
const lenOf = (r: Box, side: Side) => (side === 'L' || side === 'R' ? r.d : r.w);
/** Where a door is drawn: on its wall, kept whole inside it (a wall shorter than the door gets the whole wall). */
/** What a drawn door IS on the cutaway: what the owner named it, never guessed from its width (owner 2026-12-06: "I chose 6'
 *  and that is a slider. It should say slider not 6' since nobody knows what door it is unless labeled with a name").
 *  A slider is glass in the wall; a door, bifold or barn door is an opening with a copper head. */
export function openingKindOf(dd: Pick<DrawDoor, 'kind'>): 'door' | 'window' | 'opening' | 'slider' | 'barn' | 'open' | 'half' {
  return dd.kind === 'sliding' || dd.kind === 'french' ? 'slider' : dd.kind === 'bifold' || dd.kind === 'pocket' ? 'door' : dd.kind;
}
export function doorSeg(r: Box, dd: Pick<DrawDoor, 'side' | 'at' | 'w'>): { p: Pt; q: Pt } {
  const e = edgeOf(r, dd.side), L = lenOf(r, dd.side), w = Math.min(dd.w, L), c = Math.min(Math.max(dd.at, w / 2), L - w / 2);
  const ux = (e.q.x - e.p.x) / (L || 1), uy = (e.q.y - e.p.y) / (L || 1);
  return { p: { x: e.p.x + ux * (c - w / 2), y: e.p.y + uy * (c - w / 2) }, q: { x: e.p.x + ux * (c + w / 2), y: e.p.y + uy * (c + w / 2) } };
}
/** A door on the room's wall nearest a tap (within 2½ ft of it), its middle where the tap was. */
export function doorAt(r: DrawRoom, x: number, y: number, w: number, kind: DoorKind, id: string): DrawDoor | null {
  let best: { side: Side; at: number; d: number } | null = null;
  for (const side of ['L', 'R', 'B', 'T'] as Side[]) {
    const e = edgeOf(r, side), L = lenOf(r, side), ux = (e.q.x - e.p.x) / (L || 1), uy = (e.q.y - e.p.y) / (L || 1);
    const t = Math.min(Math.max((x - e.p.x) * ux + (y - e.p.y) * uy, 0), L);
    const d = Math.hypot(x - (e.p.x + ux * t), y - (e.p.y + uy * t));
    if (d <= 2.5 && (!best || d < best.d)) best = { side, at: t, d };
  }
  return best ? { id, roomId: r.id, side: best.side, at: Math.round(best.at * 2) / 2, w, kind } : null;
}
/** The wall the room shares with the room beside it, nearest a tap (within 2½ ft), as an open or half wall the length of
 *  the stretch they share. null on an outside wall (a closet inside the room never lies on its edge from the other side). */
export function sharedWallAt(r: DrawRoom, rooms: readonly DrawRoom[], x: number, y: number, kind: 'open' | 'half', id: string): DrawDoor | null {
  const hit = doorAt(r, x, y, 1, kind, id); if (!hit) return null;
  const e = edgeOf(r, hit.side), flat = hit.side === 'B' || hit.side === 'T', at = flat ? x : y, start = flat ? e.p.x : e.p.y;
  const spans = rooms.filter(o => o.id !== r.id).flatMap(o => {
    const line = hit.side === 'B' ? o.y + o.d : hit.side === 'T' ? o.y : hit.side === 'L' ? o.x + o.w : o.x;
    if (Math.abs(line - (flat ? e.p.y : e.p.x)) > 0.6) return [];
    const lo = Math.max(start, flat ? o.x : o.y), hi = Math.min(flat ? e.q.x : e.q.y, flat ? o.x + o.w : o.y + o.d);
    return hi - lo >= 1 ? [{ lo, hi }] : []; });
  const s = spans.find(z => at >= z.lo - 0.5 && at <= z.hi + 0.5) ?? null;
  return s ? { id, roomId: r.id, side: hit.side, at: r1((s.lo + s.hi) / 2 - start), w: r1(s.hi - s.lo), kind } : null;
}
/** The door or window under a tap (within 1½ ft of it). */
export function pickDoor(doors: readonly DrawDoor[], rooms: readonly DrawRoom[], x: number, y: number): DrawDoor | null {
  let best: DrawDoor | null = null, bd = 1.5;
  for (const dd of doors) {
    const r = rooms.find(z => z.id === dd.roomId); if (!r) continue;
    const s = doorSeg(r, dd), vx = s.q.x - s.p.x, vy = s.q.y - s.p.y, l2 = vx * vx + vy * vy || 1;
    const t = Math.max(0, Math.min(1, ((x - s.p.x) * vx + (y - s.p.y) * vy) / l2)), d = Math.hypot(x - (s.p.x + vx * t), y - (s.p.y + vy * t));
    if (d < bd) { bd = d; best = dd; }
  }
  return best;
}
/** The rooms a door joins: its own, and any whose wall it sits on too (a shared wall). One room: a way out. */
export function joinsOf(dd: DrawDoor, rooms: readonly DrawRoom[]): string[] {
  const r = rooms.find(z => z.id === dd.roomId); if (!r) return [];
  const s = doorSeg(r, dd), m = { x: (s.p.x + s.q.x) / 2, y: (s.p.y + s.q.y) / 2 };
  const on = (o: DrawRoom) => (['L', 'R', 'B', 'T'] as Side[]).some(sd => { const e = edgeOf(o, sd);
    return Math.abs(e.p.x - e.q.x) < 1e-6 ? Math.abs(m.x - e.p.x) < 0.6 && m.y >= Math.min(e.p.y, e.q.y) - 0.1 && m.y <= Math.max(e.p.y, e.q.y) + 0.1
      : Math.abs(m.y - e.p.y) < 0.6 && m.x >= Math.min(e.p.x, e.q.x) - 0.1 && m.x <= Math.max(e.p.x, e.q.x) + 0.1; });
  // …and the room a closet (or bath, pantry) sits inside: its door opens into that room.
  const holds = (o: DrawRoom) => m.x > o.x + 0.3 && m.x < o.x + o.w - 0.3 && m.y > o.y + 0.3 && m.y < o.y + o.d - 0.3;
  return [r.id, ...rooms.filter(o => o.id !== r.id && (on(o) || holds(o))).map(o => o.id)];
}

// ── A ROOM SHRINKS TO THE SPACE LEFT (owner 2026-12-05: "if I select a room or stairs, it should reduce size to fit in
// largest available space left") ──────────────────────────────────────────────────────────────────────────────────────
/** The biggest free rectangle on a half-foot grid (`free` says whether a point is open floor), as a box in feet. */
export function largestFree(free: (x: number, y: number) => boolean, W: number, D: number, step = 0.5): Box | null {
  const cols = Math.floor(W / step), rows = Math.floor(D / step);
  if (cols < 1 || rows < 1) return null;
  const h = new Array<number>(cols).fill(0);
  let best: Box | null = null, bestA = 0;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) h[i] = free((i + 0.5) * step, (j + 0.5) * step) ? h[i] + 1 : 0;
    // The largest rectangle under this row's histogram (each bar is how many free cells stand above it).
    const st: number[] = [];
    for (let i = 0; i <= cols; i++) {
      const cur = i < cols ? h[i] : 0;
      while (st.length && h[st[st.length - 1]] >= cur) {
        const top = st.pop()!, height = h[top], left = st.length ? st[st.length - 1] + 1 : 0, wid = i - left, a = height * wid;
        if (a > bestA) { bestA = a; best = { x: left * step, y: (j - height + 1) * step, w: wid * step, d: height * step }; }
      }
      st.push(i);
    }
  }
  return best;
}
/** A room of `want` size placed in the biggest free space: its own size where it fits, else shrunk to the space (turned
 *  if that keeps more of it); null when the space is under 3 × 3 ft. */
export function fitRoom(space: Box | null, want: { w: number; d: number }): Box | null {
  if (!space || space.w < 3 || space.d < 3) return null;
  const a = { w: Math.min(want.w, space.w), d: Math.min(want.d, space.d) }, b = { w: Math.min(want.d, space.w), d: Math.min(want.w, space.d) };
  const z = a.w * a.d >= b.w * b.d ? a : b;
  return { x: space.x, y: space.y, w: z.w, d: z.d };
}

// ── WALLS THAT SHOULD BE ONE WALL (owner 2026-12-05: "when can we snap walls together so I don't have two walls next to each
// other") ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** The room just moved, its edges snapped within a foot onto the outside walls' lines (`xs`, `ys`) and the other rooms'
 *  edges — so a gap of a few inches closes and two walls side by side become one. It keeps at least 3 ft a side. */
export function snapRoom(r: DrawRoom, others: readonly DrawRoom[], xs: readonly number[], ys: readonly number[], reach = 1): DrawRoom {
  const lx = [...xs, ...others.flatMap(o => [o.x, o.x + o.w])], ly = [...ys, ...others.flatMap(o => [o.y, o.y + o.d])];
  const near = (v: number, ls: number[]) => { let b = v, bd = reach; for (const l of ls) { const d = Math.abs(l - v); if (d > 1e-6 && d <= bd) { bd = d; b = l; } } return b; };
  const x0 = near(r.x, lx), x1 = near(r.x + r.w, lx), y0 = near(r.y, ly), y1 = near(r.y + r.d, ly);
  const w = x1 - x0, d = y1 - y0;
  return { ...r, ...(w >= 3 ? { x: r1(x0), w: r1(w) } : {}), ...(d >= 3 ? { y: r1(y0), d: r1(d) } : {}) };
}

// ── THE PHOTOS CHECK THE DRAWING (owner 2026-12-05: "will taking pictures help align doors properly, check measurements";
// "Build it with both those") ─────────────────────────────────────────────────────────────────────────────────────────
/** Is there a drawn door or window on this wall of the room (its own, or a neighbour's on the same wall)? */
export function hasDoorOn(room: DrawRoom, side: Side, rooms: readonly DrawRoom[], doors: readonly DrawDoor[]): boolean {
  const e = edgeOf(room, side), flat = Math.abs(e.p.y - e.q.y) < 1e-6;
  return doors.some(dd => {
    if (dd.kind === 'window') return false;
    if (dd.roomId === room.id) return dd.side === side;
    const o = rooms.find(z => z.id === dd.roomId); if (!o) return false;
    const s = doorSeg(o, dd), m = { x: (s.p.x + s.q.x) / 2, y: (s.p.y + s.q.y) / 2 };
    return flat ? Math.abs(m.y - e.p.y) < 0.6 && m.x >= e.p.x - 0.1 && m.x <= e.q.x + 0.1 : Math.abs(m.x - e.p.x) < 0.6 && m.y >= e.p.y - 0.1 && m.y <= e.q.y + 0.1;
  });
}
/** The doors the photos saw on a wall the drawing has none on — each one is asked about, once. */
export function doorsToAsk(room: DrawRoom, seen: ReadonlyArray<{ key: string; side: Side; kind: DoorKind; label: string }>, rooms: readonly DrawRoom[], doors: readonly DrawDoor[],
  answered: Readonly<Record<string, string>> = {}): Array<{ key: string; side: Side; kind: DoorKind; label: string }> {
  const sides = new Set<Side>();
  return seen.filter(d => { if (answered[d.key] || sides.has(d.side) || hasDoorOn(room, d.side, rooms, doors)) return false; sides.add(d.side); return true; });
}
/** The size the photos read, when it differs from the drawing by more than `tol` feet either way: as the room's width ×
 *  depth (its longer side kept the way it's drawn). null when they agree. */
export function sizeToAsk(room: DrawRoom, seen: { long: number; short: number } | undefined, tol = 2): { w: number; d: number } | null {
  if (!seen) return null;
  const L = seen.long / 12, S = seen.short / 12, wide = room.w >= room.d;
  const w = r1(wide ? L : S), d = r1(wide ? S : L);
  return Math.abs(w - room.w) > tol || Math.abs(d - room.d) > tol ? { w, d } : null;
}
/** A side of the plan ("left", "back"…) as a drawn room's wall. */
export const sideOfPlan = (s: 'left' | 'right' | 'back' | 'front'): Side => (s === 'left' ? 'L' : s === 'right' ? 'R' : s === 'back' ? 'T' : 'B');

// ─── OVERLAPS ARE ALLOWED, SHOWN AND SETTLED (owner 2026-12-07, mockup PiC26g4eFhefrDQukV2Eze, "Mockup approved") ─────
// "When Ledrix reads a room and I approved dimensions, the room overlapped… Are we able to let rooms overlap, but make that
// area red on the 2d layout and suggest fixes or give options to fix?" A drag, a typed size or a read may leave two rooms
// overlapping; the shared area is drawn red with its size, and these are the fixes, best first.

/** The narrowest a room of each kind can honestly be, in feet: a fix that leaves less is offered but flagged. */
const MIN_WIDE: Partial<Record<InKind, number>> = { closet: 2, pantry: 2, hall: 3, entry: 4, half_bath: 3, laundry: 4, bathroom: 5, stairs: 3, utility: 3 };
export const minWide = (k: InKind) => MIN_WIDE[k] ?? 7;
const ft1 = (v: number) => Math.round(v * 10) / 10;
const ftWord = (v: number) => `${ft1(v)} ft`;

/** Two rooms that overlap, and the area they share. */
export type Clash = { a: DrawRoom; b: DrawRoom; box: Box };
/** Every pair of rooms on one floor that overlap (clashes: more than a square foot, neither nested in the other). */
export function clashList(rooms: readonly DrawRoom[]): Clash[] {
  const out: Clash[] = [];
  for (let i = 0; i < rooms.length; i++) for (let j = i + 1; j < rooms.length; j++) {
    const a = rooms[i], b = rooms[j]; if (!clashes(a, b)) continue;
    const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
    out.push({ a, b, box: { x, y, w: Math.min(a.x + a.w, b.x + b.w) - x, d: Math.min(a.y + a.d, b.y + b.d) - y } });
  }
  return out;
}

/** One way to end an overlap: one room's wall moved to the other's. `ok` false when it leaves that room too narrow. */
export type ClashFix = { roomId: string; next: DrawRoom; title: string; sub: string; ok: boolean; change: number };
/** The fixes for one overlap: each room's wall that crosses into the other pulled back to the other's wall, on whichever
 *  side ends it. Plausible fixes first, then the smallest change of area. */
export function clashFixes(c: Clash): ClashFix[] {
  const fixes: ClashFix[] = [];
  const add = (r: DrawRoom, o: DrawRoom, next: DrawRoom, axis: 'w' | 'd') => {
    if (next.w < 0.5 || next.d < 0.5) return;
    const size = axis === 'w' ? next.w : next.d, word = axis === 'w' ? 'wide' : 'deep';
    const ok = Math.min(next.w, next.d) >= minWide(r.kind) - 0.01;
    const keep = axis === 'w' ? o.w : o.d;
    fixes.push({ roomId: r.id, next, ok, change: Math.abs(r.w * r.d - next.w * next.d),
      title: `${r.name} is ${ftWord(size)} ${word}`,
      sub: ok ? `Its wall moves to the ${o.name.toLowerCase()}'s · ${o.name} stays ${ftWord(keep)}` : `Too narrow for a${/^[aeiou]/i.test(r.name) ? 'n' : ''} ${r.name.toLowerCase()}` });
  };
  for (const [r, o] of [[c.a, c.b], [c.b, c.a]] as const) {
    // r's right wall back to o's left, or r's left wall up to o's right; the same front to back.
    if (r.x < o.x) add(r, o, { ...r, w: o.x - r.x }, 'w');
    if (r.x + r.w > o.x + o.w) add(r, o, { ...r, x: o.x + o.w, w: r.x + r.w - (o.x + o.w) }, 'w');
    if (r.y < o.y) add(r, o, { ...r, d: o.y - r.y }, 'd');
    if (r.y + r.d > o.y + o.d) add(r, o, { ...r, y: o.y + o.d, d: r.y + r.d - (o.y + o.d) }, 'd');
  }
  return fixes.sort((p, q) => (p.ok === q.ok ? p.change - q.change : p.ok ? -1 : 1));
}
/** How an overlap is said: "They share a strip 3 ft wide and 12 ft long." */
export const clashWords = (c: Clash) => {
  const thin = Math.min(c.box.w, c.box.d), long = Math.max(c.box.w, c.box.d);
  return `They share a strip ${ftWord(thin)} wide and ${ftWord(long)} long.`;
};

// ─── ACROSS THE FRONT (same mockup, part 2): the street wall, left to right, as a builder's plan states it ────────────
/** One stretch of the front: the room (or the garage) nearest the street over [x0, x1]. */
export type FrontSeg = { id: string; name: string; x0: number; x1: number };
/** The front, left to right: for each stretch, whatever is nearest the street (y is back from the street). The garage is
 *  passed in like a room (id 'garage'). Stretches with nothing are left out. */
export function acrossFront(boxes: ReadonlyArray<Box & { id: string; name: string }>, W: number): FrontSeg[] {
  const xs = [...new Set([0, W, ...boxes.flatMap(b => [b.x, b.x + b.w])].map(ft1))].filter(x => x >= 0 && x <= W).sort((p, q) => p - q);
  const segs: FrontSeg[] = [];
  for (let i = 0; i < xs.length - 1; i++) {
    const m = (xs[i] + xs[i + 1]) / 2;
    const at = boxes.filter(b => m > b.x && m < b.x + b.w).sort((p, q) => p.y - q.y)[0];
    if (!at) continue;
    const last = segs[segs.length - 1];
    if (last && last.id === at.id && Math.abs(last.x1 - xs[i]) < 0.05) last.x1 = xs[i + 1];
    else segs.push({ id: at.id, name: at.name, x0: xs[i], x1: xs[i + 1] });
  }
  return segs;
}
/** The front's stretches set to new widths (same order): where each stretch now starts and ends. */
export function frontSpans(segs: readonly FrontSeg[], widths: readonly number[]): Array<[number, number]> {
  let x = segs.length ? segs[0].x0 : 0;
  return segs.map((_, i) => { const a = x; x = ft1(x + widths[i]); return [a, x]; });
}
/** The walls between stretches that moved: [old x, new x] — for the outline and the garage to follow. */
export function frontMoves(segs: readonly FrontSeg[], widths: readonly number[]): Array<[number, number]> {
  const sp = frontSpans(segs, widths);
  return segs.slice(0, -1).map((s, i): [number, number] => [s.x1, sp[i][1]]).filter(([o, n]) => Math.abs(o - n) > 0.05);
}
/** Each room on the front takes its stretches' new edges — the whole room, even where part of it hid behind another room
 *  (that hidden part is the overlap the new widths settle). Rooms off the front stay; anything that then overlaps is red. */
export function frontRooms(rooms: readonly DrawRoom[], segs: readonly FrontSeg[], widths: readonly number[]): DrawRoom[] {
  const sp = frontSpans(segs, widths);
  return rooms.map(r => { const mine = segs.map((s, i) => (s.id === r.id ? sp[i] : null)).filter((v): v is [number, number] => !!v);
    if (!mine.length) return r;
    const x0 = Math.min(...mine.map(m => m[0])), x1 = Math.max(...mine.map(m => m[1]));
    return Math.abs(x0 - r.x) < 0.05 && Math.abs(x1 - (r.x + r.w)) < 0.05 ? r : { ...r, x: x0, w: ft1(x1 - x0) }; });
}
