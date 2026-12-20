// ─── conditionReadings — the READINGS at the top of a system's Condition card (owner 2026-12-16/17) ─────────────────
//
// Mockup 5LuuZxBv78ujNoygfbki3H ("Approve"): "Readings (temperatures) sit at the top of Condition, only on systems that have
// them" — Supply · Return · Rise for a furnace, the split for cooling, hot water temperature, water pressure. The points
// are the authored measurement points (measurementPoints.json, M1); a reading is a Measurement row (measurementsStore),
// written only through measurementAuthoring.recordMeasurement — the record VAL and photo reads already write, sync and
// the report already read.
//
// A DIFFERENCE IS WORKED OUT, never typed: the heating rise is supply − return, the cooling split return − supply. A
// difference someone recorded on its own (VAL, "the rise is 50") is shown as recorded.
//
// PURE — no store, no I/O.
import MEASUREMENT_POINTS from './measurementPoints.json';

export type ReadingPoint = {
  /** The page's system id (a unit copy keeps its own: `heating~i2`). */
  systemId: string;
  id: string;
  label: string;
  quantity: string;
  units: readonly string[];
  node?: string;
  /** A worked-out difference: this point is a − b. */
  derived?: { a: string; b: string };
};

/** The differences each system works out (a − b). */
export const DERIVED: Readonly<Record<string, Readonly<Record<string, { a: string; b: string }>>>> = {
  heating: { temp_rise: { a: 'supply_register', b: 'return_air' } },
  cooling: { temp_split: { a: 'return_air', b: 'supply_register' } },
};

const baseOf = (systemId: string) => String(systemId).replace(/~i\d+$/, '');
const SHORT: Readonly<Record<string, string>> = {
  supply_register: 'Supply', return_air: 'Return', temp_rise: 'Rise', temp_split: 'Split',
  discharge: 'Discharge', hot_water_temp: 'Hot water', water_pressure: 'Pressure',
};
/** The tile's short name ("Supply"), else the point's own label. */
export const shortLabel = (p: { id: string; label: string }) => SHORT[p.id] ?? p.label;

/** The reading points of the page's systems, in authored order, each with its derivation when it has one. */
export function readingPointsFor(systemIds: readonly string[]): ReadingPoint[] {
  const out: ReadingPoint[] = [];
  const systems = (MEASUREMENT_POINTS as any).systems ?? {};
  for (const sid of systemIds) {
    const base = baseOf(sid);
    for (const p of systems[base]?.points ?? []) {
      const d = DERIVED[base]?.[p.id];
      out.push({ systemId: sid, id: p.id, label: p.label, quantity: p.quantity, units: p.units ?? [], ...(p.node ? { node: p.node } : {}), ...(d ? { derived: d } : {}) });
    }
  }
  return out;
}

type M = { id: string; systemId: string; structureId?: string; point: string; value: number; unit?: string; status: string; updatedAt: number; supersedesId?: string };

/** The reading in force for a point: confirmed, not superseded by a later one, the latest. Null when none. */
export function currentReading<T extends M>(rows: readonly T[], systemId: string, structureId: string | undefined, point: string): T | null {
  const main = (s?: string) => (s && s !== 'main' ? s : 'main');
  const mine = rows.filter(r => r.status === 'confirmed' && r.systemId === systemId && r.point === point && main(r.structureId) === main(structureId));
  const replaced = new Set(mine.map(r => r.supersedesId).filter(Boolean) as string[]);
  return mine.filter(r => !replaced.has(r.id)).sort((x, y) => y.updatedAt - x.updatedAt)[0] ?? null;
}

/** What a tile shows: the reading in force, or — for a difference — the one worked out from its two readings. */
export function tileValue<T extends M>(rows: readonly T[], p: ReadingPoint, structureId: string | undefined): { value: number; unit?: string; worked: boolean } | null {
  const own = currentReading(rows, p.systemId, structureId, p.id);
  if (own) return { value: own.value, unit: own.unit, worked: false };
  if (!p.derived) return null;
  const a = currentReading(rows, p.systemId, structureId, p.derived.a), b = currentReading(rows, p.systemId, structureId, p.derived.b);
  if (!a || !b || (a.unit && b.unit && a.unit !== b.unit)) return null;
  return { value: Math.round((a.value - b.value) * 10) / 10, unit: a.unit ?? b.unit, worked: true };
}

/** A tile's text: "118°", "50°", "62 psi". */
export function readingText(v: { value: number; unit?: string }): string {
  const n = Number.isInteger(v.value) ? String(v.value) : v.value.toFixed(1);
  if (!v.unit) return n;
  return /°/.test(v.unit) ? `${n}°` : `${n} ${v.unit}`;
}

/** The sensible range for a typed reading (outside it the Save stays off). */
export function readingRange(p: Pick<ReadingPoint, 'quantity'>): { min: number; max: number; unit: string } {
  if (p.quantity === 'pressure') return { min: 0, max: 200, unit: 'psi' };
  return { min: 0, max: 212, unit: '°F' };
}
