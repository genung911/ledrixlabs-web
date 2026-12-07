// ─── drawnHouse — the drawing as the house: its openings, and its floors in 3D (owner 2026-12-06) ──────────────────────
//
// Split out of homePlan so the website can use it too (owner 2026-12-06: "Oh we can mention floor plan now… Building too"):
// it reads only the drawing, the outline and the plan's pure modules, never the phone's stores, so the same file is copied
// into ledrixlabs-web (scripts/export-plan-bundle.mjs) and the phone and the website build the same house.
import { doorSeg, openingKindOf, WIN_STYLES, type DrawRoom, type DrawDoor } from './drawPlan';
import { STRAIGHT, flightOf, arrives, stairEdges, arrivalEdges, facesHall, stepsOf } from './stairs';
import { planFromWalk } from './walkPlan';
import type { Level3 } from './house3d';
import type { Floor } from './insideWalk';
import type { PlanOpening } from './lidarHouse';
import type { Shape } from './houseShape';

/** A floor's drawn doors, windows, open and half walls, and where its stairs are open (owner 2026-12-06, mockup
 *  JgdGFDfbDo5Sx7wLC5ad6x, "Approved"): stairs that climb here open where you step on; stairs that sit over the floor
 *  below's stairs are its stairwell, open where you step off, railed beside a hall. All in the drawing's feet. */
export function drawnOpenings(rooms: readonly DrawRoom[], doors: readonly DrawDoor[], below: readonly DrawRoom[]): PlanOpening[] {
  const ds = doors.flatMap(dd => { const r = rooms.find(z => z.id === dd.roomId); if (!r) return [];
    const ws = dd.kind === 'window' && dd.style ? WIN_STYLES[dd.style] : null;
    return [{ ...doorSeg(r, dd), kind: openingKindOf(dd), id: dd.id, ...(ws ? { sill: ws.sill, head: ws.head } : {}) }]; });
  const downStairs = below.filter(r => r.kind === 'stairs');
  const st = rooms.filter(r => r.kind === 'stairs').flatMap(r => {
    const from = downStairs.find(b => arrives(r, [b]));
    return from ? arrivalEdges(r, r.stair, flightOf(from, from.stair ?? STRAIGHT), side => facesHall(r, side, rooms.filter(o => o.id !== r.id))) : stairEdges(r, r.stair ?? STRAIGHT); });
  return [...ds, ...st];
}
/** BUILD IN 3D (owner 2026-12-06, mockup DGb9kTbpAnqxk8XiAt9tFs, "Approved"): the drawing alone as the 3D house's floors,
 *  bottom first, in the drawing's own feet (no walked rooms, no lining up), so a tap on the house is a point on the drawing.
 *  Each floor: its rooms and walls (upstairs from its rooms' edges), the garage door from the outline on the main floor,
 *  the drawn doors, windows, open walls and stairs openings, the steps climbing from it and where the stairs from below
 *  arrive. */
export function drawnLevels(shape: Shape, rooms: Partial<Record<Floor, DrawRoom[]>>, doors: Partial<Record<Floor, DrawDoor[]>>): Level3[] {
  const order: Floor[] = ['lower', 'main', 'upper'], BELOW: Record<string, Floor | null> = { lower: null, main: 'lower', upper: 'main' };
  return order.filter(f => rooms[f]?.length).map(f => {
    const rs = rooms[f]!, below = BELOW[f] ? rooms[BELOW[f]!] ?? [] : [];
    const p = planFromWalk(shape, rs.map(r => ({ x: r.x, y: r.y, w: r.w, d: r.d, name: r.name })), null, f !== 'main');
    const downStairs = below.filter(r => r.kind === 'stairs');
    const own = rs.filter(r => r.kind === 'stairs' && !downStairs.some(b => arrives(r, [b])));
    const come = downStairs.filter(b => rs.some(r => r.kind === 'stairs' && arrives(r, [b])));
    return { key: f, rooms: p.rooms.map(r => ({ name: r.name, poly: r.poly })), walls: p.walls,
      openings: [...p.openings.filter(o => o.kind === 'garage_door'), ...drawnOpenings(rs, doors[f] ?? [], below)],
      steps: own.flatMap(r => { const fl = flightOf(r, r.stair ?? STRAIGHT);
        return fl.parts.flatMap(pt => pt.kind === 'run' ? stepsOf(pt).map(st => ({ box: st.box, up: st.up / fl.total })) : [{ box: pt.box, up: pt.z0 / fl.total, landing: true }]); }),
      wells: come.flatMap(b => flightOf(b, b.stair ?? STRAIGHT).parts.map(pt => pt.box)) };
  });
}
