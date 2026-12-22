// ─── watchFeatures — things a company wants to hear about that its template does not hold ────────────────────────────────
//
// Owner, 2026-12-22: "Let's say we see a sauna. Now, we don't inspect saunas, but it's a fairly large component inside a
// home. And a home buyer may wonder, like, man, I wonder if that sauna works. Now, even though we don't inspect it, we still
// need to document that it's there and put a limitation on it, right?" — then, on the mockup (92dp4jmYi5MFrjqyawLAuL):
// "On the website with the template" · "Add all listed. I will need to go through and decide limitation or inspect".
//
// A company's list (template.watchFeatures), or Ledrix's baseline below until it has one — the same fallback as the report
// advisories. Each thing is INSPECT (Review offers to add it to a section as an item) or LIMITATION (Review offers the
// company's sentence for the report's Limitations) or OFF (never asked). Every photo read is given the ones this inspection
// does not already hold ("feature_seen"); a sighting is a Review step the inspector answers — Ledrix adds nothing itself,
// never a finding (feedback: Ledrix never volunteers findings).
//
// Pure — no imports — so the app, the website's Template Builder and the guards read one list.

export type WatchFeatureMode = 'inspect' | 'limitation' | 'off';
export type WatchFeature = {
  /** A lowercase slug, unique in the list. */
  id: string;
  /** The thing, as the report and the inspector say it: "Sauna". */
  label: string;
  mode: WatchFeatureMode;
  /** The template section (top-level system id) it goes into, either way: INSPECT adds it there as an item; LIMITATION adds
   *  it there as an item carrying the limitation (so it syncs and prints like every other item limitation). */
  section?: string | null;
  /** LIMITATION: the report's sentence. */
  text: string;
  /** Words that mean the template already holds it (an item label containing one as whole words, or a choice equal to
   *  one): then it is not watched — the template's own questions already cover it. Absent: the label itself. (A bare label
   *  can be too wide: "Well" would match a Window Well.) */
  also?: string[];
};

const notInspected = (label: string) => `${aOrAn(label)} ${label.toLowerCase()} is present. It was not inspected and is outside the scope of this inspection.`;
const plural = (label: string) => `${label} are present. They were not inspected and are outside the scope of this inspection.`;
function aOrAn(w: string): string { return /^[aeiou]/i.test(w.trim()) ? 'An' : 'A'; }

/** THE LEDRIX BASELINE — the list the owner asked for, every one to be decided by the company ("I will need to go through
 *  and decide limitation or inspect"). The first guess: what a home inspection usually leaves out is a limitation, what it
 *  usually covers is inspected in its trade's section. */
export const LEDRIX_WATCH_FEATURES: WatchFeature[] = [
  // Usually outside a home inspection — a line in the report's Limitations.
  { id: 'sauna', label: 'Sauna', mode: 'limitation', section: 'interior', text: notInspected('Sauna') },
  { id: 'steam_shower', label: 'Steam shower', mode: 'limitation', section: 'plumbing', text: notInspected('Steam shower'), also: ['steam shower'] },
  { id: 'pool', label: 'Pool', mode: 'limitation', section: 'exterior', text: notInspected('Pool') + ' We recommend evaluation by a qualified pool contractor.', also: ['swimming pool'] },
  { id: 'spa', label: 'Spa / hot tub', mode: 'limitation', section: 'exterior', text: 'A spa / hot tub is present. It was not inspected and is outside the scope of this inspection.', also: ['hot tub', 'spa'] },
  { id: 'solar', label: 'Solar panels', mode: 'limitation', section: 'roofing', text: plural('Solar panels') + ' We recommend reviewing the system’s ownership or lease, warranty and service records.', also: ['solar panel', 'photovoltaic'] },
  { id: 'generator', label: 'Generator / transfer switch', mode: 'limitation', section: 'electrical', text: 'A generator and / or transfer switch is present. It was not inspected and is outside the scope of this inspection.', also: ['generator', 'transfer switch'] },
  { id: 'well', label: 'Well', mode: 'limitation', section: 'plumbing', text: notInspected('Well'), also: ['well equipment', 'well pump', 'pressure tank'] },
  { id: 'septic', label: 'Septic system', mode: 'limitation', section: 'plumbing', text: notInspected('Septic system'), also: ['septic'] },
  { id: 'irrigation', label: 'Irrigation system', mode: 'limitation', section: 'exterior', text: notInspected('Irrigation system'), also: ['irrigation', 'lawn sprinkler'] },
  { id: 'central_vacuum', label: 'Central vacuum', mode: 'limitation', section: 'interior', text: notInspected('Central vacuum'), also: ['central vac'] },
  { id: 'elevator', label: 'Elevator / stair lift', mode: 'limitation', section: 'interior', text: 'An elevator or stair lift is present. It was not inspected and is outside the scope of this inspection.', also: ['elevator', 'stair lift', 'chair lift'] },
  { id: 'outbuilding', label: 'Outbuilding', mode: 'limitation', section: 'exterior', text: notInspected('Outbuilding'), also: ['outbuilding', 'shed'] },
  { id: 'dock', label: 'Dock', mode: 'limitation', section: 'exterior', text: notInspected('Dock') },
  { id: 'sport_court', label: 'Sport court', mode: 'limitation', section: 'exterior', text: notInspected('Sport court') },
  // Usually inspected — added to its trade's section as an item.
  { id: 'boiler', label: 'Boiler', mode: 'inspect', section: 'heating', text: notInspected('Boiler') },
  { id: 'humidifier', label: 'Whole-house humidifier', mode: 'inspect', section: 'heating', text: notInspected('Whole-house humidifier'), also: ['humidifier'] },
  { id: 'dehumidifier', label: 'Whole-house dehumidifier', mode: 'inspect', section: 'cooling', text: notInspected('Whole-house dehumidifier'), also: ['dehumidifier'] },
  { id: 'erv', label: 'ERV / HRV', mode: 'inspect', section: 'heating', text: 'An ERV / HRV is present. It was not inspected and is outside the scope of this inspection.', also: ['erv', 'hrv', 'energy recovery', 'heat recovery'] },
  { id: 'whole_house_fan', label: 'Whole-house fan', mode: 'inspect', section: 'attic', text: notInspected('Whole-house fan'), also: ['whole house fan', 'whole-house fan'] },
  { id: 'evap_cooler', label: 'Evaporative cooler', mode: 'inspect', section: 'cooling', text: notInspected('Evaporative cooler'), also: ['evaporative cooler', 'swamp cooler'] },
  { id: 'sump_pump', label: 'Sump pump', mode: 'inspect', section: 'plumbing', text: notInspected('Sump pump'), also: ['sump'] },
  { id: 'ejector_pump', label: 'Sewage ejector pump', mode: 'inspect', section: 'plumbing', text: notInspected('Sewage ejector pump'), also: ['ejector'] },
  { id: 'radon_mitigation', label: 'Radon mitigation system', mode: 'inspect', section: 'foundation', text: notInspected('Radon mitigation system'), also: ['radon mitigation'] },
  { id: 'water_softener', label: 'Water softener', mode: 'inspect', section: 'plumbing', text: notInspected('Water softener'), also: ['softener'] },
  { id: 'reverse_osmosis', label: 'Reverse osmosis system', mode: 'inspect', section: 'plumbing', text: notInspected('Reverse osmosis system'), also: ['reverse osmosis'] },
  { id: 'recirculation_pump', label: 'Recirculation pump', mode: 'inspect', section: 'plumbing', text: notInspected('Recirculation pump'), also: ['recirculation', 'recirc'] },
  { id: 'ev_charger', label: 'EV charger', mode: 'inspect', section: 'electrical', text: 'An EV charger is present. It was not inspected and is outside the scope of this inspection.', also: ['ev charger', 'vehicle charger', 'car charger'] },
  { id: 'wood_stove', label: 'Wood / pellet stove', mode: 'inspect', section: 'fireplace', text: 'A wood or pellet stove is present. It was not inspected and is outside the scope of this inspection.', also: ['wood stove', 'pellet stove'] },
  { id: 'fire_sprinklers', label: 'Fire sprinklers', mode: 'inspect', section: 'plumbing', text: plural('Fire sprinklers'), also: ['fire sprinkler'] },
];

/** The list in force: a company's own when it has one, else the Ledrix baseline. */
export function watchFeatureList(company?: readonly WatchFeature[] | null): WatchFeature[] {
  return (company?.length ? company : LEDRIX_WATCH_FEATURES).map(f => ({ ...f }));
}

/** Most things one read is asked to watch for (the cached form carries them). */
export const MAX_FEATURES = 40;

const norm = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Does THIS inspection already hold it — an item whose label contains one of its words, or a choice equal to one? Then the
 *  template's own questions cover it and it is not watched (the Idaho template's Boiler, Humidifier and Pellet Stove). */
export function heldByTemplate(f: Pick<WatchFeature, 'label' | 'also'>, tpl: { systems?: readonly any[] } | null | undefined): boolean {
  const words = (f.also?.length ? f.also : [f.label]).map(norm).filter(Boolean);
  let held = false;
  const walk = (n: any) => {
    if (held || !n) return;
    const label = norm(n.label);
    if (label && words.some(w => (` ${label} `).includes(` ${w} `))) { held = true; return; }
    for (const a of n.attributes ?? []) for (const v of a?.values ?? []) if (words.includes(norm(v))) { held = true; return; }
    (n.children ?? []).forEach(walk);
  };
  (tpl?.systems ?? []).filter((s: any) => !s?.space).forEach(walk);
  return held;
}

/** PURE: what one read is asked to watch for — the company's list (or Ledrix's), not Off, not already on this inspection. */
export function featuresToWatch(tpl: { systems?: readonly any[]; watchFeatures?: readonly WatchFeature[] | null } | null | undefined): { id: string; label: string }[] {
  return watchFeatureList(tpl?.watchFeatures ?? null)
    .filter(f => f.mode !== 'off' && !heldByTemplate(f, tpl))
    .slice(0, MAX_FEATURES)
    .map(f => ({ id: f.id, label: f.label }));
}

/** The limitation's sentence: the company's words, else the plain one. */
export function featureLimitationText(f: Pick<WatchFeature, 'label' | 'text'>): string {
  return String(f.text ?? '').trim() || notInspected(f.label);
}

/** Is a value a valid list (the template field's check — also written into templateOps, which the website shares)? */
export function checkWatchFeatureList(v: unknown): string | null {
  if (v === null) return null;
  if (!Array.isArray(v)) return 'watch features must be a list';
  if (v.length > 60) return 'at most 60 things to watch for';
  const ids = new Set<string>();
  for (const f of v as any[]) {
    if (!f || typeof f !== 'object' || Array.isArray(f)) return 'each thing to watch for must be an object';
    if (typeof f.id !== 'string' || !/^[a-z0-9][a-z0-9_]{0,59}$/.test(f.id)) return 'a watch id must be a lowercase slug';
    if (ids.has(f.id)) return `two things share the id "${f.id}"`;
    ids.add(f.id);
    if (typeof f.label !== 'string' || !f.label.trim() || f.label.length > 60) return 'a watch label must be short text';
    if (!['inspect', 'limitation', 'off'].includes(f.mode)) return 'a watch mode must be inspect, limitation or off';
    if (f.section != null && (typeof f.section !== 'string' || f.section.length > 80)) return 'a watch section must be a section id';
    if (typeof f.text !== 'string' || f.text.length > 1000) return 'a watch limitation must be text under 1000 characters';
    if (f.also != null && (!Array.isArray(f.also) || f.also.length > 10 || f.also.some((w: unknown) => typeof w !== 'string' || w.length > 40))) return 'a watch’s other words must be a short list';
  }
  return null;
}
