// ─── houseTags — the thin lines on the 3D house (owner 2026-12-06: "Yes the thin lines. We need to get notifications and
//     we have one already in work. We may need to have layers"; mockup RLUTmcR19V2R8f2qRdD2Rr, "Approved": "it should go
//     below the house and connect, not above" for what's low) ──────────────────────────────────────────────────────────
//
// From what Ledrix already knows — the outside walls' features (hose bibs, meters, the AC, where they sit on the outline),
// the items and sensors filed in rooms, and the care to-dos — the labels the house points at, each in a layer the owner
// turns on or off:
//   needs   — a to-do that's late or due this week, at what it's about (the hose bibs for "Disconnect hoses"; the
//             furnace for a filter). Copper.
//   sensors — each sensor where it is; one with an open alert is red (red is only ever a sensor alert).
//   equip   — the water heater, furnace, AC and the like, with their age when it's known.
//   shut    — the shut-offs and meters: Show me where, for the whole house at once.
// A tag's z is its height in feet: anything under 3 ft hangs its label below the house (House3D), the rest above.
//
// IMPORTS NOTHING, so `verify:house-3d` runs it as it is.

export type TagLayer = 'needs' | 'sensors' | 'equip' | 'shut' | 'findings' | 'weather';
/** GLASS PINS (owner 2026-12-06, mockup 82pz4toSWGse7Kx7JJGC6P, "Glass pins and equipment approved"): the colour says
 *  what a pin is about — copper `act` something for the homeowner to do; blue `env` weather and readings; red `find`
 *  something wrong now (a significant inspection finding still open; a sensor in alert wears a red ring); green `eq`
 *  equipment and systems, to find them; `sens` the Ledrix sensor, drawn as itself. */
export type PinKind = 'act' | 'env' | 'find' | 'eq' | 'sens';
/** What a pin's card opens. */
export type TagOpen = { to: 'item' | 'finding' | 'sensor' | 'tasks'; id: string; shareId?: string };
/** `nx`/`ny`: for something on an outside wall, the way out of the house (its label runs out along the ground that way).
 *  `k` its name, `v` one line about it, `where` where it is (the card's second line). */
export type Tag3 = { id: string; layer: TagLayer; pin: PinKind; k: string; v: string; where?: string; level: string; x: number; y: number; z: number;
  tone?: 'need' | 'alert'; nx?: number; ny?: number; open?: TagOpen };
type Pt = { x: number; y: number };
export type TagRun = { p: Pt; q: Pt; face?: string; run: { len: number; feats: ReadonlyArray<{ f: string; at: number }> } };
export type TagRoom = { level: string; name: string; poly: Pt[] };
export type TagItem = { id: string; name: string; kind?: string; room?: string | null; year?: number | null };
export type TagTask = { id: string; title: string; nextDue: string; completedAt?: string; snoozedUntil?: string };
/** An inspection finding still open (homeReportModel.reportFindings, not done): where the report put it and its system. */
export type TagFinding = { id: string; shareId: string; title: string; where: string | null; system: string | null; isSafety: boolean };
/** The weather where the house is (houseSky): a pin in the front yard. */
export type TagWeather = { line: string; alert?: string | null };

const EQUIP = /water heater|furnace|boiler|air handler|heat pump|softener|sump pump|electric(al)? panel|breaker panel/i;
const SHUT = /shut[- ]?off|main water|water main|gas valve/i;
const DAY = 86_400_000;
/** A system's or a thing's name → which kind of equipment it is (as homeReportModel.pointOfSystem). */
export function systemOf(s: string | null | undefined): string | null {
  const t = String(s ?? '').toLowerCase();
  if (/water.?heater/.test(t)) return 'water_heater';
  if (/furnace|heat pump|air handler|hvac|heating|cooling|boiler/.test(t)) return 'hvac';
  if (/electric|panel/.test(t)) return 'panel';
  if (/roof/.test(t)) return 'roof';
  return null;
}
/** A to-do is about a thing when one of the thing's longer words is in its title ("Replace the furnace filter"). */
export const taskIsAbout = (task: { title: string }, item: { name: string }) =>
  item.name.toLowerCase().split(/\s+/).filter(w => w.length > 3).some(w => task.title.toLowerCase().includes(w));
/** Whole days late (+) or until due (−), from the start of today here; null when the date can't be read. */
export function daysLate(nextDue: string, now: number): number | null {
  const due = Date.parse(nextDue); if (!Number.isFinite(due)) return null;
  const n0 = new Date(now), today = new Date(n0.getFullYear(), n0.getMonth(), n0.getDate()).getTime();
  return Math.round((today - due) / DAY);
}
/** "Late · 2 days", "Due today", "Due in 3 days". */
export const dueWords = (days: number) => (days > 0 ? `Late · ${days} day${days === 1 ? '' : 's'}` : days === 0 ? 'Due today' : `Due in ${-days} day${days === -1 ? '' : 's'}`);
/** The open findings about a thing: the report put it in the thing's room or on the thing's system. */
export const findingsOf = <F extends TagFinding>(item: { name: string; room?: string | null }, fs: readonly F[]): F[] => {
  const sys = systemOf(item.name);
  return fs.filter(f => (sys != null && (systemOf(f.system) ?? systemOf(f.title)) === sys));
};
const cut = (t: string, n = 26) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

/** The middle of a room's outline, on the floor it's on. */
function roomAt(rooms: readonly TagRoom[], name?: string | null): TagRoom | null {
  const n = String(name ?? '').trim().toLowerCase(); if (!n) return null;
  return rooms.find(r => r.name.trim().toLowerCase() === n) ?? null;
}
const mid = (r: TagRoom) => ({ x: r.poly.reduce((s, v) => s + v.x, 0) / r.poly.length, y: r.poly.reduce((s, v) => s + v.y, 0) / r.poly.length });

/** Where each outside feature is: on the outline where it's marked, else mid-wall on the side "Check your walls" confirmed
 *  it on; just outside the wall, with the way out (nx, ny). The 3D house draws them (house3d) and the labels point at them. */
export type OutFeat = { id: string; f: string; x: number; y: number; nx: number; ny: number };
export function outsideFeats(runs: readonly TagRun[], sides?: Readonly<Record<string, readonly string[]>> | null): OutFeat[] {
  // The outline's own middle, to know which way is out.
  const pts = runs.flatMap(r => [r.p, r.q]);
  const c = pts.length ? { x: pts.reduce((s, v) => s + v.x, 0) / pts.length, y: pts.reduce((s, v) => s + v.y, 0) / pts.length } : { x: 0, y: 0 };
  const feats = runs.flatMap((r, ri) => r.run.feats.map((ft, j) => {
    const L = r.run.len || 1, t = Math.min(1, Math.max(0, ft.at / L)), x = r.p.x + (r.q.x - r.p.x) * t, y = r.p.y + (r.q.y - r.p.y) * t;
    const ux = (r.q.x - r.p.x) / L, uy = (r.q.y - r.p.y) / L; let nx = -uy, ny = ux;
    if (nx * (c.x - x) + ny * (c.y - y) > 0) { nx = -nx; ny = -ny; }
    return { id: `f${ri}_${j}`, f: ft.f, x: x + nx * 0.7, y: y + ny * 0.7, nx, ny }; }));
  // What the owner confirmed on a wall the outline has no mark for: the middle of that side's longest wall.
  for (const [face, list] of Object.entries(sides ?? {})) for (const f of list) {
    const onFace = runs.map((r, ri) => ({ r, ri })).filter(x => x.r.face === face);
    if (!onFace.length || onFace.some(x => x.r.run.feats.some(ft => ft.f === f))) continue;
    const { r, ri } = onFace.reduce((m, x) => (x.r.run.len > m.r.run.len ? x : m));
    const L = r.run.len || 1, x = (r.p.x + r.q.x) / 2, y = (r.p.y + r.q.y) / 2, ux = (r.q.x - r.p.x) / L, uy = (r.q.y - r.p.y) / L; let nx = -uy, ny = ux;
    if (nx * (c.x - x) + ny * (c.y - y) > 0) { nx = -nx; ny = -ny; }
    feats.push({ id: `s${ri}_${f}`, f, x: x + nx * 0.7, y: y + ny * 0.7, nx, ny });
  }
  return feats;
}

/** `sides`: what the owner confirmed on each outside wall ("Check your walls": front, left, right, back → hose_bib,
 *  gas_meter…) — used where the outline itself has no mark for it, at the middle of that wall. */
export function houseTags(a: { runs: readonly TagRun[]; rooms: readonly TagRoom[]; items: readonly TagItem[]; sensors: readonly TagItem[];
  alertRooms: readonly string[]; tasks: readonly TagTask[]; now: number; ground?: string; sides?: Readonly<Record<string, readonly string[]>> | null;
  findings?: readonly TagFinding[]; weather?: TagWeather | null }): Tag3[] {
  const out: Tag3[] = [], ground = a.ground ?? 'main';
  const feats = outsideFeats(a.runs, a.sides);
  // The outside's meters and the AC.
  for (const ft of feats) {
    if (ft.f === 'gas_meter') out.push({ id: ft.id, layer: 'shut', pin: 'eq', k: 'Gas meter', v: 'The gas shut-off', where: 'Outside', level: ground, x: ft.x, y: ft.y, z: 2.5, nx: ft.nx, ny: ft.ny });
    if (ft.f === 'electric_meter') out.push({ id: ft.id, layer: 'shut', pin: 'eq', k: 'Electric meter', v: 'Where the power comes in', where: 'Outside', level: ground, x: ft.x, y: ft.y, z: 4, nx: ft.nx, ny: ft.ny });
    if (ft.f === 'ac_unit') out.push({ id: ft.id, layer: 'equip', pin: 'eq', k: 'AC', v: 'The outside unit', where: 'Outside', level: ground, x: ft.x, y: ft.y, z: 1.5, nx: ft.nx, ny: ft.ny });
  }
  // Things filed in rooms.
  const year = new Date(a.now).getFullYear();
  for (const it of a.items) {
    const r = roomAt(a.rooms, it.room); if (!r) continue; const m = mid(r);
    if (SHUT.test(it.name)) out.push({ id: it.id, layer: 'shut', pin: 'eq', k: it.name, v: 'Shut-off', where: r.name, level: r.level, x: m.x, y: m.y, z: 2, open: { to: 'item', id: it.id } });
    else if (EQUIP.test(it.name)) out.push({ id: it.id, layer: 'equip', pin: 'eq', k: it.name, v: it.year ? `${Math.max(0, year - it.year)} years old` : 'Age not known', where: r.name, level: r.level, x: m.x, y: m.y, z: 4, open: { to: 'item', id: it.id } });
  }
  for (const s of a.sensors) {
    const r = roomAt(a.rooms, s.room); if (!r) continue; const m = mid(r), hot = a.alertRooms.some(n => n.trim().toLowerCase() === r.name.trim().toLowerCase());
    out.push({ id: s.id, layer: 'sensors', pin: 'sens', k: s.name, v: hot ? 'In alert' : 'Watching', where: r.name, level: r.level, x: m.x + 1, y: m.y + 1, z: 1, open: { to: 'sensor', id: s.id }, ...(hot ? { tone: 'alert' as const } : {}) });
  }
  // What needs the owner: late, or due within the week, at what it's about.
  for (const t of a.tasks) {
    if (t.completedAt || (t.snoozedUntil && Date.parse(t.snoozedUntil) > a.now)) continue;
    // Whole days from the start of today here: a plain "2026-12-05" (midnight in London) still counts as that day.
    const days = daysLate(t.nextDue, a.now); if (days == null || days < -7) continue;
    const k = dueWords(days);
    const v = cut(t.title);
    if (t.id === 'care_hose_bibs' || /hose/i.test(t.title)) {
      feats.filter(f => f.f === 'hose_bib').forEach((f, i) => out.push({ id: `${t.id}_${i}`, layer: 'needs', pin: 'act', k: v, v: k, where: 'Hose bib, outside', level: ground, x: f.x, y: f.y, z: 1.6, tone: 'need', nx: f.nx, ny: f.ny, open: { to: 'tasks', id: t.id } }));
      continue;
    }
    const it = a.items.find(x => taskIsAbout(t, x));
    const r = it ? roomAt(a.rooms, it.room) : null; if (!r) continue; const m = mid(r);
    out.push({ id: t.id, layer: 'needs', pin: 'act', k: v, v: k, where: it?.name ?? r.name, level: r.level, x: m.x - 1, y: m.y - 1, z: 4, tone: 'need', open: { to: 'tasks', id: t.id } });
  }
  // Something wrong now: each open inspection finding, in the room the report named, else at its system's equipment.
  for (const f of a.findings ?? []) {
    let r = roomAt(a.rooms, f.where), at: { level: string; x: number; y: number } | null = null;
    if (r) { const m = mid(r); at = { level: r.level, x: m.x + 1.5, y: m.y - 1.5 }; }
    else { const sys = systemOf(f.system) ?? systemOf(f.title);
      const it = sys ? a.items.find(x => systemOf(x.name) === sys && roomAt(a.rooms, x.room)) : undefined;
      r = it ? roomAt(a.rooms, it.room) : null; if (r) { const m = mid(r); at = { level: r.level, x: m.x + 1.5, y: m.y + 1.5 }; } }
    if (!at) continue;
    out.push({ id: `fd_${f.shareId}_${f.id}`, layer: 'findings', pin: 'find', k: cut(f.title), v: f.isSafety ? 'Safety · from your inspection' : 'Repair · from your inspection',
      where: f.where ?? r?.name, level: at.level, x: at.x, y: at.y, z: 4.5, tone: 'alert', open: { to: 'finding', id: f.id, shareId: f.shareId } });
  }
  // The weather where the house is, in the front yard (the street side is y = 0).
  if (a.weather && a.runs.length) {
    const pts = a.runs.flatMap(r => [r.p, r.q]), xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    out.push({ id: 'weather', layer: 'weather', pin: 'env', k: a.weather.line, v: a.weather.alert ?? 'Outside now', where: 'Front yard', level: ground,
      x: (Math.min(...xs) + Math.max(...xs)) / 2 + 6, y: Math.min(...ys) - 9, z: 0.5, nx: 0, ny: -1, ...(a.weather.alert ? { tone: 'need' as const } : {}) });
  }
  return out;
}
