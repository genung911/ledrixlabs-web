// ─── floorPlan — the homeowner's own floor plan, read once, then followed by the inside walk ───────────────────────────
// (owner 2026-12-03, mockup B3NFvqZWmHRp5SmeKvRymo "Approved": "I found my house floor plan online if this helps you see
// what I'm talking about and trying to attain".)
//
// The homeowner adds a photo or screenshot of their builder's plan (a flyer, a listing, blueprints). Ledrix reads every
// room, its size and where it sits; one question settles whether the house was built as drawn or mirrored; then the walk
// knows the next space, sizes come from the plan, and the photos confirm each room and catch what differs. It is the
// homeowner's own document for their own house — never a public lookup by address (owner: public sources are too
// inconsistent).
//
// IMPORTS NOTHING but types, so `verify:floor-plan-walk` runs it.
import type { Floor, InKind } from './insideWalk';
import type { StairShape } from './stairs';

export const FLOOR_PLAN_KEY = 'home_floor_plan';

/** A room on the plan, in feet: x from the left, y down from the back, the front door's side at the bottom. */
export type PlanRoom = { id: string; planName: string; name: string; kind: InKind; x: number; y: number; w: number; d: number;
  /** Its size was printed on the plan (not worked out from the drawing). */
  fromLabel: boolean;
  /** A drawn stairs room's shape, as drawn (stairs.ts). */
  stair?: StairShape };
/** A door or window the owner drew (drawPlan): where it is on the plan, and the rooms it joins (one = a way out). */
export type PlanDoor = { id: string; kind: 'door' | 'opening' | 'sliding' | 'bifold' | 'barn' | 'window' | 'open' | 'half' | 'french' | 'pocket'; rooms: string[]; x1: number; y1: number; x2: number; y2: number };
export type PlanLevel = { level: Floor; W: number; D: number; rooms: PlanRoom[]; doors?: PlanDoor[];
  /** The drawn doors as the builder keeps them (by room and wall), to edit again. */
  draw?: unknown[] };
export type FloorPlan = { at: number; photo?: string; title?: string; sqft?: number; levels: PlanLevel[];
  /** Built mirrored from the drawing (left and right swapped); null until the owner says. */
  flipped: boolean | null;
  /** Drawn by the owner on their own footprint (drawPlan.ts), not read from a flyer: always followed by the walk. */
  drawn?: boolean };

const KINDS: InKind[] = ['entry', 'living', 'family', 'dining', 'kitchen', 'bedroom', 'bathroom', 'half_bath', 'laundry', 'office', 'hall', 'stairs',
  'closet', 'pantry', 'garage', 'bonus', 'utility', 'other'];
const LEVELS: Floor[] = ['main', 'upper', 'lower'];

/** What the model is asked for. */
export function planPrompt(): string {
  return 'This is a photo or screenshot of a house floor plan (a builder flyer, listing or blueprint). Read every room on every level.\n' +
    'Return JSON only: {"is_plan":true|false,"title":"the plan name if printed, else null","total_sqft":number|null,' +
    '"front":"bottom"|"top"|"left"|"right" — the side of the drawing the front door / street is on,' +
    '"levels":[{"level":"main"|"upper"|"lower","rooms":[{"plan_name":"the label as printed, e.g. LIVE, SLEEP 2, GREET",' +
    '"name":"what a homeowner calls it, e.g. Living room, Bedroom 2, Entry hall","kind":"' + KINDS.join('"|"') + '",' +
    '"w_ft":its left-to-right size in feet AS DRAWN if printed, else null,"d_ft":its top-to-bottom size in feet AS DRAWN if printed, else null,' +
    '"box":[x,y,w,h] its outline as fractions 0-1 of THAT LEVEL\'s drawing (the level\'s outer walls), x and y from the top-left}]}]}\n' +
    'Include halls, the entry, stairs, powder rooms, laundry, closets you can see, and the garage. A printed size like 16\' X 18\' is ' +
    'width by depth; give w_ft and d_ft to match the drawn box (the longer number on the longer side). Leave out porches, patios, decks and ' +
    'optional rooms marked OPT. "main" is the level with the front door; "upper" above it; "lower" a basement. If it is not a floor plan, ' +
    '{"is_plan":false}.';
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown, max = 40): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const median = (xs: number[]): number | null => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

/** A box in 0-1 of its level, turned so the front is at the bottom. */
function turn(b: [number, number, number, number], front: string): [number, number, number, number] {
  const [x, y, w, h] = b;
  if (front === 'top') return [1 - x - w, 1 - y - h, w, h];
  if (front === 'left') return [y, 1 - x - w, h, w];
  if (front === 'right') return [1 - y - h, x, h, w];
  return b;
}

export function planFromRaw(raw: any, at = Date.now()): FloorPlan | null {
  if (!raw || typeof raw !== 'object' || raw.is_plan === false || !Array.isArray(raw.levels)) return null;
  const front = ['bottom', 'top', 'left', 'right'].includes(raw.front) ? raw.front : 'bottom';
  const sideways = front === 'left' || front === 'right';
  const total = num(raw.total_sqft);
  const parsed = raw.levels.map((lv: any) => {
    const level = LEVELS.includes(lv?.level) ? lv.level as Floor : null;
    if (!level || !Array.isArray(lv.rooms)) return null;
    const rooms = lv.rooms.map((r: any) => {
      const b = Array.isArray(r?.box) && r.box.length === 4 && r.box.every((v: any) => num(v) != null) ? r.box as [number, number, number, number] : null;
      if (!b || b[2] <= 0 || b[3] <= 0 || b[0] < -0.05 || b[1] < -0.05 || b[0] + b[2] > 1.05 || b[1] + b[3] > 1.05) return null;
      const kind = (KINDS.includes(r.kind) ? r.kind : 'other') as InKind;
      const w0 = num(r.w_ft), d0 = num(r.d_ft);
      const [w, d] = sideways ? [d0, w0] : [w0, d0];
      return { planName: str(r.plan_name) ?? str(r.name) ?? 'Room', name: str(r.name) ?? str(r.plan_name) ?? 'Room', kind, box: turn(b, front),
        w: w != null && w > 0 && w < 80 ? w : null, d: d != null && d > 0 && d < 80 ? d : null };
    }).filter(Boolean) as Array<{ planName: string; name: string; kind: InKind; box: [number, number, number, number]; w: number | null; d: number | null }>;
    return rooms.length ? { level, rooms } : null;
  }).filter(Boolean) as Array<{ level: Floor; rooms: Array<{ planName: string; name: string; kind: InKind; box: [number, number, number, number]; w: number | null; d: number | null }> }>;
  if (!parsed.length) return null;
  const levels: PlanLevel[] = parsed.map((lv, li) => {
    // Feet per level-width and per level-depth, from the rooms whose sizes are printed; else from the total square feet.
    let W = median(lv.rooms.filter(r => r.w != null).map(r => r.w! / r.box[2]));
    let D = median(lv.rooms.filter(r => r.d != null).map(r => r.d! / r.box[3]));
    if (W == null || D == null) {
      const share = (total ?? 1800) / parsed.length;
      const s = Math.sqrt(share / Math.max(0.2, lv.rooms.reduce((t, r) => t + r.box[2] * r.box[3], 0)));
      W = W ?? (D != null ? D : s); D = D ?? W;
    }
    const r1 = (v: number) => Math.round(v * 10) / 10;
    return { level: lv.level, W: r1(W), D: r1(D), rooms: lv.rooms.map((r, i) => ({
      id: `p${li + 1}_${i + 1}`, planName: r.planName, name: r.name, kind: r.kind,
      x: r1(r.box[0] * W!), y: r1(r.box[1] * D!), w: r1(r.w ?? r.box[2] * W!), d: r1(r.d ?? r.box[3] * D!), fromLabel: r.w != null && r.d != null })) };
  });
  return { at, ...(str(raw.title, 60) ? { title: str(raw.title, 60)! } : {}), ...(total ? { sqft: Math.round(total) } : {}), levels, flipped: null };
}

export function levelOf(p: FloorPlan | null | undefined, floor: Floor): PlanLevel | null {
  return p?.levels.find(l => l.level === floor) ?? null;
}

/** The rooms as the house is built: mirrored left-right when it was built flipped. */
export function viewRooms(lv: PlanLevel, flipped: boolean | null): PlanRoom[] {
  return flipped ? lv.rooms.map(r => ({ ...r, x: Math.round((lv.W - r.x - r.w) * 10) / 10 })) : lv.rooms;
}

/** Two rooms share a wall: edges within 1.5 ft, overlapping at least 2 ft along it. */
export function touching(a: PlanRoom, b: PlanRoom): boolean {
  const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), oy = Math.min(a.y + a.d, b.y + b.d) - Math.max(a.y, b.y);
  const gx = Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w), gy = Math.max(a.y, b.y) - Math.min(a.y + a.d, b.y + b.d);
  return (gx <= 1.5 && gx >= -1.5 && oy >= 2) || (gy <= 1.5 && gy >= -1.5 && ox >= 2);
}

/** Spaces the walk visits: not the garage, not the stairs themselves. */
export const walkable = (r: PlanRoom) => r.kind !== 'garage' && r.kind !== 'stairs';

/** The next room to walk on this level: one beside the room you're in (closets first, then the nearest), else the nearest
 *  left on the level, else the one nearest the front. null = the level is done. */
export function nextInPlan(rooms: PlanRoom[], walked: ReadonlySet<string>, fromId: string | null, doors: readonly PlanDoor[] = []): PlanRoom | null {
  const left = rooms.filter(r => walkable(r) && !walked.has(r.id));
  if (!left.length) return null;
  const from = fromId ? rooms.find(r => r.id === fromId) : undefined;
  if (!from) return left.slice().sort((a, b) => (b.y + b.d) - (a.y + a.d))[0];
  const c = (r: PlanRoom) => ({ x: r.x + r.w / 2, y: r.y + r.d / 2 });
  const dist = (r: PlanRoom) => Math.hypot(c(r).x - c(from).x, c(r).y - c(from).y);
  // THROUGH A DRAWN DOOR FIRST (owner 2026-12-05): a room the owner drew a door into from this one comes before one that
  // only shares a wall with it.
  const linked = (r: PlanRoom) => doors.some(d => d.kind !== 'window' && d.rooms.includes(from.id) && d.rooms.includes(r.id));
  const beside = left.filter(r => linked(r) || touching(r, from)).sort((a, b) => Number(linked(b)) - Number(linked(a)) || (a.kind === 'closet' ? 0 : 1) - (b.kind === 'closet' ? 0 : 1) || dist(a) - dist(b));
  return beside[0] ?? left.slice().sort((a, b) => dist(a) - dist(b))[0];
}

/** Kinds that are the same space by another name. */
const GROUP: Partial<Record<InKind, string>> = { living: 'living', family: 'living', bonus: 'living', entry: 'hall', hall: 'hall', bathroom: 'bath', half_bath: 'bath',
  laundry: 'utility', utility: 'utility', closet: 'store', pantry: 'store' };
const group = (k: InKind) => GROUP[k] ?? k;
/** The photo shows a different kind of space from the plan's (a bedroom used as an office). 'other' never differs. */
export function differs(planKind: InKind, readKind: InKind): boolean {
  return planKind !== 'other' && readKind !== 'other' && group(planKind) !== group(readKind);
}

/** The plan room a walked space is, when the walk wasn't sent there: an unwalked one of the same kind, nearest the room
 *  it came from. */
export function matchPlan(rooms: PlanRoom[], readKind: InKind, walked: ReadonlySet<string>, fromId: string | null): PlanRoom | null {
  const from = fromId ? rooms.find(r => r.id === fromId) : undefined;
  const same = rooms.filter(r => walkable(r) && !walked.has(r.id) && !differs(r.kind, readKind) && r.kind !== 'other');
  if (!same.length) return null;
  if (!from) return same[0];
  const d = (r: PlanRoom) => Math.hypot(r.x + r.w / 2 - (from.x + from.w / 2), r.y + r.d / 2 - (from.y + from.d / 2));
  return same.slice().sort((a, b) => (touching(b, from) ? 1 : 0) - (touching(a, from) ? 1 : 0) || d(a) - d(b))[0];
}

/** A plan room's size in inches, the longer first (the walk's own measure). */
export function dimsOf(r: PlanRoom): { long: number; short: number } {
  const a = Math.round(r.w * 12), b = Math.round(r.d * 12);
  return { long: Math.max(a, b), short: Math.min(a, b) };
}

/** Where a plan room sits on the house's outline (feet; y back from the street): the level's drawing stretched onto the
 *  outline's bounds, the plan's bottom at the street. */
export function onOutline(r: PlanRoom, lv: PlanLevel, out: { W: number; D: number }): { x: number; y: number; w: number; d: number } {
  const sx = out.W / lv.W, sy = out.D / lv.D, r1 = (v: number) => Math.round(v * 10) / 10;
  return { x: r1(r.x * sx), y: r1((lv.D - r.y - r.d) * sy), w: r1(r.w * sx), d: r1(r.d * sy) };
}

/** Feet and inches for a size label: 16′, 11′ 6″. */
export const ft = (feet: number) => { const i = Math.round(feet * 12); const f = Math.floor(i / 12), n = i % 12; return n ? `${f}′ ${n}″` : `${f}′`; };
export const sizeOf = (r: PlanRoom) => `${ft(Math.min(r.w, r.d))} × ${ft(Math.max(r.w, r.d))}`;

/** The plan as kept (the owner's renames and flip included). */
export function floorPlanFrom(raw: unknown): FloorPlan | null {
  const x = raw as any;
  if (!x || typeof x !== 'object' || !Array.isArray(x.levels) || !x.levels.length) return null;
  const ok = x.levels.every((l: any) => LEVELS.includes(l?.level) && Number.isFinite(l.W) && Number.isFinite(l.D) && Array.isArray(l.rooms));
  return ok ? { ...x, flipped: x.flipped === true ? true : x.flipped === false ? false : null } as FloorPlan : null;
}

// ── WHERE TO STAND (owner 2026-12-05: "should we zoom into the room and put dots where want them to stand and take photos,
// like in opposing corners?") ─────────────────────────────────────────────────────────────────────────────────────────
/** A numbered spot to stand, in plan feet, and the point to face. */
export type StandSpot = { n: number; x: number; y: number; fx: number; fy: number };
/** Where to stand for a room's photos: a closet, pantry, half bath or laundry — one spot in the doorway, facing in; a hall
 *  — where you enter, facing down it, then its far end facing back; any other room — the doorway corner facing the far
 *  corner, then the far corner facing back. The doorway is the drawn door you come in by, else the side nearest where you
 *  are. 1½ ft inside the room. */
export function standSpots(room: Pick<PlanRoom, 'x' | 'y' | 'w' | 'd' | 'kind'>, door: { x: number; y: number } | null, from: { x: number; y: number } | null): StandSpot[] {
  const inset = Math.min(1.5, room.w / 3, room.d / 3), c = { x: room.x + room.w / 2, y: room.y + room.d / 2 };
  const toward = door ?? from ?? { x: c.x, y: room.y + room.d + 10 };     // no door, no "from": the front (bottom) side
  const clampIn = (p: { x: number; y: number }) => ({ x: Math.min(Math.max(p.x, room.x + inset), room.x + room.w - inset), y: Math.min(Math.max(p.y, room.y + inset), room.y + room.d - inset) });
  const r1 = (v: number) => Math.round(v * 10) / 10;
  const spot = (n: number, p: { x: number; y: number }, f: { x: number; y: number }): StandSpot => ({ n, x: r1(p.x), y: r1(p.y), fx: r1(f.x), fy: r1(f.y) });
  if (['closet', 'pantry', 'half_bath', 'laundry'].includes(room.kind)) return [spot(1, clampIn(toward), c)];
  if (room.kind === 'hall' || room.kind === 'entry') {
    const long = room.d >= room.w, a = clampIn(toward);
    const far = long ? { x: c.x, y: Math.abs(a.y - room.y) < Math.abs(a.y - (room.y + room.d)) ? room.y + room.d - inset : room.y + inset }
      : { y: c.y, x: Math.abs(a.x - room.x) < Math.abs(a.x - (room.x + room.w)) ? room.x + room.w - inset : room.x + inset };
    const near = long ? { x: c.x, y: room.y + room.d - far.y + room.y } : { x: room.x + room.w - far.x + room.x, y: c.y };
    return [spot(1, near, far), spot(2, far, near)];
  }
  // The corner nearest the way in, and the one across from it.
  const cx = toward.x < c.x ? room.x + inset : room.x + room.w - inset, cy = toward.y < c.y ? room.y + inset : room.y + room.d - inset;
  const ox = room.x + room.w - (cx - room.x), oy = room.y + room.d - (cy - room.y);
  return [spot(1, { x: cx, y: cy }, { x: ox, y: oy }), spot(2, { x: ox, y: oy }, { x: cx, y: cy })];
}
