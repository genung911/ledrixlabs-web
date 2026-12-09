// ─── insideWalk — the inside, walked room by room (walk boards G12–G12d, owner 2026-11-30 "Mockup approved…
//     start a new walk the inside alongside till it's proven") ────────────────────────────────────────────────────
//
// IMPORTS NOTHING, so `verify:inside-walk` executes it.
//
// Start at the front door. In each room the owner shoots from the doorway and the corners; Claude Opus reads the room:
// what it is, its windows (on which wall, so it can be placed on the outline), the ways out it saw, and anything worth
// knowing (the panel, water heater, furnace, shut-offs). "Where next?" offers the ways out it saw; walking through one
// links the two rooms, so nobody is asked "where does this door go?". At the end the bedrooms and baths are COUNTED
// from what was walked and checked against the records, and any way out never walked through is named.

export type Floor = 'main' | 'upper' | 'lower';
export type InKind = 'entry' | 'living' | 'family' | 'dining' | 'kitchen' | 'bedroom' | 'bathroom' | 'half_bath' | 'laundry' | 'office'
  | 'hall' | 'stairs' | 'closet' | 'pantry' | 'garage' | 'bonus' | 'utility' | 'other';
export type ExitTo = 'room' | 'closet' | 'outside' | 'garage' | 'stairs_up' | 'stairs_down';
export type FindKind = 'electrical_panel' | 'water_heater' | 'furnace' | 'main_water_shutoff' | 'gas_shutoff' | 'attic_access' | 'crawl_access';
export type Side = 'left' | 'center' | 'right';
/** Which wall of the shot the way out is on: the wall to the camera's left, straight ahead, to its right, or behind it.
 *  (owner 2026-11-30: the barn door on the hall's left wall sat near the frame's edge and was read as "ahead".) */
export type WallSide = 'left' | 'far' | 'right' | 'behind';
/** `at`: the doorway's centre in photo `shot`, as fractions of its width and height — where the screen pins it so the
 *  owner taps the door itself (owner 2026-12-03: "put the choices at the door they belong to"). */
/** `box`: the doorway's outline in photo `shot` [left, top, right, bottom] as fractions — the copper box the next-shot view
 *  draws around it (owner 2026-12-04, board I: "a copper box where Ledrix wants a shot next"). */
export type Box4 = [number, number, number, number];
/** `opening`: an open way through — an open-plan area, an archway, a hall that carries on — not a door (owner 2026-12-04:
 *  "they should be labeled as openings… it's just an opening going to the next room because it's an open layout"). */
/** `partial`: an open way on whose far side is out of view — a hall carrying on or turning out of sight. Never a door
 *  (owner 2026-12-04, the barn door: "The whole door was in the first photo so partially seen doesn't make sense"). */
export type Exit = { id: string; label: string; to: ExitTo; guess?: string; shot?: number; side?: Side; wall?: WallSide; at?: [number, number]; box?: Box4; opening?: boolean; partial?: boolean;
  /** In a hall: feet along it from where its first photo was taken to the middle of this doorway — from the read of both
   *  of the hall's photos, or paced (owner 2026-12-04: "Build 1 and 2"). Where the room through it is placed. */
  along?: number;
  /** The same doorway seen in the photo from the far end looking back: feet from that end (so along + back ≈ the hall). */
  back?: number };
/** An opening, by the read's word, else by how it's described. */
export function isOpening(e: Exit): boolean {
  if (typeof e.opening === 'boolean') return e.opening;
  if (e.to === 'closet') return false;
  if (/\bopening\b|\barch/i.test(e.label)) return true;            // "the opening on the left just past the barn door"
  if (/door|slider|gate/i.test(e.label)) return false;
  return /open|arch|area|continu|carries|turns|beyond|floor/i.test(`${e.label} ${e.guess ?? ''}`);
}
/** A length Ledrix measured from known sizes in the photos (walk board G14b). `a`/`b` are the ends of the line on
 *  photo `shot`, as fractions of its width and height, so the number can be drawn where it was measured. */
export type Measure = { id: string; what: string; inches: number; low: number; high: number; from: string; shot?: number; a?: [number, number]; b?: [number, number] };
/** Something free-standing (an island, a bed, a hung barn door): sized roughly, never used to size the room. */
export type Approx = { what: string; inches: number; kind: 'island' | 'bed' | 'other'; depthIn?: number };
export type Find = { kind: FindKind; where: string; shot?: number };
export type RoomRead = { kind: InKind; name: string; windows: number; windowsOnOneWall: number; exits: Exit[]; finds: Find[]; hint?: string;
  /** The room's two floor dimensions (inches, the longer first) and its own ceiling (G14b). Absent when not measured. */
  dims?: { long: number; short: number }; ceilingIn?: number; ceilingFrom?: string;
  walls?: Measure[]; approx?: Approx[];
  /** Photos held low (counters edge-on, no ceiling line) — the read says so; the screen asks for one more from the chest. */
  lowShots?: number[];
  /** The far end of the space in the first photo — where to stand for the photo back (board H, "Stand here"). */
  farEnd?: Box4;
  /** What the room is finished in, read off the wide photo (owner 2026-12-07, mockup PptE7Km1qYDQ7o9JCJPnwP: "it can grab the
   *  flooring from that room, and then it can spread that flooring through the room"). Absent when the photo can't tell. */
  surfaces?: Surfaces;
  /** The close-ups worth one more photo (same mockup, board 3): a counter, a fireplace — boxed on the photo that shows it. */
  closeups?: Closeup[];
  /** What the close-ups (or a clear wide view) show each of those is: "Quartz", "White shaker", "Gas insert, stone surround". */
  details?: Array<{ what: CloseupKind; is: string }> };
export const FLOOR_MATERIALS = ['carpet', 'hardwood', 'laminate', 'vinyl_plank', 'tile', 'stone', 'concrete'] as const;
export type FloorMaterial = (typeof FLOOR_MATERIALS)[number];
export type Surfaces = { floor?: { material: FloorMaterial; hex?: string }; wall?: { hex: string } };
export const CLOSEUP_KINDS = ['counter', 'cabinet', 'fireplace', 'tub_surround'] as const;
export type CloseupKind = (typeof CLOSEUP_KINDS)[number];
export type Closeup = { what: CloseupKind; shot: number; box: Box4 };
/** `heads`: the compass direction each shot looked (null for a library photo or no compass), same order as `shots`.
 *  `ways`: the way each shot looked in house terms (0 = toward the back, 90 = the right, as seen from the street), when
 *  Ledrix knew it because Ledrix asked for that shot — through a door, the other end, down the hall. Null where it didn't
 *  (a way out the owner added, a library photo): the compass fills in there. */
export type WalkedRoom = { id: string; floor: Floor; read: RoomRead; shots: string[]; heads?: Array<number | null>; ways?: Array<number | null>; tilts?: Array<number | null>; from?: { roomId: string; exitId: string };
  /** The homeowner's floor plan room this space is (floorPlan.ts), and whether the photos showed it used differently. */
  planId?: string; planDiff?: boolean;
  /** The room's clips, filmed at 0.5× (room clip coaching, owner 2026-12-02): kept for the 3D step; `shots` are the frames
   *  kept from them for the read, plus any patch photo. */
  clips?: string[];
  /** Lengths the owner typed over Ledrix's (G14b "tap a number that's wrong"), by measure id. */
  fixed?: Record<string, number>;
  /** Ways out set aside on "Where next?" (Home Twin Phase 2, walk mockup NqNTVxSpFyJSVF9ievDJhu): 'later' stays on the
   *  list at the bottom; 'not_room' leaves it (a cabinet, a mirror, a door to nothing). By exit id. */
  skip?: Record<string, 'later' | 'not_room'>;
  /** The photo the other way is still to come: the room's doors come first (owner 2026-12-04: "all doors, then we shoot
   *  the other way, then we do openings"); the walk brings them back for it. */
  endDue?: boolean;
  /** On a drawn floor plan: the size Ledrix read from the photos (inches), kept beside the drawing's (owner 2026-12-05: the
   *  photos check the drawing), and the owner's answers to what Ledrix asked ("door:<exit id>" / "size": 'yes' | 'no'). */
  seenDims?: { long: number; short: number }; checked?: Record<string, 'yes' | 'no'>;
  /** A way out that leads to a room already walked (the living room seen again from the short hall), by exit id → the
   *  walked room's id: one room, two ways in — never a second copy. */
  links?: Record<string, string>;
  /** A hall's length, paced: the steps counted walking from its first photo to its far end (owner 2026-12-04, "Build 1 and
   *  2"). Over the photo's estimate of the length; under a length the owner typed. */
  paced?: { steps: number; ft: number };
  /** WHERE IT IS, AS THE OWNER SAID (owner 2026-12-05, board 14, "Approve"): set on "Here's where Ledrix put the …" — a quick
   *  fix, a tap on the plan or a size nudge — and `approved` when they said Looks right. It beats every guess, and rooms after
   *  it are placed against it, never the other way round. */
  placed?: { x: number; y: number; w: number; d: number }; approved?: number };

const KINDS: InKind[] = ['entry', 'living', 'family', 'dining', 'kitchen', 'bedroom', 'bathroom', 'half_bath', 'laundry', 'office', 'hall', 'stairs',
  'closet', 'pantry', 'garage', 'bonus', 'utility', 'other'];
const TO: ExitTo[] = ['room', 'closet', 'outside', 'garage', 'stairs_up', 'stairs_down'];
const FINDS: FindKind[] = ['electrical_panel', 'water_heater', 'furnace', 'main_water_shutoff', 'gas_shutoff', 'attic_access', 'crawl_access'];
export const KIND_NAME: Record<InKind, string> = { entry: 'Entry', living: 'Living room', family: 'Family room', dining: 'Dining room', kitchen: 'Kitchen',
  bedroom: 'Bedroom', bathroom: 'Bathroom', half_bath: 'Half bathroom', laundry: 'Laundry room', office: 'Office', hall: 'Hallway', stairs: 'Stairway', closet: 'Closet',
  pantry: 'Pantry', garage: 'Garage', bonus: 'Bonus room', utility: 'Utility room', other: 'Room' };
export const FIND_NAME: Record<FindKind, string> = { electrical_panel: 'Electrical panel', water_heater: 'Water heater', furnace: 'Furnace',
  main_water_shutoff: 'Main water shut-off', gas_shutoff: 'Gas shut-off', attic_access: 'Attic access', crawl_access: 'Crawlspace access' };
const w = (v: unknown) => String(v ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
const n = (v: unknown, hi = 20) => { const x = Math.round(Number(v)); return Number.isFinite(x) && x >= 0 ? Math.min(hi, x) : 0; };
const str = (v: unknown, max = 80) => (typeof v === 'string' && v.trim() && !/^(null|none|n\/a)$/i.test(v.trim()) ? v.trim().slice(0, max) : undefined);

/** One room's read → known words and sane numbers. Not a room (blurry, the ceiling) → null. */
export function roomFromRaw(raw: any): RoomRead | null {
  if (!raw || typeof raw !== 'object' || raw.is_room === false) return null;
  const kind = (KINDS.includes(w(raw.kind) as InKind) ? w(raw.kind) : 'other') as InKind;
  const exitsRaw = (Array.isArray(raw.exits) ? raw.exits : []).map((e: any, i: number) => {
    const to = w(e?.to) as ExitTo; const label = str(e?.label, 60);
    return TO.includes(to) && label ? { id: `x${i + 1}`, label, to, ...(str(e?.guess, 40) ? { guess: str(e?.guess, 40) } : {}), ...(Number.isInteger(e?.photo) ? { shot: Number(e.photo) - 1 } : {}),
      ...(['left', 'center', 'right'].includes(w(e?.side)) ? { side: w(e?.side) as Side } : {}),
      ...(['left', 'far', 'right', 'behind'].includes(w(e?.wall)) ? { wall: w(e?.wall) as WallSide } : {}),
      ...(Array.isArray(e?.at) && e.at.length === 2 && e.at.every((v: any) => Number.isFinite(v) && v >= 0 && v <= 1) ? { at: [Number(e.at[0]), Number(e.at[1])] as [number, number] } : {}),
      ...(box4(e?.box) ? { box: box4(e?.box)! } : {}),
      ...(w(e?.type) === 'opening' ? { opening: true } : w(e?.type) === 'door' ? { opening: false } : {}),
      // PARTLY SEEN IS ONLY FOR A WAY ON (owner 2026-12-04: "The whole door was in the first photo so partially seen doesn't
      // make sense"): a door — anything with, or made for, a door — is never partly seen; it's walked through.
      ...(e?.partial === true && w(e?.type) !== 'door' && to === 'room' ? { partial: true } : {}),
      ...(Number.isFinite(Number(e?.along_ft)) && e?.along_ft !== null && Number(e.along_ft) >= 0 && Number(e.along_ft) <= 80 ? { along: Math.round(Number(e.along_ft) * 10) / 10 } : {}) } : null;
  }).filter(Boolean);
  const exits = dedupeExits(exitsRaw as Exit[]).slice(0, 8);
  const finds = (Array.isArray(raw.finds) ? raw.finds : []).map((f: any) => {
    const k = w(f?.kind) as FindKind; const where = str(f?.where, 60);
    return FINDS.includes(k) ? { kind: k, where: where ?? '', ...(Number.isInteger(f?.photo) ? { shot: Number(f.photo) - 1 } : {}) } : null;
  }).filter(Boolean).slice(0, 6) as Find[];
  const windows = n(raw.windows);
  const hex = (v: unknown) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v.trim()) ? v.trim().toUpperCase() : undefined);
  const fm = w(raw.surfaces?.floor?.material) as FloorMaterial, fh = hex(raw.surfaces?.floor?.color), wh = hex(raw.surfaces?.walls?.color);
  const surfaces: Surfaces = { ...(FLOOR_MATERIALS.includes(fm) ? { floor: { material: fm, ...(fh ? { hex: fh } : {}) } } : {}), ...(wh ? { wall: { hex: wh } } : {}) };
  const closeups = (Array.isArray(raw.closeups) ? raw.closeups : []).map((c: any) => {
    const what = w(c?.what) as CloseupKind, b = box4(c?.box);
    return CLOSEUP_KINDS.includes(what) && b && Number.isInteger(c?.photo) && c.photo >= 1 ? { what, shot: Number(c.photo) - 1, box: b } : null;
  }).filter(Boolean).filter((c: Closeup, i: number, a: Closeup[]) => a.findIndex(x => x.what === c.what) === i).slice(0, 3) as Closeup[];
  const details = (Array.isArray(raw.details) ? raw.details : []).map((x: any) => {
    const what = w(x?.what) as CloseupKind, is = str(x?.is, 40);
    return CLOSEUP_KINDS.includes(what) && is ? { what, is } : null;
  }).filter(Boolean).slice(0, 4) as Array<{ what: CloseupKind; is: string }>;
  const inch = (v: unknown, lo = 6, hi = 1200) => { const x = Math.round(Number(v)); return Number.isFinite(x) && x >= lo && x <= hi ? x : null; };
  const pt = (v: any): [number, number] | undefined => (Array.isArray(v) && v.length === 2 && v.every((q: any) => Number.isFinite(q) && q >= 0 && q <= 1) ? [Number(v[0]), Number(v[1])] : undefined);
  const walls: Measure[] = (Array.isArray(raw.walls) ? raw.walls : []).map((m: any, i: number) => {
    const v = inch(m?.inches); const what = str(m?.what, 60); if (v == null || !what) return null;
    const lo = inch(m?.low) ?? v, hi = inch(m?.high) ?? v; const a = pt(m?.a), b = pt(m?.b);
    return { id: `m${i + 1}`, what, inches: v, low: Math.min(lo, v), high: Math.max(hi, v), from: str(m?.from, 80) ?? '',
      ...(Number.isInteger(m?.photo) ? { shot: Number(m.photo) - 1 } : {}), ...(a && b ? { a, b } : {}) };
  }).filter(Boolean).slice(0, 10) as Measure[];
  const approx: Approx[] = (Array.isArray(raw.approx) ? raw.approx : []).map((x: any) => {
    const v = inch(x?.inches); const what = str(x?.what, 40); if (v == null || !what) return null;
    const k = w(x?.kind); const d = inch(x?.depth_in);
    return { what, inches: v, kind: (k === 'island' || k === 'bed' ? k : 'other') as Approx['kind'], ...(d != null ? { depthIn: d } : {}) };
  }).filter(Boolean).slice(0, 6) as Approx[];
  const L = inch(raw.length_in, 24), S = inch(raw.width_in, 24);
  const dims = L != null && S != null ? { long: Math.max(L, S), short: Math.min(L, S) } : undefined;
  const ceil = inch(raw.ceiling_in, 72, 300);
  const far = box4(raw.far_end);
  const low = (Array.isArray(raw.low_photos) ? raw.low_photos : []).filter((q: any) => Number.isInteger(q) && q >= 1).map((q: number) => q - 1);
  return { kind, ...(surfaces.floor || surfaces.wall ? { surfaces } : {}), ...(closeups.length ? { closeups } : {}), ...(details.length ? { details } : {}), name: str(raw.name, 40) ?? KIND_NAME[kind], windows, windowsOnOneWall: Math.min(windows, n(raw.windows_on_one_wall ?? raw.windows)), exits, finds,
    ...(str(raw.hint, 80) ? { hint: str(raw.hint, 80) } : {}),
    ...(dims ? { dims } : {}), ...(ceil != null ? { ceilingIn: ceil, ...(str(raw.ceiling_from, 60) ? { ceilingFrom: str(raw.ceiling_from, 60) } : {}) } : {}),
    ...(walls.length ? { walls } : {}), ...(approx.length ? { approx } : {}), ...(low.length ? { lowShots: low } : {}), ...(far ? { farEnd: far } : {}) };
}
/** ONE DOORWAY, LISTED ONCE (owner 2026-12-04 walk: the hall's left opening and "where the hall carries on" were the same
 *  L-hall, walked twice; the end door was listed as a room AND the garage). Two ways out on the same photo whose boxes
 *  mostly overlap, or one's centre inside the other's box, are the same doorway. */
export function sameDoor(a: Exit, b: Exit): boolean {
  if (!a.box || !b.box || (a.shot ?? 0) !== (b.shot ?? 0)) return false;
  const [a0, a1, a2, a3] = a.box, [b0, b1, b2, b3] = b.box;
  const iw = Math.max(0, Math.min(a2, b2) - Math.max(a0, b0)), ih = Math.max(0, Math.min(a3, b3) - Math.max(a1, b1));
  const inter = iw * ih, union = (a2 - a0) * (a3 - a1) + (b2 - b0) * (b3 - b1) - inter;
  const inside = (x: number, y: number, q: Box4) => x >= q[0] && x <= q[2] && y >= q[1] && y <= q[3];
  return (union > 0 && inter / union > 0.4) || inside((a0 + a2) / 2, (a1 + a3) / 2, b.box) || inside((b0 + b2) / 2, (b1 + b3) / 2, a.box);
}
/** One of each doorway listed more than once: the first, unless a later listing says what it is more surely (the garage
 *  or outside, which the walk doesn't go through). */
export function dedupeExits(list: readonly Exit[]): Exit[] {
  const out: Exit[] = [];
  for (const e of list) {
    const k = out.findIndex(o => sameDoor(o, e));
    if (k < 0) out.push(e);
    else if (out[k].to === 'room' && (e.to === 'garage' || e.to === 'outside')) out[k] = { ...e, id: out[k].id };
  }
  return out;
}
/** [left, top, right, bottom] as fractions 0–1 with some size to it, else nothing. */
export function box4(v: unknown): Box4 | null {
  if (!Array.isArray(v) || v.length !== 4 || !v.every(q => Number.isFinite(q) && q >= 0 && q <= 1)) return null;
  const [a, b, c, d] = v.map(Number);
  return c - a >= 0.02 && d - b >= 0.02 ? [a, b, c, d] : null;
}

/** The ways out of a room still worth walking: to a room, closet or the stairs, not the way in, not walked yet. */
const OPEN_PLAN: InKind[] = ['living', 'family', 'dining', 'kitchen'];
const OPEN_WORD: Partial<Record<InKind, string>> = { living: 'living', family: 'family', dining: 'dining', kitchen: 'kitchen' };
export function openExits(rooms: WalkedRoom[], roomId: string): Exit[] {
  const r = rooms.find(x => x.id === roomId); if (!r) return [];
  const walked = new Set(rooms.filter(x => x.from?.roomId === roomId).map(x => x.from!.exitId));
  // OPEN-PLAN AREAS ARE ONE SPACE (owner 2026-12-04 walk: the living room still offered "dining area" and "kitchen" after
  // both were walked): a way on whose every guess names an open-plan area already walked on this floor is joined to it.
  const openWalked = new Set(rooms.filter(x => x.floor === r.floor && x.id !== r.id && OPEN_PLAN.includes(x.read.kind)).map(x => x.read.kind));
  const joined = (e: Exit) => {
    const alts = (e.guess ?? '').toLowerCase().split(/\s+or\s+|\//).map(s => s.trim()).filter(Boolean);
    return alts.length > 0 && alts.every(a => OPEN_PLAN.some(k => { const w = OPEN_WORD[k]; return openWalked.has(k) && !!w && a.includes(w); }));
  };
  // THE WAY BACK, SEEN FROM INSIDE (owner 2026-12-05: the bedroom's photo back toward the sliding barn door offered it as
  // a door to go through): in a photo looking back, the door of the same make as the one they came in by is that door.
  const inBy = r.from ? rooms.find(x => x.id === r.from!.roomId)?.read.exits.find(e => e.id === r.from!.exitId) : undefined;
  const wayBack = (e: Exit) => !!inBy && (e.shot ?? 0) > 0 && looksBack(r.ways, e.shot ?? 0, hallKind(r.read.kind)) && sameMake(e, inBy);
  // Not a room, or joined to a room already walked: off the list; nor the way back they came in by. Later: last.
  return r.read.exits.filter(e => e.to !== 'outside' && e.to !== 'garage' && !walked.has(e.id) && r.skip?.[e.id] !== 'not_room' && !r.links?.[e.id]
      && !(r.from && e.wall === 'behind') && !wayBack(e) && !(e.to === 'room' && joined(e)))
    .sort((a, b) => Number(r.skip?.[a.id] === 'later') - Number(r.skip?.[b.id] === 'later'));
}

/** Every way out anywhere in the house that leads to a room and was never walked through (named at the end). */
export function unwalked(rooms: WalkedRoom[]): Array<{ room: WalkedRoom; exit: Exit }> {
  return rooms.flatMap(r => openExits(rooms, r.id).filter(e => e.to === 'room' || e.to === 'stairs_up' || e.to === 'stairs_down')
    .filter(e => !(e.to.startsWith('stairs') && rooms.some(x => x.floor !== r.floor))).map(exit => ({ room: r, exit })));
}

/** Bedrooms and baths, counted from what was walked: a full bath is 1, a half bath ½. */
export function counts(rooms: WalkedRoom[]): { beds: number; baths: number; byFloor: Partial<Record<Floor, { beds: number; baths: number }>> } {
  const byFloor: Partial<Record<Floor, { beds: number; baths: number }>> = {};
  for (const r of rooms) {
    const f = (byFloor[r.floor] ??= { beds: 0, baths: 0 });
    if (r.read.kind === 'bedroom') f.beds += 1;
    if (r.read.kind === 'bathroom') f.baths += 1;
    if (r.read.kind === 'half_bath') f.baths += 0.5;
  }
  const v = Object.values(byFloor) as Array<{ beds: number; baths: number }>;
  return { beds: v.reduce((t, x) => t + x.beds, 0), baths: v.reduce((t, x) => t + x.baths, 0), byFloor };
}

/** The records' totals (intake keeps them per floor) against what was counted. */
export function againstRecords(c: { beds: number; baths: number }, records: { beds?: Record<string, number>; baths?: Record<string, number> } | null) {
  const sum = (m?: Record<string, number>) => (m ? Object.values(m).reduce((t, x) => t + (Number(x) || 0), 0) : null);
  const rb = sum(records?.beds ?? undefined), rt = sum(records?.baths ?? undefined);
  return { beds: rb, baths: rt, bedsMatch: rb == null ? null : rb === c.beds, bathsMatch: rt == null ? null : rt === c.baths };
}

/** Everything found on the way, once each (the first sighting wins), with the room it was in. */
export function findsAll(rooms: WalkedRoom[]): Array<Find & { room: string; floor: Floor; roomId: string }> {
  const seen = new Set<FindKind>(); const out: Array<Find & { room: string; floor: Floor; roomId: string }> = [];
  for (const r of rooms) for (const f of r.read.finds) if (!seen.has(f.kind)) { seen.add(f.kind); out.push({ ...f, room: r.read.name, floor: r.floor, roomId: r.id }); }
  return out;
}

/** How a room is measured from photos (walk board G14, owner 2026-11-30: "once a reference exists to measure off,
 *  everything else should fall into place"). Tested on the owner's house against a tape: walls within 0–7%;
 *  free-standing things measured with the back wall's scale came out 25–39% big, so they never size the room. */
export const MEASURE_RULES =
  'MEASURE from known sizes in the photos (there is no other scale). Standard interior swing door 80 in tall (widths 24-36); exterior entry door 36 x 80; ' +
  'kitchen counter top 36 in high and ~25.5 in deep (base cabinets 34.5 high, 24 deep); uppers start ~54 in up; outlet/switch plate 2.75 x 4.5 in; outlets 12-16 in up, switches ~48 in up; ' +
  'range 30 in wide, dishwasher 24, refrigerator ~36 wide; tub 60 in long. Barn doors, sliders and double doors are NOT standard — never size from them. ' +
  "This room's own ceiling: read it from the gap above a standard door (about 16 in means 8 ft, about 28 in means 9 ft); a vaulted or two-story ceiling shows itself — never assume one height for the house. " +
  'Measure only WALLS (and the room\'s two floor dimensions). A reference measures accurately only on its own wall at its own distance; a length running away from the camera needs a reference at its far end. ' +
  'Islands, beds and anything free-standing go in "approx" — sized roughly, never used to size the room. For each wall, "a" and "b" are its two ends ALONG THE FLOOR LINE in that photo, as fractions (0-1) of the photo width and height.';

/** The instructions for reading one room. */
export function roomPrompt(n: number, ctx: { floor: Floor; cameFrom?: string; through?: string; roomNo: number; measure?: boolean; hall?: { pacedFt?: number } }): string {
  // Measured by motion tracking (G15) → the read only names the room and finds things: no measuring asked for.
  const measure = ctx.measure !== false;
  return (
    `These ${n} photos are ONE room of a homeowner's house, taken from its doorway and corners (room ${ctx.roomNo} of a walk through the house, ` +
    `${ctx.floor === 'upper' ? 'upstairs' : ctx.floor === 'lower' ? 'the lower level' : 'the main floor'}` +
    (ctx.cameFrom ? `; they came in from the ${ctx.cameFrom}${ctx.through ? ` through "${ctx.through}"` : ''}` : '; the first room, at the front door') + '). ' +
    'Return JSON only: {"is_room":true|false,"kind":"entry"|"living"|"family"|"dining"|"kitchen"|"bedroom"|"bathroom"|"half_bath"|"laundry"|"office"|"hall"|"stairs"|"closet"|"pantry"|"garage"|"bonus"|"utility"|"other",' +
    '"name":"what the homeowner would call it, e.g. Kitchen, Primary bedroom","windows":number,"windows_on_one_wall":the most windows on any one OUTSIDE wall,' +
    '"exits":[{"label":"where it is, plainly: the door on the left / the opening ahead / the slider","to":"room"|"closet"|"outside"|"garage"|"stairs_up"|"stairs_down","guess":"what is likely through it, e.g. pantry, hall, or null","photo":the photo number it shows clearest in,"side":"left"|"center"|"right" — where it is in THAT photo,"at":[x,y] the centre of the doorway in THAT photo as fractions 0-1 of its width and height (0,0 top-left),"box":[left,top,right,bottom] the doorway\'s outline in THAT photo, same fractions,"type":"door" if it has (or is made for) a door, "opening" if it is an open way through — an open-plan area, an archway, a hall that carries on,"partial":true ONLY for an open way on (type "opening") whose far side is out of view — a hall that carries on or turns out of sight, an open area only partly in the photo. Never for a door: a door is walked through, so leave "partial" out for any door, even one at the photo\'s edge}],' +
    '"far_end":[left,top,right,bottom] in photo 1, the far end of this space — where to stand to take a photo back toward the camera — same fractions, or null,' +
    '"finds":[{"kind":"electrical_panel"|"water_heater"|"furnace"|"main_water_shutoff"|"gas_shutoff"|"attic_access"|"crawl_access","where":"a few words, e.g. back wall, under the sink","photo":number}],' +
    '"surfaces":{"floor":{"material":"carpet"|"hardwood"|"laminate"|"vinyl_plank"|"tile"|"stone"|"concrete","color":"#rrggbb, its main colour as seen"} or null when the floor isn\'t clearly visible,"walls":{"color":"#rrggbb, the main wall paint colour"} or null},' +
    '"closeups":[only for things IN THIS ROOM worth one close photo to identify: "counter" (kitchen or bath countertop — its material and pattern), "cabinet" (a kitchen cabinet door), "fireplace" (its firebox and front), "tub_surround" (a tub or shower surround); {"what":one of those,"photo":the photo it shows in,"box":[left,top,right,bottom] it in that photo, fractions 0-1}; [] when none],' +
    '"details":[{"what":"counter"|"cabinet"|"fireplace"|"tub_surround","is":"what it is in a few words, e.g. Quartz, White shaker, Gas insert with stone surround, Tile"} — only for one a photo shows close and clear enough to tell; [] otherwise],' +
    '"hint":"if a shot is missing to see the whole room, the one shot to add in a few words, else null"' + (!measure ? '}\n' : ',' +
    '"length_in":the room\'s longer floor dimension wall to wall,"width_in":the shorter,"ceiling_in":this room\'s ceiling height,"ceiling_from":"how you know, e.g. the gap above the door",' +
    '"walls":[{"what":"which wall, plainly, e.g. the window wall","inches":number,"low":number,"high":number,"from":"the references used","photo":n,"a":[x,y],"b":[x,y]}],' +
    '"approx":[{"what":"e.g. the island","kind":"island"|"bed"|"other","inches":its length,"depth_in":its depth}],' +
    '"low_photos":[photo numbers held low — about waist height, counter tops seen edge-on, or no ceiling line]}\n' +
    MEASURE_RULES) +
    (ctx.hall ? hallPrompt(n, ctx.hall.pacedFt) : '') +
    'For each exit also give "wall": which wall of that photo it is on — "left", "far", "right" or "behind" the camera — NOT where it sits in the frame (a door on the left wall of a hall can sit near the middle of a shot looking down the hall). ' +
    // EVERY WAY ON, NOT JUST DOORS (owner 2026-12-03 walk: the hall's L-turn, the stairs, and the open dining room and
    // kitchen off the living room were all missed — "Each room and hallway is a hub for other areas").
    'An exit is EVERY way on from this space, not only doors: a door, a cased or open archway, a hall that continues or turns a corner out of view, ' +
    'an open-plan area that carries on into a different space (a living room open to a dining area or kitchen is an exit to each, "to":"room" with the guess), ' +
    'and any stairs seen at all, even partly ("stairs_up"/"stairs_down"). List each one separately. ' +
    'Check the EDGES and the floor nearest the camera too: floor that carries on past the end of a wall at the side of the frame, or a wall that stops ' +
    'before the photo\'s edge, means the space turns there — an exit ("the hall turns right past the closet"), even if what is beyond is out of view. ' +
    'A bathroom with a tub or shower is "bathroom"; toilet and sink only is "half_bath". Do NOT list the doorway they came in through as an exit. ' +
    'Count only windows to the outside. Only what the photos show; never guess a find.'
  );
}

/** A room's typical size, until it's measured (feet) — used only to draw it on the outline. */
export function typicalSize(k: InKind): { w: number; d: number } {
  const T: Partial<Record<InKind, { w: number; d: number }>> = { entry: { w: 8, d: 8 }, living: { w: 16, d: 14 }, family: { w: 16, d: 14 }, dining: { w: 12, d: 11 },
    kitchen: { w: 13, d: 12 }, bedroom: { w: 12, d: 11 }, bathroom: { w: 9, d: 7 }, half_bath: { w: 5, d: 6 }, laundry: { w: 7, d: 7 }, office: { w: 11, d: 10 },
    hall: { w: 4, d: 12 }, stairs: { w: 4, d: 12 }, closet: { w: 4, d: 4 }, pantry: { w: 4, d: 5 }, bonus: { w: 14, d: 13 }, utility: { w: 6, d: 6 } };
  return T[k] ?? { w: 11, d: 10 };
}

// ── WHERE THE NEXT ROOM IS (owner 2026-11-30: "It put the bedroom at the back of the house even though the barn door was
//    obviously clear") ─────────────────────────────────────────────────────────────────────────────────────────────
// A room walked into through a door is on the other side of that door. The door's direction in the house comes from the
// compass direction of the shot it shows in, turned by where it sits in that photo, measured from the direction that
// looks from the street toward the back (the front photo's, or the first shot inside the front door, looking in).

/** How far off the middle of a 0.5× shot a door on its left or right third sits (degrees). */
export const SIDE_TURN: Record<Side, number> = { left: -30, center: 0, right: 30 };

/** The way through `exit` in house terms: 0 = toward the back, 90 = the right, 180 = toward the street, 270 = the left
 *  (as seen from the street). Null when its shot has no compass direction or the house's direction isn't known. */
export function doorBearing(room: WalkedRoom, exit: Exit, towardBack: number | null): number | null {
  // THE WALK FIRST, THE COMPASS AS A BACKUP (owner 2026-12-04: "keeping it as a backup… it doesn't hold much weight, but
  // it's still there just in case"). A shot Ledrix asked for looked a way Ledrix already knows — through the barn door on
  // the hall's left is west when the hall looks north — so a fridge or the garage door can't turn it.
  const known = room.ways?.[exit.shot ?? 0];
  if (known != null && Number.isFinite(known)) return (((known + (exit.wall ? WALL_TURN[exit.wall] : SIDE_TURN[exit.side ?? 'center'])) % 360) + 360) % 360;
  if (towardBack == null || !Number.isFinite(towardBack)) return null;
  const h = room.heads?.[exit.shot ?? 0];
  if (h == null || !Number.isFinite(h)) return null;
  // The wall it's on decides first (a side wall is a quarter turn); where it sits in the frame only when that's unknown —
  // or when the shot looked diagonally across the house (a frame from a clip taken mid-turn: build 1124's barn door, on
  // "the left wall" of a shot looking 34° off the hall, was turned toward the street). A quarter turn is only right
  // when the shot looked along the house's walls.
  // ON THE HOUSE'S GRID (owner 2026-12-04: "if our house faces south, that first shot shows north… that barn door to the
  // left would be… west"). A house's walls run four ways, so a photo faces whichever of the four it's nearest — a reading
  // 25° off beside a fridge or a steel beam is still "north" — and a door on its left wall is a quarter turn from that.
  // Only a shot close to 45° (from a room's corner) goes by where the door sits in the frame.
  const rel = (((h - towardBack) % 360) + 360) % 360, off = rel % 90, diagonal = Math.min(off, 90 - off) > 35;
  if (exit.wall && !diagonal) return ((Math.round(rel / 90) * 90 + WALL_TURN[exit.wall]) % 360 + 360) % 360;
  return (((rel + SIDE_TURN[exit.side ?? 'center']) % 360) + 360) % 360;
}
export const WALL_TURN: Record<WallSide, number> = { left: -90, far: 0, right: 90, behind: 180 };

/** A size that doesn't fit the room it's in (walk board G14d, owner 2026-11-30: "Ledrix should catch that the island
 *  measurements seemed off for the room and then remind the rules before asking for another"). An island must leave
 *  walkways (usually 42-48 in, never under 30); a bed must fit between the walls; a wall
 *  can't be longer than the room. Returns what's off and the likely why, or null. */
export function sizeCheck(r: RoomRead): { what: string; why: string; lowShot?: number } | null {
  const low = r.lowShots?.[0];
  const because = low != null ? `Photo ${low + 1} was taken low, about waist height` : '';
  const ft = (i: number) => { const f = Math.floor(i / 12), n = Math.round(i - f * 12); return n === 12 ? `${f + 1}′` : n ? `${f}′ ${n}″` : `${f}′`; };
  if (r.dims) {
    for (const a of r.approx ?? []) {
      if (a.kind === 'island') {
        const across = r.dims.short - 25.5 - (a.depthIn ?? 0);               // the counter run, the island, and a walkway each side
        const along = r.dims.long - a.inches;
        if ((a.depthIn != null && across / 2 < 30) || along / 2 < 24)
          return { what: `The ${a.what.toLowerCase()} looks too big for this room`, why: `A ${ft(a.inches)} ${a.what.toLowerCase()} in a ${ft(r.dims.long)} room leaves ${ft(Math.max(0, Math.min(across / 2, along / 2)))} walkways — usually 3½–4′`, ...(low != null ? { lowShot: low } : {}) };
      }
      if (a.kind === 'bed' && a.inches > r.dims.long)
        return { what: `The ${a.what.toLowerCase()} is longer than the room`, why: `${ft(a.inches)} in a ${ft(r.dims.long)} room`, ...(low != null ? { lowShot: low } : {}) };
    }
    const longest = Math.max(0, ...(r.walls ?? []).map(m => m.inches));
    if (longest > r.dims.long * 1.15)
      return { what: 'One wall measured longer than the room', why: `${ft(longest)} against a ${ft(r.dims.long)} room`, ...(low != null ? { lowShot: low } : {}) };
  }
  if (low != null && !r.dims) return { what: "Ledrix couldn't size this room", why: because };
  return null;
}

/** Feet and inches, the way a tape reads: 10′ 6″. */
export function feetInches(inches: number): string {
  const f = Math.floor(inches / 12), n = Math.round(inches - f * 12);
  return n === 12 ? `${f + 1}′ 0″` : `${f}′ ${n}″`;
}

/** The room's size as walked, with the owner's typed corrections taking over (by measure id). */
export function roomDims(r: WalkedRoom): { long: number; short: number } | null {
  if (!r.read.dims) return null;
  // A PACED HALL'S LENGTH stands over the photo's estimate (owner 2026-12-04, "Build 1 and 2"); else a hall is at least as
  // long as its doorways say, from both its photos (hallReach).
  const reach = !(r.paced && r.paced.ft > 0) && hallKind(r.read.kind) ? hallReach(r.read.exits) : 0;
  const base = r.paced && r.paced.ft > 0 ? { long: Math.max(r.paced.ft * 12, r.read.dims.short), short: Math.min(r.paced.ft * 12, r.read.dims.short) }
    : reach * 12 > r.read.dims.long ? { long: Math.round(reach * 12), short: r.read.dims.short } : r.read.dims;
  const fixedVals = Object.values(r.fixed ?? {}).filter(v => Number.isFinite(v) && v > 0);
  if (!fixedVals.length) return base;
  // A typed wall replaces the measured dimension it's closest to.
  let { long, short } = base;
  for (const [id, v] of Object.entries(r.fixed ?? {})) {
    const m = r.read.walls?.find(x => x.id === id); const was = m?.inches ?? v;
    if (Math.abs(was - long) <= Math.abs(was - short)) long = v; else short = v;
  }
  return { long: Math.max(long, short), short: Math.min(long, short) };
}

/** Which side of a room a bearing leaves by — the nearest of the four. */
/** Which way a long, narrow room runs in the house (owner 2026-12-02, build 1124: "That hallway runs the other direction
 *  alongside the garage"): a hall runs the way you look down it. 'deep' = front to back, 'wide' = across the house,
 *  null = not a long room, or no way to tell. The far wall's way out says which way you looked; the room at the front
 *  door was filmed facing in, so with nothing else it runs toward the back. */
export function longWay(r: WalkedRoom, towardBack: number | null, firstAtFront: boolean): 'deep' | 'wide' | null {
  const md = roomDims(r);
  const narrow = r.read.kind === 'hall' || r.read.kind === 'entry' || r.read.kind === 'stairs' || (!!md && md.long >= 2 * md.short);
  if (!narrow) return null;
  const far = r.read.exits.find(e => e.wall === 'far');
  const b = far ? doorBearing(r, far, towardBack) : null;
  const side = b != null ? sideOfBearing(b) : firstAtFront ? 'back' : null;
  return side == null ? null : side === 'back' || side === 'front' ? 'deep' : 'wide';
}

export function sideOfBearing(b: number): 'back' | 'right' | 'front' | 'left' {
  const q = Math.round((((b % 360) + 360) % 360) / 90) % 4;
  return (['back', 'right', 'front', 'left'] as const)[q];
}

/** What the owner types for a wall → inches: 10' 6", 10 6, 10'6, 10.5, 126 in, 126". Null when it isn't a length. */
export function parseLength(t: string): number | null {
  const s = String(t ?? '').trim().toLowerCase().replace(/[′’‘`]/g, "'").replace(/[″”“]/g, '"').replace(/''/g, '"');
  if (!s) return null;
  let m = s.match(/^(\d+(?:\.\d+)?)\s*(?:"|in|inches)$/);
  if (m) return ok(Number(m[1]));
  m = s.match(/^(\d+(?:\.\d+)?)\s*(?:'|ft|feet)?\s*(?:(\d+(?:\.\d+)?)\s*(?:"|in|inches)?)?$/);
  if (m) return ok(Number(m[1]) * 12 + (m[2] ? Number(m[2]) : 0));
  return null;
  function ok(v: number) { return Number.isFinite(v) && v >= 12 && v <= 1200 ? Math.round(v) : null; }
}

/** How many shots a room takes (walk board G14): a normal room two corners, a closet one, a hall one from each end,
 *  a big or L-shaped room three. */
// SMALL ROOMS (owner 2026-12-05, "Build this"): a half bath or laundry has no opposite corner to stand in — one photo from
// the door, and one more only when Ledrix can't see all of it. A closet the same (a walk-in gets its second that way).
export type ShotMode = 'normal' | 'closet' | 'hall' | 'big' | 'small';
export const SHOTS_FOR: Record<ShotMode, number> = { normal: 2, closet: 1, hall: 2, big: 3, small: 2 };
/** After how many photos Ledrix checks whether it sees the whole space (0: never). Seen whole → done there; else one more. */
export const CHECK_AFTER: Record<ShotMode, number> = { normal: 0, closet: 1, hall: 0, big: 2, small: 1 };
/** What to shoot next, for shot `n` (0-based) of a room of `mode`. */
export function shotHint(mode: ShotMode, n: number): string {
  if (mode === 'closet') return n === 0 ? 'From the door, looking in.' : n === 1 ? "Step in and take one of the part the first photo couldn't see." : 'Got it — that one is enough.';
  if (mode === 'small') return n === 0 ? 'From the doorway, looking in.' : n === 1 ? "Step in and take one of the part the first photo couldn't see." : 'Got the room.';
  if (mode === 'hall') return n === 0 ? 'From one end, looking down the hall.' : n === 1 ? 'Now from the other end, looking back.' : 'Got both ends.';
  if (mode === 'big') return n === 0 ? 'From the doorway corner.' : n === 1 ? 'Now the opposite corner.' : n === 2 ? "Stand in a corner you haven't shot from yet, and take one photo of what neither photo shows." : 'Got the room.';
  return n === 0 ? 'From the doorway corner.' : n === 1 ? 'Now the opposite corner — that\'s the room.' : 'Got the room.';
}

// ── LEDRIX PICKS THE NEXT DOOR (owner 2026-12-03, guided walks mockup I2/I3, "Approved") ──────────────────────────────
// "People need to be told what to do next, not try to figure it out." One answer, never a menu: this room's closets first
// (they belong to it), then its doors right-hand first (the same rule as the no-signal order), then a door left in a room
// already walked on this floor, and only when the floor is done, the stairs. Set-aside ("later") doors come last.
export type NextStep =
  | { kind: 'door'; room: WalkedRoom; exit: Exit }
  | { kind: 'back'; room: WalkedRoom; exit: Exit }
  | { kind: 'end'; room: WalkedRoom }
  | { kind: 'hall'; room: WalkedRoom; exit: Exit }
  | { kind: 'stairs'; room: WalkedRoom; exit: Exit }
  | { kind: 'done' };
const SIDE_RANK: Record<string, number> = { right: 0, center: 1, left: 2 };
// ── HALLS BY STEP AND BY BOTH ENDS (owner 2026-12-04: "Hallways seem a little weak" → "Build 1 and 2") ───────────────
// 1. The walk to a hall's turn, and to its far end, is counted in steps (the phone's step counter) — the turn's place
//    along the hall and the hall's length come from the homeowner's feet, not the photo's guess at the far door.
// 2. A hall's two photos face each other (the start looking down, the far end looking back), so the read gives each
//    doorway's distance along the hall from both, and the room through it is placed there — not centred on the hall.
/** Feet per step indoors, until a hall measured by hand teaches this phone's walker theirs. */
export const STRIDE_FT = 2.2;
export const pacedFeet = (steps: number, stride = STRIDE_FT) => Math.round(Math.max(0, steps) * stride * 10) / 10;
/** A walker's step length learned from a paced hall whose length they typed: kept to a sane range. */
export const strideFrom = (typedFt: number, steps: number): number | null =>
  steps >= 3 && typedFt > 0 ? Math.min(3.2, Math.max(1.5, Math.round((typedFt / steps) * 100) / 100)) : null;
export function hallPrompt(n: number, pacedFt?: number): string {
  return 'THIS IS A HALL. Photo 1 was taken standing at one end, looking down it' +
    (n >= 2 ? `; photo ${n} from the far end looking back toward where photo 1 was taken — its left and right are swapped, and a doorway seen in both photos is ONE doorway, listed once` : '') +
    '. For each exit give "along_ft": how far along the hall it is, in feet, from where photo 1 was taken to the middle of the doorway' +
    (n >= 2 ? ', worked out from both photos together' : '') + '.' +
    (pacedFt ? ` The hall was paced: about ${pacedFt} ft from where photo 1 was taken to the far end. length_in must agree with that, and every along_ft must fit inside it.` : '') + ' ';
}
/** Where a doorway sits on the plan, along a hall placed as `box` and looked down the house bearing `look` (0 = toward the
 *  back, 90 = right): the coordinate along the hall's long axis. null when the way it was looked isn't known. */
export function doorAlong(box: { x: number; y: number; w: number; d: number }, look: number | null | undefined, along: number | undefined): { axis: 'x' | 'y'; at: number } | null {
  if (look == null || !Number.isFinite(look) || along == null || !Number.isFinite(along)) return null;
  const q = Math.round((((look % 360) + 360) % 360) / 90) % 4;
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  return q === 0 ? { axis: 'y', at: clamp(box.y + along, box.y, box.y + box.d) }
    : q === 2 ? { axis: 'y', at: clamp(box.y + box.d - along, box.y, box.y + box.d) }
    : q === 1 ? { axis: 'x', at: clamp(box.x + along, box.x, box.x + box.w) }
    : { axis: 'x', at: clamp(box.x + box.w - along, box.x, box.x + box.w) };
}

/** WHICH SIDE OF THE HALL A DOOR IS ON — FROM THE PHOTO, NOT THE COMPASS (owner 2026-12-05: "How do we fix this?" — the
 *  bedroom through the barn door went on the wrong side because the compass reads steel and appliances). A door on the
 *  left wall of the photo looking down the hall is on the hall's left as you walk it; `look` (the hall photo's direction,
 *  as doorAlong reads it) turns that into the plan's side. */
export function hallDoorSide(look: number | null | undefined, wall: 'left' | 'right' | 'far' | null): 'left' | 'right' | 'back' | 'front' | null {
  if (look == null || !Number.isFinite(look) || !wall) return null;
  const q = Math.round((((look % 360) + 360) % 360) / 90) % 4;
  // THE DOOR AT THE END (owner 2026-12-05: "Ledrix told me to go to the door at the end of the hall"): straight ahead, the
  // way the hall's photo looked — past its far end.
  if (wall === 'far') return (['back', 'right', 'front', 'left'] as const)[q];
  const L = wall === 'left';
  return q === 0 ? (L ? 'left' : 'right') : q === 2 ? (L ? 'right' : 'left') : q === 1 ? (L ? 'back' : 'front') : (L ? 'front' : 'back');
}

/** A space walked as a hall: a hall, or the entry hall inside the front door (owner 2026-12-04, the L-shaped entry). */
export const hallKind = (k?: string | null) => k === 'hall' || k === 'entry';
/** A hall's own way on — where it carries on or turns — as opposed to a door or a room off it. */
export const hallWayOn = (e: Exit) => e.to === 'room' && (/hall/i.test(e.guess ?? '') || /carries|turns|continu/i.test(e.label));

export function pickNext(rooms: WalkedRoom[], lastId: string, floor: Floor): NextStep {
  const side = (e: Exit) => SIDE_RANK[e.side ?? 'center'] ?? 1;
  // THE NEAREST DOOR FIRST (owner 2026-12-04: "We should enter that door, do that room, hit done then go to other doors"):
  // among doors of the same rank, the one that looks biggest in the photo is the one nearest them; a door the read saw no
  // outline for keeps the right-hand-first order.
  const near = (e: Exit) => (e.box ? (e.box[2] - e.box[0]) * (e.box[3] - e.box[1]) : 0);
  const best = (r: WalkedRoom, list: Exit[]) => {
    const closet = (e: Exit) => (e.to === 'closet' ? 0 : 1);          // set-aside ("later") ones are held back by nextIn
    return [...list].sort((a, b) => closet(a) - closet(b) || (a.box && b.box ? near(b) - near(a) : side(a) - side(b)))[0];
  };
  // IN EACH ROOM (owner 2026-12-04: "all doors, then we shoot the other way, then we do openings"): its doors (closets
  // first, the nearest next); then, when it's still owed, the photo the other way; then its openings; set-aside ones last.
  // A HALL IS WALKED IN ORDER (owner 2026-12-05: "we keep skipping the barn door and closet under stairs… Should those
  // doors be gone through before…?"): its doors and where it turns, nearest first down the hall — a door with no distance
  // read is placed by how big it looks (bigger is nearer), a turn with none is at the hall's end. A hall that ends is
  // still shot back from its far end first, so its outline is whole.
  // OPEN AREAS LAST (same day: the L's open side sent the walk into the living room before the entry hall's doors): in
  // the first pass only doors are offered, in every room walked; openings only once no door is left on the floor.
  const nextIn = (r: WalkedRoom, open: boolean): { exit: Exit } | { end: true } | { hall: Exit } | null => {
    const left = openExits(rooms, r.id).filter(e => e.to === 'room' || e.to === 'closet');
    const now = left.filter(e => r.skip?.[e.id] !== 'later');
    const turn = now.filter(e => e.partial && hallWayOn(e));
    const doors = now.filter(e => !isOpening(e) && !turn.includes(e)), opens = now.filter(e => isOpening(e) && !turn.includes(e));
    if (hallKind(r.read.kind)) {
      if (r.endDue) return { end: true };
      const far = Math.max(r.read.dims ? r.read.dims.long / 12 : 0, hallReach(r.read.exits), 6);
      const at = (e: Exit) => e.along ?? (turn.includes(e) ? far : e.box ? far * (1 - Math.min(1, (e.box[2] - e.box[0]) * (e.box[3] - e.box[1]) * 3)) : far);
      const seq = [...doors, ...turn].sort((a, b) => at(a) - at(b) || Number(turn.includes(a)) - Number(turn.includes(b)));
      if (seq.length) return turn.includes(seq[0]) ? { hall: seq[0] } : { exit: seq[0] };
    } else {
      if (turn.length) return { hall: best(r, turn) };
      if (doors.length) return { exit: best(r, doors) };
      if (r.endDue) return { end: true };
    }
    if (!open) return null;
    // The hall's own way on before an open room off it (owner 2026-12-04: "moving past the entry hallway when it's not complete").
    const own = opens.filter(hallWayOn);
    if (opens.length) return { exit: best(r, own.length ? own : opens) };
    return left.length ? { exit: best(r, left) } : null;
  };
  const last = rooms.find(r => r.id === lastId);
  for (const open of [false, true]) {
    if (last) {
      const n = nextIn(last, open);
      if (n) return 'hall' in n ? { kind: 'hall', room: last, exit: n.hall } : 'end' in n ? { kind: 'end', room: last } : { kind: 'door', room: last, exit: n.exit };
    }
    // BACK THE WAY THEY CAME (owner 2026-12-04 walk: after the side hall's closet it went back to the entry and the half bath
    // at the end of that hall was never walked): the room they came from first, then the one before it, then anywhere.
    for (let p = last?.from ? rooms.find(x => x.id === last.from!.roomId) : undefined, k = 0; p && k < 50; p = p.from ? rooms.find(x => x.id === p!.from!.roomId) : undefined, k++) {
      if (p.floor !== floor) continue;
      const n = nextIn(p, open);
      if (n) return 'hall' in n ? { kind: 'hall', room: p, exit: n.hall } : 'end' in n ? { kind: 'end', room: p } : { kind: 'back', room: p, exit: n.exit };
    }
    for (const r of rooms.filter(x => x.floor === floor && x.id !== lastId)) {
      const n = nextIn(r, open);
      if (n) return 'hall' in n ? { kind: 'hall', room: r, exit: n.hall } : 'end' in n ? { kind: 'end', room: r } : { kind: 'back', room: r, exit: n.exit };
    }
  }
  for (const r of rooms.filter(x => x.floor === floor)) {
    const up = unwalked(rooms).find(u => u.room.id === r.id && u.exit.to.startsWith('stairs'));
    if (up) return { kind: 'stairs', room: up.room, exit: up.exit };
  }
  return { kind: 'done' };
}

/** The measuring read sees every photo; the quick read only the first. Its ways on join the room's (owner 2026-12-03: the
 *  hall's turn, the stairs and the open dining room were missed). A quick-read exit keeps its id — the owner may already
 *  have walked through it; one the measuring read sees again (same kind of way on, same wall or side) isn't added twice. */
export function mergeExits(quick: readonly Exit[], full: readonly Exit[]): Exit[] {
  const where = (e: Exit) => e.wall ?? e.side ?? '';
  const used = new Set<number>();
  const out: Exit[] = quick.map(q => {
    const i = full.findIndex((f, k) => !used.has(k) && ((f.to === q.to && where(f) === where(q)) || sameDoor(f, q)));
    if (i < 0) return q;
    used.add(i);
    const f = full[i];
    return { ...q, ...(q.at || !f.at ? {} : { at: f.at }), ...(q.guess || !f.guess ? {} : { guess: f.guess }), ...(f.along != null && q.along == null ? { along: f.along } : {}) };
  });
  let n = quick.reduce((m, e) => Math.max(m, Number(e.id.replace(/\D/g, '')) || 0), 0);
  full.forEach((f, k) => { if (!used.has(k) && !out.some(o => sameDoor(o, f))) out.push({ ...f, id: `x${++n}` }); });
  return out.slice(0, 10);
}

// ── ROOM BY ROOM, EVERY SHOT NAMED (owner 2026-12-04, boards H–J "Approve": "I do want to finish a room when entered the first
// time. So Ledrix says that door, take shot inside, Ledrix says now other side, if not other exits/doorways in room, user taps
// done with room"). In each space: one photo from just inside; then the other end, looking back; a big room one more; Done.
// A closet or pantry is its one photo. After every shot the photo comes up with a copper box on where the next one is.
export type RoomStep = { kind: 'first' } | { kind: 'end' } | { kind: 'more' } | { kind: 'done' };
// A HALL IS ONE PHOTO (owner 2026-12-04: "Why is asking me to pass the barn door and take a shot pointing back"): it's the
// way between rooms, so its one photo and which way it goes are enough — `closet` covers both.
export function roomStep(o: { shots: number; want: number; closet: boolean }): RoomStep {
  if (!o.shots) return { kind: 'first' };
  if (o.closet) return { kind: 'done' };
  if (o.shots < 2) return { kind: 'end' };
  if (o.shots < o.want) return { kind: 'more' };
  return { kind: 'done' };
}
/** The copper box for a doorway: its outline when the read gave one, else a box around its centre. */
export function boxOf(e: Exit): Box4 {
  if (e.box) return e.box;
  const [x, y] = e.at ?? [AT_X[e.side ?? 'center'], 0.5];
  return [Math.max(0, x - 0.12), Math.max(0, y - 0.2), Math.min(1, x + 0.12), Math.min(1, y + 0.2)];
}
const AT_X: Record<Side, number> = { left: 0.18, center: 0.5, right: 0.82 };

// ── ONE HALL, BOTH ITS PHOTOS (owner 2026-12-05, "Straight to fixing": the walk counted the side hall's one closet twice —
// once on the left in the photo down the hall, once on the right in the photo back from its far end — sent the owner into
// it twice and drew it in two places). ──────────────────────────────────────────────────────────────────────────────────
const MIRROR_WALL: Record<WallSide, WallSide> = { left: 'right', right: 'left', far: 'behind', behind: 'far' };
const MIRROR_SIDE: Record<Side, Side> = { left: 'right', right: 'left', center: 'center' };
/** Degrees between two compass directions, 0–180. */
export const angleApart = (a: number, b: number) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);
const doorClass = (e: Exit) => (e.to === 'closet' ? 'closet' : isOpening(e) ? 'open' : e.to);
/** Did photo `k` look back the way photo 0 looked (turned about 180°)? Unknown directions: a hall's second photo does. */
export function looksBack(ways: ReadonlyArray<number | null> | undefined, k: number, hall: boolean): boolean {
  const a = ways?.[0], b = ways?.[k];
  if (a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b)) return hall && k === 1;
  return angleApart(a, b) >= 130;
}
/** Every doorway once, across a space's photos: a doorway in a photo looking BACK (from the far end) is the one on the
 *  opposite side in the first photo — left is right, far is behind — at the mirrored distance when both are known
 *  (along + back ≈ the hall's length, within 4 ft). The first photo's listing is kept, learning how far it is from the
 *  far end; anything with no match is new. */
export function oneDoorEach(exits: readonly Exit[], ways: ReadonlyArray<number | null> | undefined, lenFt: number | null, hall: boolean): Exit[] {
  const out: Exit[] = [];
  const firsts = exits.filter(e => !looksBack(ways, e.shot ?? 0, hall) || (e.shot ?? 0) === 0);
  const backs = exits.filter(e => !firsts.includes(e));
  out.push(...firsts);
  for (const b of backs) {
    const wall = b.wall ? MIRROR_WALL[b.wall] : undefined, side = b.side ? MIRROR_SIDE[b.side] : undefined;
    const fits = (a: Exit) => !looksBack(ways, a.shot ?? 0, hall) && doorClass(a) === doorClass(b)
      && ((wall && a.wall) ? a.wall === wall : (side && a.side) ? a.side === side : false)
      && (lenFt == null || a.along == null || b.along == null || Math.abs(a.along + b.along - lenFt) <= 4);
    const cands = out.filter(fits);
    if (!cands.length) { out.push(b); continue; }
    const gap = (a: Exit) => (lenFt != null && a.along != null && b.along != null ? Math.abs(a.along + b.along - lenFt) : 0);
    const a = cands.sort((x, y) => gap(x) - gap(y))[0];
    if (b.along != null && a.back == null) out[out.indexOf(a)] = { ...a, back: b.along };
  }
  return out;
}
/** How long a hall must be, in feet, from its doorways: past the farthest one (half a door more), and along + back for one
 *  seen from both ends. 0 when no doorway says. */
export function hallReach(exits: readonly Exit[]): number {
  let ft = 0;
  for (const e of exits) {
    if (e.along != null && Number.isFinite(e.along) && (e.shot ?? 0) === 0) ft = Math.max(ft, e.along + 1.5);
    if (e.along != null && e.back != null) ft = Math.max(ft, e.along + e.back);
  }
  return ft;
}

/** A SPACE PHOTOGRAPHED TWICE (same walk): the same kind of space, off the same room, shot facing the same way (within 30°)
 *  — "Looks like the closet you just did. Same one?" */
export function twinOf(rooms: readonly WalkedRoom[], c: { kind: string; head: number | null | undefined; floor: Floor; fromRoomId?: string }): WalkedRoom | null {
  if (c.head == null || !Number.isFinite(c.head) || !c.fromRoomId) return null;
  return rooms.find(r => r.floor === c.floor && r.read.kind === c.kind && r.from?.roomId === c.fromRoomId
    && r.heads?.[0] != null && Number.isFinite(r.heads[0]!) && angleApart(r.heads[0]!, c.head!) <= 30) ?? null;
}

// ── A BIG ROOM'S THIRD PHOTO, ONLY WHEN SOMETHING'S MISSING (owner 2026-12-05: "I don't know what to do" at "One more for
// the part you couldn't see"). After its two photos, Ledrix says whether it sees the whole room; if not, what's missing
// and where to stand — a copper box on one of the photos. ────────────────────────────────────────────────────────────
export type Coverage = { whole: boolean; missing?: string; shot?: number; stand?: Box4 };
export function coverageFrom(raw: unknown, shots: number): Coverage | null {
  const x = raw as any;
  if (!x || typeof x !== 'object' || typeof x.whole !== 'boolean') return null;
  if (x.whole) return { whole: true };
  const missing = typeof x.missing === 'string' && x.missing.trim() ? x.missing.trim().replace(/[.]+$/, '').slice(0, 60) : undefined;
  const shot = Number.isInteger(x.photo) && x.photo >= 1 && x.photo <= shots ? x.photo - 1 : undefined;
  const stand = box4(x.stand);
  return { whole: false, ...(missing ? { missing } : {}), ...(shot != null && stand ? { shot, stand } : {}) };
}

/** Two listings of a doorway that name the same kind of door — barn, bifold, pocket, french, slider, double, arch. */
const MAKES = ['barn', 'bifold', 'bi-fold', 'pocket', 'french', 'slid', 'double', 'arch', 'glass'];
export function sameMake(a: Exit, b: Exit): boolean {
  const w = (e: Exit) => MAKES.filter(m => e.label.toLowerCase().includes(m)).map(m => (m === 'bi-fold' ? 'bifold' : m));
  const x = w(a), y = w(b);
  return x.length > 0 && x.some(m => y.includes(m));
}
