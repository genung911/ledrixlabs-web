// ─── protectionAreas — GFCI and AFCI, checked area by area (owner 2026-12-21, mockup BYGkjqoABYQkN3awbf2Gcw "approved") ──
//
// Owner, on build 1366's "GFCI / AFCI Protection: Partial Protection": "we need the ability to check off each area or click all
// required areas protected. If bedrooms require AFCI now, they can stay on the list or we need to separate AFCI and gfci. Gfci
// is only needed in wet areas so not needed in bedrooms. Recommendations should be based on homes age if not present and
// currently is required."
//
//   • Two items: GFCI Protection (`elec_grounding`, the id kept so nothing recorded moves) — the wet areas this house has; and
//     AFCI Protection (`elec_afci`) — bedrooms, living areas, kitchen, laundry. Each carries `protection` on its template node:
//     its kind and its areas, each with the national code year it was first required (approximate). The years are COMPANY
//     data on the template (Ledrix's pack holds the defaults), so a company can change them for its state.
//   • Each area is Yes / No. A room-based area is one row per room of that kind the job has ("Primary Bathroom", "Half
//     Bathroom"); a foundation area shows when the foundation has one; "+ Area" adds the rest (a wet bar…).
//   • The item's answer is DERIVED from the areas — All protected / Partial · x of y / None — never picked.
//   • A No offers "Add finding ›" (only when tapped): required when the house was built → a Safety repair; not required then
//     → an upgrade recommendation; year built unknown → neutral words, no claim about what was required.
//
// STORAGE (spec store, synced like every spec key): an area's answer under `<item>::area:<key>` ("Yes" / "No"; key = the
// room's space id, or the area's id); the areas "+ Area" added under `<item>::areas_added` ("wet_bar, unfinished_basement").
// Neither is a Details field: the report prints ONE line per item ("GFCI: Partial — not found at Half Bathroom") and never
// the raw keys.
//
// IMPORT-FREE: the website runs a byte-identical copy (lib/scope/core/taxonomy/protectionAreas.ts) and the report bundle
// carries it; verify:gfci-afci executes it as shipped.

export type ProtectionKind = 'gfci' | 'afci';
export interface ProtectionArea {
  /** Stable id within the item ("kitchen", "bathroom", "wet_bar"). */
  id: string;
  /** "Kitchen counters", "Bathrooms", "Exterior". */
  label: string;
  /** The national code year it was first required (approximate) — company data. */
  since: number;
  /** Room kinds (space base ids) this area is in. Absent = a place, not a room. */
  rooms?: string[];
  /** One row per room (each bathroom, each bedroom), named by the room. Else one row (by the area's label). */
  perRoom?: boolean;
  /** Shown only when the house's foundation answer includes this word ("Crawlspace", "Basement"). */
  foundation?: string;
  /** Only added by hand ("+ Area"): a wet bar. */
  extra?: boolean;
  /** Where exactly it applies, said before the year: "At the sink". */
  at?: string;
  /** OPTIONAL (owner 2026-12-22, fix 3, mockup 4dqhAvsyRe2oxinzYm153p "approved": "Some areas should be optional like crawl as no
   *  power may be supplied"): may be answered None (no receptacles, no power); blank or None, it never counts. Absent → the
   *  kind's default list (optionalArea), so a template saved before this keeps working. */
  optional?: boolean;
}
export interface ProtectionDef { kind: ProtectionKind; areas: ProtectionArea[] }

/** The frozen-report marker: a record frozen with it prints the per-area line; one sealed before prints as it was sealed. */
export const PROTECTION_RULE = 'ledrix-protection-areas-2026-12-21';
export function protectionApplies(frozen: Record<string, unknown> | null | undefined): boolean {
  if (!frozen) return true;
  return (frozen as any).protectionRule === PROTECTION_RULE;
}

export const AREA_ATTR_PREFIX = 'area:';
export const ADDED_ATTR = 'areas_added';
/** Where one area's Yes / No is stored. */
export const areaAnswerKey = (itemId: string, key: string): string => `${itemId}::${AREA_ATTR_PREFIX}${key}`;
/** Where the areas "+ Area" added are stored. */
export const addedAreasKey = (itemId: string): string => `${itemId}::${ADDED_ATTR}`;
/** Is this spec key (unscoped node key) one of these answers — never printed or offered as a Details field. */
export const isProtectionKey = (nodeKey: string): boolean => {
  const attr = String(nodeKey ?? '').split('::')[1] ?? '';
  return attr.startsWith(AREA_ATTR_PREFIX) || attr === ADDED_ATTR;
};
export const shortOf = (kind: ProtectionKind): 'GFCI' | 'AFCI' => (kind === 'afci' ? 'AFCI' : 'GFCI');
export const protectionOf = (node: { protection?: unknown } | null | undefined): ProtectionDef | null => {
  const p = node?.protection as ProtectionDef | undefined;
  return p && (p.kind === 'gfci' || p.kind === 'afci') && Array.isArray(p.areas) ? p : null;
};

/** LEDRIX'S DEFAULTS (the pack's): national code years, approximate. A company's template may change any of them. */
export const DEFAULT_GFCI_AREAS: ProtectionArea[] = [
  { id: 'kitchen', label: 'Kitchen counters', since: 1987, rooms: ['space_kitchen'] },
  { id: 'bathroom', label: 'Bathrooms', since: 1975, rooms: ['space_bathroom'], perRoom: true },
  { id: 'laundry', label: 'Laundry', since: 2005, rooms: ['space_laundry'], at: 'At the sink' },
  { id: 'garage', label: 'Garage', since: 1978, rooms: ['space_garage'] },
  { id: 'exterior', label: 'Exterior', since: 1973 },
  { id: 'crawlspace', label: 'Crawlspace', since: 1990, foundation: 'Crawlspace' },
  { id: 'unfinished_basement', label: 'Unfinished basement', since: 1990, foundation: 'Basement' },
  { id: 'wet_bar', label: 'Wet bar', since: 1993, extra: true },
];
/** The GFCI areas optional when a template does not say (fix 3): the laundry sink, the crawlspace, an unfinished basement. */
export const OPTIONAL_GFCI_AREAS: readonly string[] = ['laundry', 'crawlspace', 'unfinished_basement'];
export const optionalArea = (kind: ProtectionKind, a: ProtectionArea): boolean =>
  typeof a.optional === 'boolean' ? a.optional : kind === 'gfci' && OPTIONAL_GFCI_AREAS.includes(a.id);
export const DEFAULT_AFCI_AREAS: ProtectionArea[] = [
  { id: 'bedrooms', label: 'Bedrooms', since: 2002, rooms: ['space_bedroom'], perRoom: true },
  { id: 'living', label: 'Living areas', since: 2008 },
  { id: 'kitchen', label: 'Kitchen', since: 2014, rooms: ['space_kitchen'] },
  { id: 'laundry', label: 'Laundry', since: 2014, rooms: ['space_laundry'] },
];

/** A room of this job: its section id ("space_bathroom~i2"), its name, in template order. */
export interface JobRoom { spaceId: string; label: string }
/** The job's rooms: every room section it covers (`inScope` not false), in template order. */
export function jobRoomsOf(systems: readonly { id: string; label?: string; space?: boolean; inScope?: boolean }[] | null | undefined): JobRoom[] {
  return (systems ?? []).filter(s => s?.space === true && s.inScope !== false).map(s => ({ spaceId: s.id, label: String(s.label ?? s.id) }));
}
/** 'None' (fix 3): an optional area with no receptacles or no power. */
export type Answer = 'Yes' | 'No' | 'None' | '';
export interface AreaRow {
  key: string; label: string; area: ProtectionArea;
  /** The room this row is (a room-based area), else null. */
  spaceId: string | null;
  answer: Answer;
  /** Required when the house was built: true / false; null when the year built is unknown. */
  required: boolean | null;
  /** May be left blank or answered None without counting (fix 3). */
  optional: boolean;
}

const base = (id: string): string => String(id ?? '').split('~')[0];
const title = (s: string): string => {
  const l = String(s ?? '').trim();
  return !l || l !== l.toUpperCase() ? l : l.toLowerCase().replace(/(^|[\s/&(-])([a-z])/g, (_m, a, b) => a + b.toUpperCase());
};
export const answerOf = (v: unknown): Answer => {
  const s = String(v ?? '').trim().toLowerCase();
  return s === 'yes' ? 'Yes' : s === 'no' ? 'No' : s === 'none' ? 'None' : '';
};
export const parseAdded = (v: unknown): string[] => String(v ?? '').split(',').map(x => x.trim()).filter(Boolean);
/** The year built as a number, or null. */
export const yearOf = (v: unknown): number | null => {
  const n = Number(String(v ?? '').trim());
  return Number.isFinite(n) && n >= 1600 && n <= 2200 ? Math.trunc(n) : null;
};
/** Required when the house was built? null when the year built is unknown. */
export const requiredWhenBuilt = (since: number, yearBuilt: number | null): boolean | null =>
  yearBuilt === null ? null : yearBuilt >= since;
const hasFoundation = (foundation: string | null | undefined, word: string): boolean =>
  String(foundation ?? '').split(',').some(x => x.trim().toLowerCase().includes(word.toLowerCase()));

/** The rows this house shows, in the item's area order. `answer(key)` reads one area's stored answer. */
export function protectionRows(def: ProtectionDef, ctx: {
  rooms: readonly JobRoom[]; foundation?: string | null; added?: readonly string[]; yearBuilt?: number | null;
  answer: (key: string) => unknown;
}): AreaRow[] {
  const out: AreaRow[] = [];
  const added = new Set(ctx.added ?? []);
  const year = ctx.yearBuilt ?? null;
  const push = (key: string, label: string, area: ProtectionArea, spaceId: string | null) => {
    if (out.some(r => r.key === key)) return;
    out.push({ key, label, area, spaceId, answer: answerOf(ctx.answer(key)), required: requiredWhenBuilt(area.since, year), optional: optionalArea(def.kind, area) });
  };
  for (const a of def.areas) {
    const rooms = a.rooms?.length ? ctx.rooms.filter(r => a.rooms!.includes(base(r.spaceId))) : [];
    if (rooms.length) {
      for (const r of rooms) {
        const name = title(r.label);
        push(r.spaceId, a.perRoom ? name : rooms.length > 1 ? `${a.label} · ${name}` : a.label, a, r.spaceId);
      }
      continue;
    }
    const shown = added.has(a.id)
      || (!a.extra && !a.rooms?.length && (!a.foundation || hasFoundation(ctx.foundation, a.foundation)));
    if (shown) push(a.id, a.label, a, null);
  }
  return out;
}

/** What "+ Area" offers: every area of the item not on the list now (a wet bar, an unfinished basement, a laundry the job
 *  has no room for). */
export function protectionOffers(def: ProtectionDef, rows: readonly AreaRow[]): ProtectionArea[] {
  return def.areas.filter(a => !rows.some(r => r.area.id === a.id));
}

/** The derived answer of the item. */
export interface ProtectionSummary { state: 'empty' | 'all' | 'none' | 'partial' | 'some'; yes: number; no: number; total: number;
  /** The item's answer: "All protected" / "Partial · 6 of 8" / "None" ('' when nothing is answered). */
  text: string;
  /** The page's line: "Partial · 6 of 8 protected", "None found", "3 of 8 protected · 5 to check". */
  head: string }
export function protectionSummary(rows: readonly AreaRow[]): ProtectionSummary {
  // An optional area counts only once it is answered Yes or No (fix 3): blank or None, it is not part of the house's answer.
  const counted = rows.filter(r => !r.optional || r.answer === 'Yes' || r.answer === 'No');
  const left = rows.length - counted.length;
  const total = counted.length, yes = counted.filter(r => r.answer === 'Yes').length, no = counted.filter(r => r.answer === 'No').length;
  if (!total || yes + no === 0) return { state: 'empty', yes, no, total, text: '', head: rows.length ? 'Not checked yet' : 'No areas listed' };
  if (yes === total) return { state: 'all', yes, no, total, text: 'All protected', head: left ? `All required areas protected · ${yes} of ${total}` : 'All protected' };
  if (no === total) return { state: 'none', yes, no, total, text: 'None', head: 'None found' };
  if (no > 0) return { state: 'partial', yes, no, total, text: `Partial · ${yes} of ${total}`, head: `Partial · ${yes} of ${total} ${left ? 'required' : 'protected'}` };
  return { state: 'some', yes, no, total, text: `${yes} of ${total} protected`, head: `${yes} of ${total} protected · ${total - yes - no} to check` };
}

/** The grey line under an area: "Required since 1987", "At the sink since 2005 · not required here",
 *  "Required since 2002 · not when built". */
export function areaLine(row: AreaRow): string {
  const { since, at } = row.area;
  if (row.optional) return row.answer === 'None' ? 'Optional · no receptacles here' : `Optional${at ? ` · ${at.toLowerCase()}` : ''}`;
  if (row.required === false) return at ? `${at} since ${since} · not required here` : `Required since ${since} · not when built`;
  return at ? `${at} · required since ${since}` : `Required since ${since}`;
}

/** The finding a No offers (only when the inspector taps Add finding). Written in the report's voice. */
export interface ProtectionFindingDraft {
  title: string; bullets: string[];
  /** deficiency = Repair (required when built), maintenance = Upgrade (not required then), null = the inspector picks. */
  severity: 'deficiency' | 'maintenance' | null; safety: boolean | null; action: 'Repair' | 'Upgrade' | null;
  /** The sheet's small line: "Required when built · 1998 house, required since 1975". */
  basis: string; location: string;
}
const lc = (s: string) => s.toLowerCase();
const listOf = (xs: string[]): string => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
/** One draft for these No rows (one area, or every area of one requiredness). */
export function protectionFinding(kind: ProtectionKind, rows: readonly AreaRow[], yearBuilt: number | null): ProtectionFindingDraft {
  const S = shortOf(kind);
  const names = rows.map(r => lc(r.label));
  const where = listOf(names);
  const what = kind === 'afci' ? 'circuits' : 'receptacles';
  const req = rows.map(r => r.required);
  const since = Math.min(...rows.map(r => r.area.since));
  const location = rows.length === 1 ? rows[0].label : '';
  const title = `No ${S} protection at the ${where}`;
  const first = rows.length === 1 ? `The ${where} ${what} are not ${S} protected.` : `The ${what} at the ${where} are not ${S} protected.`;
  if (yearBuilt !== null && req.every(r => r === true)) {
    return { title, location, severity: 'deficiency', safety: true, action: 'Repair',
      basis: `Required when built · ${yearBuilt} house, required since ${since}`,
      bullets: [first, `${S} protection was required here when the house was built.`, `Have a licensed electrician add ${S} protection.`] };
  }
  if (yearBuilt !== null && req.every(r => r === false)) {
    return { title, location, severity: 'maintenance', safety: false, action: 'Upgrade',
      basis: `Not required when built · ${yearBuilt} house, required since ${since}`,
      bullets: [first, `${S} protection was not required when the house was built (${yearBuilt}).`, `Recommend upgrading to ${S} protection for added safety.`] };
  }
  return { title, location, severity: null, safety: null, action: null,
    basis: yearBuilt === null ? 'Year built unknown' : `${yearBuilt} house`,
    bullets: [first, `Current practice is ${S} protection at these locations.`, `Have a licensed electrician evaluate adding ${S} protection.`] };
}
/** The No rows grouped for one finding each: required, not required, unknown — in that order, empty groups left out. */
export function findingGroups(rows: readonly AreaRow[]): AreaRow[][] {
  const no = rows.filter(r => r.answer === 'No');
  return [no.filter(r => r.required === true), no.filter(r => r.required === false), no.filter(r => r.required === null)].filter(g => g.length);
}

/** The report's one line for the item: "Partial — not found at Half Bathroom". null when nothing is answered. */
export function protectionReportValue(rows: readonly AreaRow[]): string | null {
  const s = protectionSummary(rows);
  if (s.state === 'empty') return null;
  if (s.state === 'all') return 'All protected';
  if (s.state === 'none') return 'None found';
  if (s.state === 'partial') return `Partial — not found at ${rows.filter(r => r.answer === 'No').map(r => r.label).join(', ')}`;
  return `Found at ${rows.filter(r => r.answer === 'Yes').map(r => r.label).join(', ')}`;
}

// ── LEDRIX MAY PROPOSE A YES (never a No, never a finding) ──────────────────────────────────────────────────────────────
// A coverage photo that plainly shows a GFCI receptacle (its TEST / RESET buttons) in a room, or a GFCI / AFCI breaker whose
// printed label names an area, proposes "Yes" for that area — the inspector approves it in the review or on the row.
export const PROTECTION_ASK = ' Also "protection": a list of {"type": "GFCI" or "AFCI", "seen": "receptacle" or "breaker", ' +
  '"area": the room or area words a breaker\'s printed label names, else null} — ONLY for a GFCI receptacle whose TEST/RESET ' +
  'buttons are plainly visible, or a breaker plainly marked GFCI or AFCI (test button or printed marking); otherwise [].';
export type ProtectionSeen = { type: ProtectionKind; seen: 'receptacle' | 'breaker'; area: string | null };
export function protectionSeen(raw: unknown): ProtectionSeen[] {
  if (!Array.isArray(raw)) return [];
  const out: ProtectionSeen[] = [];
  for (const x of raw) {
    const t = String((x as any)?.type ?? '').trim().toUpperCase();
    const s = String((x as any)?.seen ?? '').trim().toLowerCase();
    if ((t !== 'GFCI' && t !== 'AFCI') || (s !== 'receptacle' && s !== 'breaker')) continue;
    if (t === 'AFCI' && s === 'receptacle') continue;   // AFCI is a breaker (or a dead-front) — never a receptacle sighting
    const a = String((x as any)?.area ?? '').trim();
    out.push({ type: t === 'AFCI' ? 'afci' : 'gfci', seen: s as 'receptacle' | 'breaker', area: a || null });
  }
  return out;
}
const AREA_WORDS: Record<string, RegExp> = {
  kitchen: /\bkitchen|\bcounter/, bathroom: /\bbath|\bpowder|\blavatory|\bvanity/, laundry: /\blaundry|\bwasher|\butility/,
  garage: /\bgarage/, exterior: /\bexterior|\boutside|\boutdoor|\bpatio|\bporch|\bdeck\b/, crawlspace: /\bcrawl/,
  unfinished_basement: /\bbasement/, wet_bar: /\bwet ?bar|\bbar sink/, bedrooms: /\bbed(room)?s?\b|\bbedroom/,
  living: /\bliving|\bfamily|\bden\b|\bgreat room|\bdining/,
};
const nameWords = (s: string) => String(s ?? '').toLowerCase().replace(/master/g, 'primary').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/)
  .filter(w => w && !/^(room|rooms|bath|bathroom|bedroom|bed|the|and)$/.test(w));
/** Which rows these words name: by the area's words; several rows of one area (two bathrooms) narrowed by the room's own
 *  name ("Hall"). A plural ("Bedrooms", "Baths") names every room of the area; otherwise an ambiguous name names none. */
export function rowsNamed(rows: readonly AreaRow[], words: string | null | undefined): AreaRow[] {
  const w = String(words ?? '').toLowerCase().trim();
  if (!w) return [];
  const hits = rows.filter(r => (AREA_WORDS[r.area.id] ?? new RegExp(`\\b${r.area.id}`)).test(w));
  const byArea = new Map<string, AreaRow[]>();
  for (const r of hits) byArea.set(r.area.id, [...(byArea.get(r.area.id) ?? []), r]);
  const out: AreaRow[] = [];
  const want = new Set(nameWords(w));
  const plural = /\b(bedrooms|bathrooms|baths|beds)\b/.test(w);
  for (const group of byArea.values()) {
    if (group.length === 1 || plural) { out.push(...group); continue; }
    const named = group.filter(r => nameWords(r.label).some(x => want.has(x)));
    if (named.length === 1) out.push(named[0]);
  }
  return out;
}
/** The rows a photo's sightings propose "Yes" for, by kind. A receptacle names the room the photo was taken in; a breaker
 *  names the area its label prints. Already-answered rows are never proposed. */
export function proposedYes(kind: ProtectionKind, rows: readonly AreaRow[], seen: readonly ProtectionSeen[], photoRoom: string | null | undefined): AreaRow[] {
  const keys = new Set<string>();
  for (const s of seen) {
    if (s.type !== kind) continue;
    const hit = rowsNamed(rows, s.seen === 'receptacle' ? photoRoom : s.area);
    for (const r of hit) keys.add(r.key);
  }
  return rows.filter(r => keys.has(r.key) && !r.answer);
}

// ── THE REPORT (owner 2026-12-21: "GFCI: Partial — not found at Half Bathroom") ─────────────────────────────────────────
type TNode = { id: string; label?: string; pointsTo?: unknown; space?: boolean; children?: TNode[]; protection?: unknown };
/** Every protection item of a template (its trades' own items — never a room's link), in template order. */
export function protectionNodes(systems: readonly TNode[] | null | undefined): TNode[] {
  const out: TNode[] = [];
  const walk = (n: TNode) => { if (!n.pointsTo && protectionOf(n)) out.push(n); (n.children ?? []).forEach(walk); };
  (systems ?? []).filter(s => !s.space).forEach(walk);
  return out;
}
/** One item's report line from a spec map: { category: "GFCI", value: "Partial — not found at Half Bathroom" }, or null when
 *  nothing is answered. `read(key)` reads one stored value by its unscoped key. */
export function protectionReportLine(node: TNode, systems: readonly TNode[] | null | undefined, read: (key: string) => unknown,
  foundation: string | null | undefined, yearBuilt: unknown): { category: string; value: string } | null {
  const def = protectionOf(node);
  if (!def) return null;
  const rows = protectionRows(def, { rooms: jobRoomsOf(systems as any), foundation, added: parseAdded(read(addedAreasKey(node.id))),
    yearBuilt: yearOf(yearBuilt), answer: key => read(areaAnswerKey(node.id, key)) });
  const value = protectionReportValue(rows);
  return value ? { category: shortOf(def.kind), value } : null;
}
