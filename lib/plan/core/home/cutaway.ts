// cutaway — the floor plan as a cutaway (owner 2026-12-05, canvas ALAmdPTZoQoaKB9N9VuvMK board 10, "Mockups approved"):
// the house with its roof off and its walls cut at waist height, every room seen at once with its windows and doors.
//
// PURE and import-free (verify:photo-needed runs it). openingsOf: where the windows and doors sit on the footprint. A wall
// the owner checked (board 11, flat walls) wins: its main-floor items are laid back onto that side's outermost wall at the
// same place across the house. A wall not checked yet keeps what the outside read put on it. (The drawing itself is the
// 3D house now, House3D, 2026-12-06; the flat cutaway and its `iso` view are gone.)

export type Pt = { x: number; y: number };
export type Face = 'front' | 'back' | 'left' | 'right';
export type OpeningKind = 'window' | 'door' | 'slider' | 'garage_door';
export type Opening = { p: Pt; q: Pt; kind: OpeningKind };
/** A wall run as plannedRuns gives it: its two ends in plan feet, which side it faces, and what the read put on it. */
export type PlanRun = { p: Pt; q: Pt; face: Face; run: { len: number; items: Array<{ kind: OpeningKind; a: number; b: number }> } };
/** A checked wall's item: u is across that side as you face it (0 = your left), floor 1 = upstairs. */
export type CheckedItem = { kind: OpeningKind; u0: number; u1: number; floor: 0 | 1 };

const along = (p: Pt, q: Pt, t: number): Pt => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
/** Where u falls across the house on that side (matches houseModel's world(): front x = uW, back x = (1−u)W, right y = uD,
 *  left y = (1−u)D). */
export function axisOf(face: Face, u: number, W: number, D: number): number {
  return face === 'front' ? u * W : face === 'back' ? (1 - u) * W : face === 'right' ? u * D : (1 - u) * D;
}
const axis = (face: Face, p: Pt) => (face === 'front' || face === 'back' ? p.x : p.y);
const outer = (face: Face, p: Pt) => (face === 'front' ? -p.y : face === 'back' ? p.y : face === 'left' ? -p.x : p.x);

export function openingsOf(runs: PlanRun[], W: number, D: number, checked?: Partial<Record<Face, CheckedItem[]>> | null): Opening[] {
  const out: Opening[] = [];
  for (const face of ['front', 'right', 'back', 'left'] as Face[]) {
    const mine = runs.filter(r => r.face === face);
    const list = checked?.[face];
    if (!list) {                                            // not checked: the read's marks
      for (const r of mine) for (const it of r.run.items) {
        const L = r.run.len || 1;
        out.push({ p: along(r.p, r.q, it.a / L), q: along(r.p, r.q, it.b / L), kind: it.kind });
      }
      continue;
    }
    for (const it of list) {
      if (it.floor === 1) continue;                         // upstairs isn't on the main-floor plan
      const a0 = axisOf(face, it.u0, W, D), a1 = axisOf(face, it.u1, W, D), c = (a0 + a1) / 2;
      const hits = mine.filter(r => { const lo = Math.min(axis(face, r.p), axis(face, r.q)), hi = Math.max(axis(face, r.p), axis(face, r.q)); return c >= lo - 0.01 && c <= hi + 0.01 && hi - lo > 0.01; });
      if (!hits.length) continue;
      const r = hits.reduce((b, x) => (outer(face, along(x.p, x.q, 0.5)) > outer(face, along(b.p, b.q, 0.5)) ? x : b));
      const ap = axis(face, r.p), aq = axis(face, r.q);
      const t = (v: number) => Math.min(1, Math.max(0, (v - ap) / (aq - ap)));
      out.push({ p: along(r.p, r.q, t(a0)), q: along(r.p, r.q, t(a1)), kind: it.kind });
    }
  }
  return out;
}
