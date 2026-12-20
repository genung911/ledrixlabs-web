// ─── locationPins — where a finding is, on the house (owner 2026-12-19, mockup 6WWWMaVEsriVMVwiJyMfHs v5 "Build") ──────
//
// Owner: "start the floor plan, just giving them a box… drop a pin even where it's at in relation to the front of the
// house"; "we're also going to be labeling it with a room… that would almost start helping laying the floor plan"; "a
// floor selector"; "select kitchen… it zooms in… you tap… where the sink is"; and the outline from the photos, when it
// comes, "integrates" (check placement).
//
// THE FRAME is the House sketch's (houseSketch.ts: x right as seen from the street, y front → back), as fractions of the
// house's width and depth: fx 0 = left … 1 = right, fb 0 = front … 1 = back. A pin may sit a little outside 0…1 (outside
// the walls). Because the frame is the sketch's, a pin dropped on the plain box lands in the same place on an outline
// drawn later from the photos.
//
//   LocPin     one finding: its floor, its spot on the house (fx, fb), and — for a room — the room and the spot in it
//              (rx left → right, ry back wall → front, as the zoomed room is drawn).
//   RoomPlace  where a room is on its floor, placed once per house; every finding in that room opens zoomed into it.
//
// Room places are the `home_room_places` pseudo-checkpoint (state/specStore, home-scoped like `home_sketch`; the `home_`
// prefix keeps it out of specs, reports and voice). A finding's pin rides its Location (findingLocation.ts, locationPin).
// The report prints words only — the pin is for the map.
//
// PURE — storage is locationPinsStore.ts; `verify:location-pins` executes the geometry.

export type PinFloor = 'basement' | 'main' | 'upper';
export const PIN_FLOORS: readonly { id: PinFloor; label: string }[] = [
  { id: 'basement', label: 'Basement' }, { id: 'main', label: '1st floor' }, { id: 'upper', label: '2nd floor' },
];
export type LocPin = { floor: PinFloor; fx: number; fb: number; room?: string; rx?: number; ry?: number; words?: string };
export type RoomPlace = { key: string; label: string; floor: PinFloor; fx: number; fb: number; check?: boolean };
export type Pt = { x: number; y: number };

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const isFloor = (v: unknown): v is PinFloor => v === 'basement' || v === 'main' || v === 'upper';

/** A stored pin, or null when it is not one. */
export function validPin(v: any): LocPin | null {
  if (!v || typeof v !== 'object' || !isFloor(v.floor)) return null;
  const fx = num(v.fx), fb = num(v.fb);
  if (fx === null || fb === null) return null;
  const out: LocPin = { floor: v.floor, fx: clamp(fx, -0.5, 1.5), fb: clamp(fb, -0.5, 1.5) };
  if (typeof v.room === 'string' && v.room) out.room = v.room;
  const rx = num(v.rx), ry = num(v.ry);
  if (out.room && rx !== null && ry !== null) { out.rx = clamp(rx, 0, 1); out.ry = clamp(ry, 0, 1); }
  if (typeof v.words === 'string' && v.words.trim()) out.words = v.words.trim();
  return out;
}

/** The words for a pin OUTSIDE (or on the plain box): "front right corner", "left side", "back", "middle". */
export function sideWords(fx: number, fb: number): string {
  const v = fb < 1 / 3 ? 'front' : fb > 2 / 3 ? 'back' : null;
  const h = fx < 1 / 3 ? 'left' : fx > 2 / 3 ? 'right' : null;
  if (v && h) return `${v} ${h} corner`;
  if (v) return v;
  if (h) return `${h} side`;
  return 'middle';
}

/** A room's half-size on the plain box, as a fraction of the house: the zoomed room maps back into this square. */
export const ROOM_HALF = 0.12;
/** A spot in the zoomed room (rx, ry: ry 0 = its back wall) → the house frame. */
export function roomSpotOnHouse(place: { fx: number; fb: number }, rx: number, ry: number): { fx: number; fb: number } {
  return { fx: place.fx + (rx - 0.5) * 2 * ROOM_HALF, fb: place.fb + (0.5 - ry) * 2 * ROOM_HALF };
}

/** The outline's box (feet). */
export function boundsOf(pts: readonly Pt[]): { x0: number; y0: number; w: number; d: number } | null {
  if (pts.length < 3) return null;
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, d = Math.max(...ys) - y0;
  return w > 0 && d > 0 ? { x0, y0, w, d } : null;
}
/** The outline in the house frame (fractions of its box). */
export function outlineFracs(pts: readonly Pt[]): { fx: number; fb: number }[] {
  const b = boundsOf(pts);
  return b ? pts.map(p => ({ fx: (p.x - b.x0) / b.w, fb: (p.y - b.y0) / b.d })) : [];
}

export function insidePoly(fx: number, fb: number, poly: readonly { fx: number; fb: number }[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.fb > fb) !== (b.fb > fb) && fx < ((b.fx - a.fx) * (fb - a.fb)) / (b.fb - a.fb) + a.fx) inside = !inside;
  }
  return inside;
}

/** The nearest point inside the outline (a little in from its nearest wall). */
export function nearestInside(fx: number, fb: number, poly: readonly { fx: number; fb: number }[]): { fx: number; fb: number } {
  if (poly.length < 3 || insidePoly(fx, fb, poly)) return { fx, fb };
  let best = { fx, fb, d: Infinity };
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j], b = poly[i];
    const vx = b.fx - a.fx, vy = b.fb - a.fb, L = vx * vx + vy * vy || 1;
    const t = clamp(((fx - a.fx) * vx + (fb - a.fb) * vy) / L, 0, 1);
    const px = a.fx + t * vx, py = a.fb + t * vy, d = (px - fx) ** 2 + (py - fb) ** 2;
    if (d < best.d) best = { fx: px, fb: py, d };
  }
  // Step in from the wall toward the outline's middle until inside.
  const cx = poly.reduce((s, p) => s + p.fx, 0) / poly.length, cy = poly.reduce((s, p) => s + p.fb, 0) / poly.length;
  for (const k of [0.04, 0.08, 0.15, 0.3, 0.6]) {
    const q = { fx: best.fx + (cx - best.fx) * k, fb: best.fb + (cy - best.fb) * k };
    if (insidePoly(q.fx, q.fb, poly)) return q;
  }
  return { fx: cx, fb: cy };
}

/** CHECK PLACEMENT: rooms placed on the plain box that fall outside the outline move to the nearest spot inside and are
 *  marked to check. Rooms already inside are unchanged. Pure. */
export function fitRoomsToOutline(places: readonly RoomPlace[], poly: readonly { fx: number; fb: number }[]): { places: RoomPlace[]; moved: boolean } {
  if (poly.length < 3) return { places: [...places], moved: false };
  let moved = false;
  const out = places.map(p => {
    if (insidePoly(p.fx, p.fb, poly)) return p;
    moved = true;
    const q = nearestInside(p.fx, p.fb, poly);
    return { ...p, fx: q.fx, fb: q.fb, check: true };
  });
  return { places: out, moved };
}

export const ROOM_PLACES_KEY = 'home_room_places';
export function validPlaces(v: any): RoomPlace[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap(p => {
    const fx = num(p?.fx), fb = num(p?.fb);
    return p && typeof p.key === 'string' && typeof p.label === 'string' && isFloor(p.floor) && fx !== null && fb !== null
      ? [{ key: p.key, label: p.label, floor: p.floor, fx: clamp(fx, 0, 1), fb: clamp(fb, 0, 1), ...(p.check ? { check: true } : {}) }] : [];
  });
}
