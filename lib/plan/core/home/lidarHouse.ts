// lidarHouse — the LiDAR scan as a Ledrix floor plan (owner 2026-12-05, canvas ALAmdPTZoQoaKB9N9VuvMK board 12,
// "Approved. Build and install").
//
// PURE and import-free (verify:lidar-house runs it). The scan comes in Apple's world metres on the floor ([x, z]); the
// plan is feet, x across and y "back", squared to the house's own walls (Polycam's trick: turn everything so the longest
// walls run square to the screen) and moved so the house starts at 0, 0. Each room gets an outline (its floor, else its
// walls' ends), a name (Apple's room label, else what was found in it — a fridge means a kitchen), and its things.

export type XZ = [number, number];
export type Seg = { id: string; p: XZ; q: XZ; height?: number };
export type ScanRoomIn = { id: string; walls: Seg[]; doors: Seg[]; windows: Seg[]; openings: Seg[];
  floors: Array<{ id: string; outline: XZ[] }>; objects: Array<{ id: string; category: string; center: XZ }>; sections: Array<{ label: string; center: XZ }>;
  snaps?: Array<{ uri: string; pos: XZ; dir: XZ }> };
import type { Flight } from './stairs';
export type Pt = { x: number; y: number };
export type PlanRoom = { id: string; name: string; poly: Pt[]; sqft: number; finds: string[]; photo?: string };
export type PlanWall = { p: Pt; q: Pt; ext: boolean;
  /** The owner's fix on this wall (index into the saved fixes) and what it was: typed ("measured") or dragged ("moved"). */
  fix?: number; fixed?: 'measured' | 'moved' };
/** `open` / `half` / `rail`: a drawn plan's open wall, half wall and stairs railing — gaps in the walls, the last two with
 *  something low standing in them. */
/** `id`: the drawn door or window it is (editable on the 3D house); `sill`/`head`: a drawn window's height off the floor. */
export type PlanOpening = { p: Pt; q: Pt; kind: 'door' | 'window' | 'opening' | 'slider' | 'garage_door' | 'barn' | 'open' | 'half' | 'rail'; id?: string; sill?: number; head?: number };
/** ONE FORMAT FOR BOTH BUILDERS (owner 2026-12-05: "Do this one"): the LiDAR scan and the photo walk both become this —
 *  rooms as outlines, walls, openings, the things found and the doorway photos — so naming, the cutaway, the 2D plan and
 *  its sizes are written once. `ceilingFt` only from a scan. */
export type LidarPlan = { rooms: PlanRoom[]; walls: PlanWall[]; openings: PlanOpening[]; W: number; D: number; sqft: number;
  things?: Array<{ category: string; at: Pt }>; snaps?: Array<{ uri: string; at: Pt; ahead: Pt }>; ceilingFt?: number;
  /** Drawn stairs climbing from this floor, and the ones from the floor below arriving here (stairs.ts). */
  flights?: Flight[]; arrivals?: Flight[];
  /** How far the plan was moved to start at 0,0 (feet, before any turn): two scans of the same house compare by it. */
  shift?: Pt;
  /** Where the drawing sits in the scan's own (squared) world: drawn = quarter(world, r) + o. Every turn, move and stack
   *  below updates it, so a tap on the drawing always finds its place in the world — what a wall fix is pinned to. */
  frame?: Frame;
  /** The owner's wall fixes that no longer line up with the scan (a rescan moved that wall more than 2 ft). */
  lost?: number[] };
export type Frame = { r: number; o: Pt };
export type HousePlan = LidarPlan;

const FT = 3.28084;
const SECTION_NAME: Record<string, string> = { kitchen: 'Kitchen', bathroom: 'Bathroom', bedroom: 'Bedroom', livingRoom: 'Living room', diningRoom: 'Dining room' };
// What a found thing says about the room it's in, strongest first.
const ROOM_BY_THING: Array<[RegExp, string]> = [
  [/^(toilet|bathtub)$/, 'Bathroom'], [/^(refrigerator|stove|oven|dishwasher)$/, 'Kitchen'], [/^washerDryer$/, 'Laundry room'],
  [/^bed$/, 'Bedroom'], [/^fireplace$/, 'Living room'], [/^(sofa|television)$/, 'Living room'], [/^table$/, 'Dining room'],
];
/** The things worth keeping as Ledrix things (furniture is not), with their system. */
export const THING_OF: Record<string, { name: string; systemId: string }> = {
  refrigerator: { name: 'Refrigerator', systemId: 'appliances' }, stove: { name: 'Range', systemId: 'appliances' },
  oven: { name: 'Oven', systemId: 'appliances' }, dishwasher: { name: 'Dishwasher', systemId: 'appliances' },
  washerDryer: { name: 'Washer and dryer', systemId: 'appliances' }, sink: { name: 'Sink', systemId: 'plumbing' },
  toilet: { name: 'Toilet', systemId: 'plumbing' }, bathtub: { name: 'Bathtub', systemId: 'plumbing' },
  fireplace: { name: 'Fireplace', systemId: 'fireplace' },
};

/** The room's name from what the scan saw: Apple's label first, then the strongest thing in it, else "Room n". */
export function guessName(r: Pick<ScanRoomIn, 'sections' | 'objects'>, n: number): string {
  const sec = r.sections.map(s => SECTION_NAME[s.label]).find(Boolean);
  if (sec) return sec;
  const cats = r.objects.map(o => o.category);
  for (const [re, name] of ROOM_BY_THING) if (cats.some(c => re.test(c))) return name;
  return `Room ${n}`;
}
/** The other names worth offering for a room (the guess first). */
export function nameChoices(guess: string): string[] {
  const all = ['Kitchen', 'Living room', 'Dining room', 'Bedroom', 'Bathroom', 'Laundry room', 'Hallway', 'Office', 'Garage', 'Closet'];
  return [guess, ...all.filter(n => n !== guess)].slice(0, 6);
}
/** The things found in a room, as Ledrix things (one of each). */
export function findsOf(r: Pick<ScanRoomIn, 'objects'>): string[] {
  return [...new Set(r.objects.map(o => THING_OF[o.category]?.name).filter(Boolean) as string[])];
}

/** The angle (radians) that squares the house: the length-weighted direction of its walls, folded into 90°. */
export function squareAngle(segs: Seg[]): number {
  let sx = 0, sy = 0;
  for (const s of segs) {
    const dx = s.q[0] - s.p[0], dz = s.q[1] - s.p[1], L = Math.hypot(dx, dz);
    const a4 = 4 * Math.atan2(dz, dx);                          // ×4 folds 0°, 90°, 180°, 270° together
    sx += Math.cos(a4) * L; sy += Math.sin(a4) * L;
  }
  return sx || sy ? Math.atan2(sy, sx) / 4 : 0;
}
const area = (poly: Pt[]) => Math.abs(poly.reduce((s, v, i) => { const w = poly[(i + 1) % poly.length]; return s + v.x * w.y - w.x * v.y; }, 0)) / 2;
/** Points around their centre, in order — a room outline from its wall ends when the floor outline is missing. */
function ring(ps: Pt[]): Pt[] {
  if (ps.length < 3) return ps;
  const c = { x: ps.reduce((s, v) => s + v.x, 0) / ps.length, y: ps.reduce((s, v) => s + v.y, 0) / ps.length };
  return [...ps].sort((a, b) => Math.atan2(a.y - c.y, a.x - c.x) - Math.atan2(b.y - c.y, b.x - c.x));
}

/** The scan as a plan in feet. `names` (room id → name) are the owner's; anything not named keeps its guess. */
export function planOf(rooms: ScanRoomIn[], names: Record<string, string> = {}): LidarPlan {
  // The walls' angle is measured in Apple's x/z; the plan flips z (y = −z), which flips the angle — so turning by +angle
  // squares the house on the plan.
  const a = squareAngle(rooms.flatMap(r => r.walls));
  const turn = ([x, z]: XZ): Pt => { const X = x * FT, Y = -z * FT; return { x: X * Math.cos(a) - Y * Math.sin(a), y: X * Math.sin(a) + Y * Math.cos(a) }; };
  const all = rooms.flatMap(r => [...r.walls.flatMap(w => [w.p, w.q]), ...r.floors.flatMap(f => f.outline)]).map(turn);
  if (!all.length) return { rooms: [], walls: [], openings: [], W: 0, D: 0, sqft: 0 };
  const mx = Math.min(...all.map(v => v.x)), my = Math.min(...all.map(v => v.y));
  const T = (xz: XZ): Pt => { const v = turn(xz); return { x: v.x - mx, y: v.y - my }; };
  const W = Math.max(...all.map(v => v.x)) - mx, D = Math.max(...all.map(v => v.y)) - my;

  const out: PlanRoom[] = rooms.map((r, i) => {
    const floor = r.floors.find(f => f.outline.length >= 3);
    const poly = floor ? floor.outline.map(T) : ring(r.walls.flatMap(w => [T(w.p), T(w.q)]));
    return { id: r.id, name: names[r.id] ?? guessName(r, i + 1), poly, sqft: Math.round(area(poly)), finds: findsOf(r) };
  });
  // A wall two rooms share is one wall, inside the house; a wall only one room has is an outside wall.
  const segs = rooms.flatMap((r, ri) => r.walls.map(w => ({ ri, p: T(w.p), q: T(w.q) })));
  const mid = (s: { p: Pt; q: Pt }) => ({ x: (s.p.x + s.q.x) / 2, y: (s.p.y + s.q.y) / 2 });
  const along = (s: { p: Pt; q: Pt }, m: Pt) => {
    const vx = s.q.x - s.p.x, vy = s.q.y - s.p.y, l2 = vx * vx + vy * vy || 1, t = Math.max(0, Math.min(1, ((m.x - s.p.x) * vx + (m.y - s.p.y) * vy) / l2));
    return Math.hypot(m.x - (s.p.x + vx * t), m.y - (s.p.y + vy * t));
  };
  const walls: PlanWall[] = [];
  segs.forEach((s, i) => {
    const twin = segs.findIndex((o, j) => j !== i && o.ri !== s.ri && along(o, mid(s)) < 1.2);
    if (twin >= 0 && twin < i) return;                       // drawn once, from the first room that has it
    walls.push({ p: s.p, q: s.q, ext: twin < 0 });
  });
  const openings: PlanOpening[] = rooms.flatMap(r => [
    ...r.doors.map(d => ({ p: T(d.p), q: T(d.q), kind: 'door' as const })),
    ...r.windows.map(d => ({ p: T(d.p), q: T(d.q), kind: 'window' as const })),
    ...r.openings.map(d => ({ p: T(d.p), q: T(d.q), kind: 'opening' as const })),
  ]);
  const things = rooms.flatMap(r => r.objects.map(o => ({ category: o.category, at: T(o.center) })));
  // A doorway photo looks INTO the room ahead of it: 1.2 m in front of the phone is the room it shows.
  const snaps = rooms.flatMap(r => (r.snaps ?? []).map(sn => ({ uri: sn.uri, at: T(sn.pos), ahead: T([sn.pos[0] + sn.dir[0] * 1.2, sn.pos[1] + sn.dir[1] * 1.2]) })));
  const hs = rooms.flatMap(r => r.walls.map(w => w.height).filter((h): h is number => Number.isFinite(h) && h! > 1.8 && h! < 6));
  const ceilingFt = hs.length ? Math.round([...hs].sort((a, b) => a - b)[Math.floor(hs.length / 2)] * FT * 2) / 2 : undefined;
  return straighten({ rooms: out, walls, openings, W, D, sqft: out.reduce((s, r) => s + r.sqft, 0), things, snaps, ...(ceilingFt ? { ceilingFt } : {}), shift: { x: mx, y: my },
    frame: { r: 0, o: { x: -mx, y: -my } } });
}

// ── STRAIGHTENED (owner 2026-12-05, after the first scan: "Can it go through a Ledrix or software pass to straighten those
// walls that are a little crooked") ──────────────────────────────────────────────────────────────────────────────────
// No AI: geometry. (1) A wall within SKEW° of square is made exactly square. (2) Square walls on nearly the same line
// share one line (length-weighted). (3) A wall's end that stops just short of, or runs just past, a wall it meets snaps
// onto that wall. (4) Windows and doors sit on the wall they belong to; room outlines snap to the same lines. A truly
// angled wall (a bay, a cut corner) is left as it is.
const SKEW = 10;            // degrees: closer to square than this is a crooked square wall
const SAME_LINE = 0.7;      // feet: square walls this close share a line
const REACH = 1.2;          // feet: a wall end this close to a crossing wall snaps onto it

/** Group values within `gap` of each other; each becomes its group's length-weighted middle. */
function lines(vals: Array<{ v: number; w: number }>, gap: number): number[] {
  const sorted = [...vals].sort((a, b) => a.v - b.v), out: Array<{ s: number; w: number; last: number }> = [];
  for (const x of sorted) {
    const g = out[out.length - 1];
    if (g && x.v - g.last <= gap) { g.s += x.v * x.w; g.w += x.w; g.last = x.v; } else out.push({ s: x.v * x.w, w: x.w, last: x.v });
  }
  return out.map(g => g.s / g.w);
}
const nearest = (v: number, ls: number[], within: number) => { let best = v, bd = within; for (const l of ls) { const d = Math.abs(l - v); if (d <= bd) { bd = d; best = l; } } return best; };

export function straighten(plan: LidarPlan): LidarPlan {
  const kind = (w: { p: Pt; q: Pt }) => {
    const deg = Math.abs((Math.atan2(w.q.y - w.p.y, w.q.x - w.p.x) * 180) / Math.PI) % 180;
    return deg <= SKEW || deg >= 180 - SKEW ? 'h' : Math.abs(deg - 90) <= SKEW ? 'v' : 'a';
  };
  const len = (w: { p: Pt; q: Pt }) => Math.hypot(w.q.x - w.p.x, w.q.y - w.p.y);
  const hs = lines(plan.walls.filter(w => kind(w) === 'h').map(w => ({ v: (w.p.y + w.q.y) / 2, w: len(w) })), SAME_LINE);
  const vs = lines(plan.walls.filter(w => kind(w) === 'v').map(w => ({ v: (w.p.x + w.q.x) / 2, w: len(w) })), SAME_LINE);
  // (1) + (2): square walls on their shared lines.
  let walls = plan.walls.map(w => {
    const k = kind(w);
    if (k === 'h') { const y = nearest((w.p.y + w.q.y) / 2, hs, SAME_LINE); return { ...w, p: { x: w.p.x, y }, q: { x: w.q.x, y }, k }; }
    if (k === 'v') { const x = nearest((w.p.x + w.q.x) / 2, vs, SAME_LINE); return { ...w, p: { x, y: w.p.y }, q: { x, y: w.q.y }, k }; }
    return { ...w, k };
  });
  // (3): ends onto the walls they meet — a horizontal wall's end onto a vertical line that spans it, and the other way.
  const spans = (k: 'h' | 'v', at: number, along: number) => walls.some(o => o.k === k
    && Math.abs((k === 'v' ? o.p.x : o.p.y) - at) < 0.01
    && along >= Math.min(k === 'v' ? o.p.y : o.p.x, k === 'v' ? o.q.y : o.q.x) - REACH
    && along <= Math.max(k === 'v' ? o.p.y : o.p.x, k === 'v' ? o.q.y : o.q.x) + REACH);
  const endTo = (v: number, other: number, k: 'h' | 'v', ls: number[]) => {
    const l = nearest(v, ls, REACH); return l !== v && spans(k, l, other) ? l : v;
  };
  walls = walls.map(w => w.k === 'h' ? { ...w, p: { x: endTo(w.p.x, w.p.y, 'v', vs), y: w.p.y }, q: { x: endTo(w.q.x, w.q.y, 'v', vs), y: w.q.y } }
    : w.k === 'v' ? { ...w, p: { x: w.p.x, y: endTo(w.p.y, w.p.x, 'h', hs) }, q: { x: w.q.x, y: endTo(w.q.y, w.q.x, 'h', hs) } } : w);
  // (4): each opening onto its wall's line; room outlines onto the same lines.
  const onto = (o: PlanOpening): PlanOpening => {
    const m = { x: (o.p.x + o.q.x) / 2, y: (o.p.y + o.q.y) / 2 };
    let best: (typeof walls)[number] | null = null, bd = 1.5;
    for (const w of walls) {
      const vx = w.q.x - w.p.x, vy = w.q.y - w.p.y, l2 = vx * vx + vy * vy || 1, t = Math.max(0, Math.min(1, ((m.x - w.p.x) * vx + (m.y - w.p.y) * vy) / l2));
      const d = Math.hypot(m.x - (w.p.x + vx * t), m.y - (w.p.y + vy * t)); if (d < bd) { bd = d; best = w; }
    }
    if (!best || best.k === 'a') return o;
    return best.k === 'h' ? { ...o, p: { x: o.p.x, y: best.p.y }, q: { x: o.q.x, y: best.p.y } } : { ...o, p: { x: best.p.x, y: o.p.y }, q: { x: best.p.x, y: o.q.y } };
  };
  const rooms = plan.rooms.map(r => {
    const poly = r.poly.map(v => ({ x: nearest(v.x, vs, REACH), y: nearest(v.y, hs, REACH) }));
    return { ...r, poly, sqft: Math.round(area(poly)) };
  });
  const out = walls.map(({ k: _k, ...w }) => w);
  return { ...plan, rooms, walls: out, openings: plan.openings.map(onto), sqft: rooms.reduce((s, r) => s + r.sqft, 0) };
}

/** Saved under this spec: the scan as Apple gave it (so a better plan can be drawn later) and the owner's room names. */
export const LIDAR_HOUSE_KEY = 'home_lidar_house';
/** UPSTAIRS (owner 2026-12-05, "make this premium", item 7): each floor is its own scan; the main floor keeps the old key. */
export type ScanFloorName = 'main' | 'upper' | 'lower';
export const SCAN_FLOORS: ScanFloorName[] = ['main', 'upper', 'lower'];
export const SCAN_FLOOR_WORD: Record<ScanFloorName, string> = { main: 'Main floor', upper: 'Upstairs', lower: 'Basement' };
export const lidarKey = (f: ScanFloorName) => (f === 'main' ? LIDAR_HOUSE_KEY : `${LIDAR_HOUSE_KEY}_${f}`);
/** `merges`: rooms the owner joined (room ids, the first keeps its name); `turn`: quarter turns so the street is at the
 *  bottom (premium item 5, owner 2026-12-05). */
export type SavedLidar = { rooms: ScanRoomIn[]; names: Record<string, string>; savedAt: number; merged: boolean; merges?: string[][]; turn?: number;
  /** The owner's wall fixes, on top of the scan (board 15). */
  fixes?: WallFix[];
  /** Upstairs or the basement, lined up over the main floor at the stairs (board 16). */
  stack?: Stack };
export function savedLidarFrom(raw: unknown): SavedLidar | null {
  const x = raw as any;
  if (!x || !Array.isArray(x.rooms) || !x.rooms.length || typeof x.names !== 'object' || !Number.isFinite(x.savedAt)) return null;
  const merges = Array.isArray(x.merges) ? x.merges.filter((m: any) => Array.isArray(m) && m.length >= 2 && m.every((v: any) => typeof v === 'string')) : [];
  const turn = Number.isInteger(x.turn) ? ((x.turn % 4) + 4) % 4 : 0;
  const fixes = wallFixesFrom(x.fixes), stack = stackFrom(x.stack);
  return { rooms: x.rooms, names: x.names ?? {}, savedAt: Number(x.savedAt), merged: !!x.merged, ...(merges.length ? { merges } : {}), ...(turn ? { turn } : {}),
    ...(fixes.length ? { fixes } : {}), ...(stack ? { stack } : {}) };
}

// ── ONE SWEEP, MANY ROOMS (owner 2026-12-05, board 13, "approved") ───────────────────────────────────────────────────
// The scan may be one big "room" (the whole floor swept at once). The inside walls split it: the floor is laid on a
// half-foot grid, every wall, door and open doorway is drawn across it as a barrier (a doorway closes the room off), and
// each connected patch of floor is a room. Patches under MIN_ROOM are scraps (the cluster in the hall) and go. Each room's
// outline is traced from its cells and snapped to the wall lines; the things in it and the doorway photo looking into it
// come along, and its first name comes from them (a long narrow patch is a hall, a small one a closet).
const CELL = 0.5;          // feet
const MIN_ROOM = 12;       // sq ft
export const pointIn = (p: Pt, poly: Pt[]) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++)
    if ((poly[i].y > p.y) !== (poly[j].y > p.y) && p.x < ((poly[j].x - poly[i].x) * (p.y - poly[i].y)) / (poly[j].y - poly[i].y) + poly[i].x) inside = !inside;
  return inside;
};
/** The outline of a set of grid cells, as one closed loop of corners (the longest loop when there are holes). */
function trace(cells: Set<number>, cols: number): Pt[] {
  const key = (x: number, y: number) => `${x},${y}`;
  const edges = new Map<string, Array<[number, number]>>();
  const add = (a: [number, number], b: [number, number]) => { const k = key(...a); (edges.get(k) ?? edges.set(k, []).get(k)!).push(b); };
  for (const c of cells) {
    const x = c % cols, y = Math.floor(c / cols), has = (dx: number, dy: number) => cells.has((y + dy) * cols + (x + dx));
    if (!has(0, -1)) add([x, y], [x + 1, y]);
    if (!has(1, 0)) add([x + 1, y], [x + 1, y + 1]);
    if (!has(0, 1)) add([x + 1, y + 1], [x, y + 1]);
    if (!has(-1, 0)) add([x, y + 1], [x, y]);
  }
  let best: Array<[number, number]> = [];
  while (edges.size) {
    const [k0, nexts0] = edges.entries().next().value as [string, Array<[number, number]>];
    const start = k0.split(',').map(Number) as [number, number];
    const loop: Array<[number, number]> = [start];
    let cur = start, guard = 0;
    while (guard++ < 100000) {
      const ks = key(...cur), list = edges.get(ks); if (!list || !list.length) break;
      const nx = list.shift()!; if (!list.length) edges.delete(ks);
      if (nx[0] === start[0] && nx[1] === start[1]) break;
      loop.push(nx); cur = nx;
    }
    void nexts0;
    if (loop.length > best.length) best = loop;
  }
  // Keep only the corners (drop points in the middle of a straight run).
  const pts = best.filter((p, i) => { const a = best[(i - 1 + best.length) % best.length], b = best[(i + 1) % best.length];
    return (a[0] - p[0]) * (b[1] - p[1]) - (a[1] - p[1]) * (b[0] - p[0]) !== 0; });
  return pts.map(([x, y]) => ({ x: x * CELL, y: y * CELL }));
}
/** The scan as the owner sees it: drawn, straightened, split into rooms, and named — the owner's names (by room id) win. */
export function housePlanOf(rooms: ScanRoomIn[], names: Record<string, string> = {}, opts: { merges?: string[][]; turn?: number; fixes?: WallFix[] } = {}): LidarPlan {
  const p = turnPlan(applyFixes(splitRooms(planOf(rooms, names), opts.merges ?? []), opts.fixes ?? []), opts.turn ?? 0);
  return { ...p, rooms: p.rooms.map(r => (names[r.id] ? { ...r, name: names[r.id] } : r)) };
}

/** A quarter turn of the whole plan, `k` times (clockwise on screen), started at 0,0 again — "Turn the plan" so the
 *  street is at the bottom. Sizes don't change. */
export function turnPlan(plan: LidarPlan, k: number): LidarPlan {
  let p = plan;
  for (let i = 0; i < ((k % 4) + 4) % 4; i++) {
    const D = p.D, t = (v: Pt): Pt => ({ x: D - v.y, y: v.x });
    p = { ...p, W: p.D, D: p.W, frame: { r: ((p.frame?.r ?? 0) + 1) % 4, o: t(p.frame?.o ?? { x: 0, y: 0 }) }, rooms: p.rooms.map(r => ({ ...r, poly: r.poly.map(t) })), walls: p.walls.map(w => ({ ...w, p: t(w.p), q: t(w.q) })),
      openings: p.openings.map(o => ({ ...o, p: t(o.p), q: t(o.q) })), things: p.things?.map(x => ({ ...x, at: t(x.at) })),
      snaps: p.snaps?.map(x => ({ ...x, at: t(x.at), ahead: t(x.ahead) })) };
  }
  return p;
}

/** What a room is like, for Ledrix to name it: size, doorways and windows on its edge, what it opens into. */
export function roomFacts(plan: LidarPlan): Array<{ id: string; guess: string; sqft: number; w: number; d: number; doors: number; windows: number; things: string[]; next: string[]; photo?: string }> {
  const onEdge = (m: Pt, poly: Pt[]) => poly.some((a, i) => { const b = poly[(i + 1) % poly.length], vx = b.x - a.x, vy = b.y - a.y, l2 = vx * vx + vy * vy || 1;
    const t = Math.max(0, Math.min(1, ((m.x - a.x) * vx + (m.y - a.y) * vy) / l2)); return Math.hypot(m.x - (a.x + vx * t), m.y - (a.y + vy * t)) < 1.2; });
  const mid = (o: PlanOpening) => ({ x: (o.p.x + o.q.x) / 2, y: (o.p.y + o.q.y) / 2 });
  return plan.rooms.map(r => {
    const xs = r.poly.map(v => v.x), ys = r.poly.map(v => v.y);
    const doors = plan.openings.filter(o => o.kind !== 'window' && onEdge(mid(o), r.poly));
    const next = plan.rooms.filter(o => o.id !== r.id && doors.some(d => onEdge(mid(d), o.poly))).map(o => o.id);
    return { id: r.id, guess: r.name, sqft: r.sqft, w: Math.max(...xs) - Math.min(...xs), d: Math.max(...ys) - Math.min(...ys), doors: doors.length,
             windows: plan.openings.filter(o => o.kind === 'window' && onEdge(mid(o), r.poly)).length, things: r.finds, next, ...(r.photo ? { photo: r.photo } : {}) };
  });
}

export function splitRooms(plan: LidarPlan, merges: string[][] = []): LidarPlan {
  if (!plan.rooms.length) return plan;
  const cols = Math.ceil(plan.W / CELL) + 2, rows = Math.ceil(plan.D / CELL) + 2;
  const at = (x: number, y: number) => y * cols + x;
  const centre = (x: number, y: number): Pt => ({ x: (x + 0.5) * CELL, y: (y + 0.5) * CELL });
  const inside = new Uint8Array(cols * rows), wall = new Uint8Array(cols * rows);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (plan.rooms.some(r => pointIn(centre(x, y), r.poly))) inside[at(x, y)] = 1;
  // Walls and every doorway as barriers, drawn a cell thick.
  for (const s of [...plan.walls, ...plan.openings.filter(o => o.kind !== 'window')]) {
    const L = Math.hypot(s.q.x - s.p.x, s.q.y - s.p.y), n = Math.max(1, Math.ceil(L / (CELL / 2)));
    for (let i = 0; i <= n; i++) {
      const px = s.p.x + ((s.q.x - s.p.x) * i) / n, py = s.p.y + ((s.q.y - s.p.y) * i) / n;
      const cx = Math.floor(px / CELL), cy = Math.floor(py / CELL);
      for (const [dx, dy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) { const x = cx + dx, y = cy + dy; if (x >= 0 && y >= 0 && x < cols && y < rows) wall[at(x, y)] = 1; }
    }
  }
  const seen = new Uint8Array(cols * rows), patches: Set<number>[] = [];
  for (let i = 0; i < cols * rows; i++) {
    if (!inside[i] || wall[i] || seen[i]) continue;
    const cells = new Set<number>(), stack = [i]; seen[i] = 1;
    while (stack.length) {
      const c = stack.pop()!; cells.add(c);
      const x = c % cols, y = Math.floor(c / cols);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const k = at(nx, ny); if (!seen[k] && inside[k] && !wall[k]) { seen[k] = 1; stack.push(k); }
      }
    }
    if (cells.size * CELL * CELL >= MIN_ROOM) patches.push(cells);
  }
  if (patches.length <= 1) return plan;
  // Each patch's id (which scanned room it mostly came from, and its number), then the rooms the owner JOINED: their
  // cells as one, with the wall cells between them (so the joined room is one outline, not two).
  const fromOf = (cells: Set<number>) => { const c0 = cells.values().next().value as number; return plan.rooms.find(r => pointIn(centre(c0 % cols, Math.floor(c0 / cols)), r.poly)); };
  let groups = patches.map((cells, i) => ({ id: `${fromOf(cells)?.id ?? 'room'}_${i}`, cells }));
  for (const m of merges) {
    const keep = groups.find(g => g.id === m[0]); if (!keep) continue;
    for (const other of m.slice(1)) {
      const g = groups.find(x => x.id === other); if (!g || g === keep) continue;
      for (const c of g.cells) keep.cells.add(c);
      groups = groups.filter(x => x !== g);
    }
    for (let i = 0; i < cols * rows; i++) {
      if (!wall[i] || !inside[i]) continue;
      const x = i % cols, y = Math.floor(i / cols), has = (dx: number, dy: number) => { for (let k = 1; k <= 3; k++) { if (keep.cells.has(at(x + dx * k, y + dy * k))) return true; if (!wall[at(x + dx * k, y + dy * k)]) return false; } return false; };
      if ((has(1, 0) && has(-1, 0)) || (has(0, 1) && has(0, -1))) keep.cells.add(i);
    }
  }
  const rooms: PlanRoom[] = groups.map(({ id: gid, cells }, i) => {
    const poly = trace(cells, cols);
    const xs = poly.map(v => v.x), ys = poly.map(v => v.y), w = Math.max(...xs) - Math.min(...xs), d = Math.max(...ys) - Math.min(...ys);
    const sqft = Math.round(cells.size * CELL * CELL);
    const inRoom = (p: Pt) => cells.has(at(Math.floor(p.x / CELL), Math.floor(p.y / CELL)));
    const cats = (plan.things ?? []).filter(t => inRoom(t.at)).map(t => t.category);
    const finds = [...new Set(cats.map(c => THING_OF[c]?.name).filter(Boolean) as string[])];
    // Which scanned room this patch mostly came from keeps that room's name when the scan named it.
    const from = fromOf(cells);
    const long = Math.max(w, d), short = Math.min(w, d);
    const shapeName = sqft < 30 ? 'Closet' : short <= 6 && long / Math.max(short, 1) >= 2.5 ? 'Hallway' : null;
    const thingName = guessName({ sections: [], objects: cats.map(c => ({ id: '', category: c, center: [0, 0] as XZ })) }, i + 1);
    const name = !/^Room \d+$/.test(thingName) ? thingName : shapeName ?? (from && patches.length === 1 ? from.name : `Room ${i + 1}`);
    const photo = (plan.snaps ?? []).find(sn => inRoom(sn.ahead))?.uri;
    return { id: gid, name, poly, sqft, finds, ...(photo ? { photo } : {}) };
  }).sort((a, b) => b.sqft - a.sqft);
  // Same names get a number (Bedroom, Bedroom 2).
  const count: Record<string, number> = {};
  for (const r of rooms) { count[r.name] = (count[r.name] ?? 0) + 1; if (count[r.name] > 1) r.name = `${r.name} ${count[r.name]}`; }
  return straighten({ ...plan, rooms, sqft: rooms.reduce((s, r) => s + r.sqft, 0) });
}

// ── A ROOM SCANNED AGAIN (owner 2026-12-05, "keep going") ──────────────────────────────────────────────────────────────
// Apple rebuilds the whole house with new ids, so names and joins can't follow by id: each new room takes the name of the
// old room its middle falls in (compared in the same world, by each plan's shift), and new rooms that fall in one joined
// room are joined again.
export function carryOver(old: SavedLidar, rooms: ScanRoomIn[]): { names: Record<string, string>; merges: string[][] } {
  const o = housePlanOf(old.rooms, old.names, { merges: old.merges }), n = splitRooms(planOf(rooms));
  const os = o.shift ?? { x: 0, y: 0 }, ns = n.shift ?? { x: 0, y: 0 };
  const names: Record<string, string> = {}, groups = new Map<string, string[]>();
  for (const r of n.rooms) {
    const c = { x: r.poly.reduce((a, v) => a + v.x, 0) / r.poly.length + ns.x - os.x, y: r.poly.reduce((a, v) => a + v.y, 0) / r.poly.length + ns.y - os.y };
    const hit = o.rooms.find(x => pointIn(c, x.poly));
    if (!hit) continue;
    names[r.id] = hit.name;
    groups.set(hit.id, [...(groups.get(hit.id) ?? []), r.id]);
  }
  return { names, merges: [...groups.values()].filter(g => g.length > 1) };
}

/** The quarter turn that best matches the outside outline's width and depth (a new scan's first guess; Turn fixes the rest). */
export function turnToMatch(plan: Pick<LidarPlan, 'W' | 'D'>, outline: { W: number; D: number } | null): number {
  if (!outline) return 0;
  const off = (k: number) => (k % 2 ? Math.abs(plan.D - outline.W) + Math.abs(plan.W - outline.D) : Math.abs(plan.W - outline.W) + Math.abs(plan.D - outline.D));
  return off(1) + 2 < off(0) ? 1 : 0;
}

// ── WHERE THE DRAWING IS IN THE WORLD ────────────────────────────────────────────────────────────────────────────────
/** A quarter turn, r times: (x, y) → (−y, x). */
export const quarter = (v: Pt, r: number): Pt => { const k = ((r % 4) + 4) % 4;
  return k === 0 ? { x: v.x, y: v.y } : k === 1 ? { x: -v.y, y: v.x } : k === 2 ? { x: -v.x, y: -v.y } : { x: v.y, y: -v.x }; };
const frameOf = (p: Pick<LidarPlan, 'frame'>): Frame => p.frame ?? { r: 0, o: { x: 0, y: 0 } };
/** A point on the drawing → the same point in the scan's world (feet, squared). */
export const toWorld = (p: Pick<LidarPlan, 'frame'>, v: Pt): Pt => { const f = frameOf(p); return quarter({ x: v.x - f.o.x, y: v.y - f.o.y }, -f.r); };
/** A point in the scan's world → where it is on the drawing. */
export const fromWorld = (p: Pick<LidarPlan, 'frame'>, v: Pt): Pt => { const f = frameOf(p), q = quarter(v, f.r); return { x: q.x + f.o.x, y: q.y + f.o.y }; };

/** Every point of a plan through `f` (rooms, walls, openings, things, photos); sizes and the frame follow. */
function mapPlan(plan: LidarPlan, f: (v: Pt) => Pt, frame: Frame): LidarPlan {
  return { ...plan, frame, rooms: plan.rooms.map(r => { const poly = r.poly.map(f); return { ...r, poly, sqft: Math.round(area(poly)) }; }),
    walls: plan.walls.map(w => ({ ...w, p: f(w.p), q: f(w.q) })), openings: plan.openings.map(o => ({ ...o, p: f(o.p), q: f(o.q) })),
    things: plan.things?.map(t => ({ ...t, at: f(t.at) })), snaps: plan.snaps?.map(s => ({ ...s, at: f(s.at), ahead: f(s.ahead) })) };
}
/** Started at 0,0 again, W and D from what's drawn. */
function settle(plan: LidarPlan): LidarPlan {
  const all = [...plan.rooms.flatMap(r => r.poly), ...plan.walls.flatMap(w => [w.p, w.q])];
  if (!all.length) return plan;
  const mx = Math.min(...all.map(v => v.x)), my = Math.min(...all.map(v => v.y)), f = frameOf(plan);
  const p = mapPlan(plan, v => ({ x: v.x - mx, y: v.y - my }), { r: f.r, o: { x: f.o.x - mx, y: f.o.y - my } });
  return { ...p, W: Math.max(...all.map(v => v.x)) - mx, D: Math.max(...all.map(v => v.y)) - my, sqft: p.rooms.reduce((s, r) => s + r.sqft, 0) };
}

// ── FIX A WALL (owner 2026-12-05, canvas DsuovNmPya4ZuKDwbn4d3j board 15, "Approved for both") ─────────────────────────
// The plan is redrawn from the scan every time, so a fix can't hang on a wall's id. It is saved as the LINE that moved, in
// the scan's world: "the wall running this way, about here, now sits there". Ledrix draws the plan, then finds each line
// again (the nearest one within FIX_MATCH of where it was) and moves every corner on it — wall ends, room corners, windows
// and doors — so the rooms on both sides grow or shrink with it. A typed length moves the line across the far end (the
// wall meeting it); "both move in" moves both ends. A line not found (a rescan moved it more than FIX_MATCH) is `lost`,
// and the owner is asked.
const FIX_MATCH = 2;        // feet
const ON_LINE = 0.3;        // feet: a corner this close to the line is on it
export type FixLine = { axis: 'x' | 'y'; from: number; to: number; lo: number; hi: number };
export type WallFix = { wall: { at: Pt; run: 'x' | 'y' }; lines: FixLine[]; measured?: number; moved?: number; savedAt: number };
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
export function wallFixesFrom(raw: unknown): WallFix[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((f: any) => f && f.wall && num(f.wall.at?.x) && num(f.wall.at?.y) && (f.wall.run === 'x' || f.wall.run === 'y') && Array.isArray(f.lines) && f.lines.length
    && f.lines.every((l: any) => (l.axis === 'x' || l.axis === 'y') && num(l.from) && num(l.to) && num(l.lo) && num(l.hi)) && num(f.savedAt)) as WallFix[];
}
const along = (axis: 'x' | 'y'): 'x' | 'y' => (axis === 'x' ? 'y' : 'x');
const runOf = (p: Pt, q: Pt): 'x' | 'y' | null => (Math.abs(p.y - q.y) < 0.05 ? 'x' : Math.abs(p.x - q.x) < 0.05 ? 'y' : null);

/** The fix for a wall the owner moved or measured on the drawing: `wall` as drawn, `next` where its ends are now. Null for a
 *  wall at an angle (only square walls slide). */
export function fixFor(plan: LidarPlan, wall: { p: Pt; q: Pt }, next: { p: Pt; q: Pt }, what: { measured?: number; moved?: number } = {}): WallFix | null {
  const a = toWorld(plan, wall.p), b = toWorld(plan, wall.q), a2 = toWorld(plan, next.p), b2 = toWorld(plan, next.q);
  const run = runOf(a, b); if (!run) return null;
  const c = along(run), lines: FixLine[] = [];
  // Slid sideways: the wall's own line moves.
  if (Math.abs(a2[c] - a[c]) > 0.01) lines.push({ axis: c, from: a[c], to: a2[c], lo: Math.min(a[run], b[run]), hi: Math.max(a[run], b[run]) });
  // An end moved along it (a typed length): the line across that end moves — the walls that meet it there.
  for (const [e, e2] of [[a, a2], [b, b2]] as Array<[Pt, Pt]>) {
    if (Math.abs(e2[run] - e[run]) < 0.01) continue;
    let lo = e[c], hi = e[c];
    for (const w of plan.walls) {
      const p = toWorld(plan, w.p), q = toWorld(plan, w.q);
      if (runOf(p, q) !== c || Math.abs(p[run] - e[run]) > ON_LINE) continue;
      if (e[c] < Math.min(p[c], q[c]) - ON_LINE || e[c] > Math.max(p[c], q[c]) + ON_LINE) continue;
      lo = Math.min(lo, p[c], q[c]); hi = Math.max(hi, p[c], q[c]);
    }
    lines.push({ axis: run, from: e[run], to: e2[run], lo, hi });
  }
  if (!lines.length) return null;
  return { wall: { at: { x: (a2.x + b2.x) / 2, y: (a2.y + b2.y) / 2 }, run }, lines, ...what, savedAt: Date.now() };
}

/** The plan with the owner's fixes on it, each wall it fixed marked; fixes whose wall can't be found are `lost`. */
export function applyFixes(plan: LidarPlan, fixes: WallFix[]): LidarPlan {
  if (!fixes.length) return plan;
  let p: LidarPlan = { ...plan, rooms: plan.rooms.map(r => ({ ...r, poly: r.poly.map(v => ({ ...v })) })), walls: plan.walls.map(w => ({ ...w, p: { ...w.p }, q: { ...w.q } })),
    openings: plan.openings.map(o => ({ ...o, p: { ...o.p }, q: { ...o.q } })) };
  const lost: number[] = [];
  fixes.forEach((fx, i) => {
    let missed = false;
    for (const L of fx.lines) {
      // The line in drawing terms: an odd number of quarter turns swaps x and y.
      const pt = (v: number, w: number): Pt => (L.axis === 'x' ? { x: v, y: w } : { x: w, y: v });
      const s1 = fromWorld(p, pt(L.from, L.lo)), s2 = fromWorld(p, pt(L.from, L.hi)), t1 = fromWorld(p, pt(L.to, L.lo));
      const ax: 'x' | 'y' = frameOf(p).r % 2 ? along(L.axis) : L.axis;
      const ox = along(ax), from = s1[ax], to = t1[ax], lo = Math.min(s1[ox], s2[ox]) - REACH, hi = Math.max(s1[ox], s2[ox]) + REACH;
      const corners = [...p.walls.flatMap(w => [w.p, w.q]), ...p.rooms.flatMap(r => r.poly)].filter(v => v[ox] >= lo && v[ox] <= hi && Math.abs(v[ax] - from) <= FIX_MATCH);
      if (!corners.length) { missed = true; continue; }
      const at = corners.reduce((b, v) => (Math.abs(v[ax] - from) < Math.abs(b - from) ? v[ax] : b), corners[0][ax]);
      const move = (v: Pt) => { if (v[ox] >= lo && v[ox] <= hi && Math.abs(v[ax] - at) <= ON_LINE) v[ax] = to; };
      p.walls.forEach(w => { move(w.p); move(w.q); }); p.rooms.forEach(r => r.poly.forEach(move)); p.openings.forEach(op => { move(op.p); move(op.q); });
    }
    if (missed) { lost.push(i); return; }
    // Mark the wall it fixed: the one running that way nearest where the fix left it.
    const m = fromWorld(p, fx.wall.at);
    let best = -1, bd = 1.5;
    p.walls.forEach((w, j) => { const r = runOf(toWorld(p, w.p), toWorld(p, w.q)); if (r !== fx.wall.run) return;
      const d = Math.hypot((w.p.x + w.q.x) / 2 - m.x, (w.p.y + w.q.y) / 2 - m.y); if (d < bd) { bd = d; best = j; } });
    if (best >= 0) p.walls[best] = { ...p.walls[best], fix: i, fixed: fx.measured ? 'measured' : 'moved' };
  });
  p = settle({ ...p, rooms: p.rooms.map(r => ({ ...r, sqft: Math.round(area(r.poly)) })) });
  return { ...p, ...(lost.length ? { lost } : {}) };
}

/** A wall as the owner knows it: "Front wall", "Kitchen · bedroom wall" (the drawing's street side is the front). */
export function wallName(plan: LidarPlan, w: { p: Pt; q: Pt; ext: boolean }): string {
  const m = { x: (w.p.x + w.q.x) / 2, y: (w.p.y + w.q.y) / 2 };
  const by = plan.rooms.filter(r => r.poly.some((a, i) => { const b = r.poly[(i + 1) % r.poly.length], vx = b.x - a.x, vy = b.y - a.y, l2 = vx * vx + vy * vy || 1;
    const t = Math.max(0, Math.min(1, ((m.x - a.x) * vx + (m.y - a.y) * vy) / l2)); return Math.hypot(m.x - (a.x + vx * t), m.y - (a.y + vy * t)) < 1.2; })).map(r => r.name);
  if (w.ext) {
    const side = runOf(w.p, w.q) === 'x' ? (m.y < plan.D / 2 ? 'Front' : 'Back') : runOf(w.p, w.q) === 'y' ? (m.x < plan.W / 2 ? 'Left' : 'Right') : 'Outside';
    // A piece of a side (one room's stretch of it) says whose; the whole side is just the side.
    const span = runOf(w.p, w.q) === 'y' ? plan.D : plan.W, piece = Math.hypot(w.q.x - w.p.x, w.q.y - w.p.y) < span * 0.8;
    return piece && by[0] ? `${side} wall · ${by[0].toLowerCase()}` : `${side} wall`;
  }
  const two = [...new Set(by)].slice(0, 2);
  return two.length === 2 ? `${two[0]} · ${two[1].toLowerCase()} wall` : two.length ? `${two[0]} wall` : 'Inside wall';
}
const ftinS = (ft: number) => { const i = Math.round(ft * 12); return `${Math.floor(i / 12)}' ${i % 12}"`; };
/** What a fix did, in words: "39' 7" measured" / "moved 10 in". */
export const fixWords = (f: WallFix) => (f.measured ? `${ftinS(f.measured)} measured` : `moved ${Math.max(1, Math.round(Math.abs(f.moved ?? 0) * 12))} in`);

// ── FLOORS STACKED AT THE STAIRS (owner 2026-12-05, board 16, "Approved for both") ─────────────────────────────────────
// Each floor is its own scan in its own world. Apple marks stairs as an object on each; Ledrix turns (quarter turns — both
// plans are already squared) and slides the upper floor until its stairs sit on the main floor's, choosing the turn whose
// outline agrees best with the main floor's. The owner confirms once, nudging or turning about the stairs; with no stairs
// (or the wrong ones) they tap the stairs on each floor. A floor's `stack` takes its plan (before any turn) onto the main
// floor's: quarter(v, k) + (dx, dy). Then every floor is drawn in one frame, turned the way the main floor is.
export type Stack = { k: number; dx: number; dy: number; pivot: Pt; how: 'stairs' | 'taps' };
export function stackFrom(raw: unknown): Stack | null {
  const x = raw as any;
  return x && Number.isInteger(x.k) && num(x.dx) && num(x.dy) && num(x.pivot?.x) && num(x.pivot?.y) && (x.how === 'stairs' || x.how === 'taps')
    ? { k: ((x.k % 4) + 4) % 4, dx: x.dx, dy: x.dy, pivot: { x: x.pivot.x, y: x.pivot.y }, how: x.how } : null;
}
export const stairsOf = (plan: LidarPlan): Pt[] => (plan.things ?? []).filter(t => t.category === 'stairs').map(t => t.at);
const onto = (s: Pick<Stack, 'k' | 'dx' | 'dy'>, v: Pt): Pt => { const q = quarter(v, s.k); return { x: q.x + s.dx, y: q.y + s.dy }; };
const box = (ps: Pt[]) => ({ x0: Math.min(...ps.map(v => v.x)), y0: Math.min(...ps.map(v => v.y)), x1: Math.max(...ps.map(v => v.x)), y1: Math.max(...ps.map(v => v.y)) });

/** Line `other` up over `main` (both before any turn) at the stairs, or at the two points the owner tapped. */
export function lineUp(main: LidarPlan, other: LidarPlan, taps?: { main: Pt; other: Pt }): Stack | null {
  const ms = taps ? [taps.main] : stairsOf(main), os = taps ? [taps.other] : stairsOf(other);
  if (!ms.length || !os.length || !main.rooms.length || !other.rooms.length) return null;
  const mb = box(main.rooms.flatMap(r => r.poly)), oPts = other.rooms.flatMap(r => r.poly);
  let best: Stack | null = null, bs = -1;
  for (const m of ms) for (const o of os) for (let k = 0; k < 4; k++) {
    const q = quarter(o, k), s = { k, dx: m.x - q.x, dy: m.y - q.y };
    const b = box(oPts.map(v => onto(s, v)));
    const ix = Math.max(0, Math.min(b.x1, mb.x1) - Math.max(b.x0, mb.x0)), iy = Math.max(0, Math.min(b.y1, mb.y1) - Math.max(b.y0, mb.y0));
    const score = (ix * iy) / Math.max(1, Math.min((b.x1 - b.x0) * (b.y1 - b.y0), (mb.x1 - mb.x0) * (mb.y1 - mb.y0)));
    if (score > bs + 1e-6) { bs = score; best = { ...s, pivot: o, how: taps ? 'taps' : 'stairs' }; }
  }
  return best;
}
/** A quarter turn more, about the stairs (they stay where they were). */
export function turnStack(s: Stack): Stack {
  const at = onto(s, s.pivot), q = quarter(s.pivot, s.k + 1);
  return { ...s, k: (s.k + 1) % 4, dx: at.x - q.x, dy: at.y - q.y };
}
/** Nudged on the drawing (feet, as drawn) — the drawing is the main floor turned `turn` times. */
export function nudgeStack(s: Stack, d: Pt, turn: number): Stack {
  // The drawing's turn step is (x, y) → (D − y, x): a direction turns by (−y, x) — undone `turn` times.
  const v = quarter(d, -turn); return { ...s, dx: s.dx + v.x, dy: s.dy + v.y };
}

/** Every floor in one drawing: floors with a stack sit over the main floor, all turned the main floor's way, in one frame
 *  (one W and D). Floors not lined up yet are drawn on their own, as before. */
export function stackFloors<F extends string>(main: LidarPlan, others: Array<{ floor: F; plan: LidarPlan; stack: Stack | null }>, turn: number): { main: LidarPlan; floors: Array<{ floor: F; plan: LidarPlan; stacked: boolean }> } {
  const on = others.filter(o => o.stack);
  if (!on.length) return { main: turnPlan(main, turn), floors: others.map(o => ({ floor: o.floor, plan: o.plan, stacked: false })) };
  const moved = on.map(o => { const f = frameOf(o.plan), s = o.stack!;
    return { floor: o.floor, plan: mapPlan(o.plan, v => onto(s, v), { r: (f.r + s.k) % 4, o: onto(s, f.o) }) }; });
  const all = [main, ...moved.map(m => m.plan)].flatMap(p => [...p.rooms.flatMap(r => r.poly), ...p.walls.flatMap(w => [w.p, w.q])]);
  const b = box(all), shift = (p: LidarPlan) => { const f = frameOf(p);
    return { ...mapPlan(p, v => ({ x: v.x - b.x0, y: v.y - b.y0 }), { r: f.r, o: { x: f.o.x - b.x0, y: f.o.y - b.y0 } }), W: b.x1 - b.x0, D: b.y1 - b.y0 }; };
  const one = (p: LidarPlan) => { const t = turnPlan(shift(p), turn); return { ...t, sqft: t.rooms.reduce((s, r) => s + r.sqft, 0) }; };
  return { main: one(main), floors: others.map(o => { const m = moved.find(x => x.floor === o.floor);
    return m ? { floor: o.floor, plan: one(m.plan), stacked: true } : { floor: o.floor, plan: o.plan, stacked: false }; }) };
}
/** The room on the floor below (or above) that a room sits over: "over the living room". */
export function overOf(room: PlanRoom, other: LidarPlan): string | null {
  const c = { x: room.poly.reduce((s, v) => s + v.x, 0) / room.poly.length, y: room.poly.reduce((s, v) => s + v.y, 0) / room.poly.length };
  return other.rooms.find(r => pointIn(c, r.poly))?.name ?? null;
}
/** Plans of one house drawn in the first one's frame, one W and D for all — the photo walk's floors share the outside
 *  outline, so they stack without stairs. */
export function sameFrame(plans: LidarPlan[]): LidarPlan[] {
  if (plans.length < 2) return plans;
  const t = plans[0], moved = plans.map((p, i) => (i ? mapPlan(p, v => fromWorld(t, toWorld(p, v)), frameOf(t)) : p));
  const all = moved.flatMap(p => [...p.rooms.flatMap(r => r.poly), ...p.walls.flatMap(w => [w.p, w.q])]);
  if (!all.length) return plans;
  const b = box(all), f = frameOf(t);
  return moved.map(p => ({ ...mapPlan(p, v => ({ x: v.x - b.x0, y: v.y - b.y0 }), { r: f.r, o: { x: f.o.x - b.x0, y: f.o.y - b.y0 } }), W: b.x1 - b.x0, D: b.y1 - b.y0 }));
}
/** The photo walk's wall fixes, per floor (its plan is drawn from the walk, so the fixes are kept beside it). */
export const WALK_FIXES_KEY = 'home_walk_fixes';
export function walkFixesFrom(raw: unknown): Partial<Record<ScanFloorName, WallFix[]>> {
  const x = raw as any, out: Partial<Record<ScanFloorName, WallFix[]>> = {};
  if (!x || typeof x !== 'object') return out;
  for (const f of SCAN_FLOORS) { const v = wallFixesFrom(x[f]); if (v.length) out[f] = v; }
  return out;
}
