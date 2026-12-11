// ─── operateLibrary — Ledrix's STARTING ANSWERS for Operated, by standard (owner 2026-12-10; build step 5) ──────────
// "Ledrix is just helping get that information in one place to make things easier on the person building" (owner,
// 2026-12-10). The reference doc: claude.ai/artifact/AWV89eQJSRaTt9phgSHboe. For each standard the company picked in the
// template builder, the items it says to operate (Required), the items it excludes from operation (Starts Not operated),
// with the section and the standard's own words. Off rows carry nothing: no Operated section unless the company switches
// it on. A *reading* (Ledrix's interpretation) is never here as Required.
//
// THE COMPANY APPROVES, not Ledrix: `startingOperateOps` turns these into proposed changes (`setNodeField operate`) that
// the template builder shows as Ask Ledrix proposals — one card per item, accepted or declined by the person building
// the template, whose id goes in `acceptedBy`. Nothing here writes a template.
//
// The website's template builder runs this file as a byte-identical copy (scripts/web-preview-sync.json). PURE: one
// import, ./operate (itself import-free).
import { DEFAULT_NOT_OPERATED_REASONS, type OperateDef, type OperateRequirement } from './operate';

export type StandardDoc = { id: string; label: string; version: string; source: string };
export type StartingEntry = {
  items: readonly string[];                    // Ledrix item ids (library base ids)
  answer: 'required' | 'starts_not_operated';
  ref: string;
  quote: string;
  basis: 'stated' | 'definition';
  reason?: string;                             // starts_not_operated: the reason the item opens with
  addReasons?: readonly string[];              // extra Not-operated reasons this standard names (cooling below 65°F)
};

export const STANDARD_DOCS: Record<string, StandardDoc> = {
  internachi_sop: { id: 'internachi_sop', label: 'InterNACHI', version: '2022-10', source: 'https://www.nachi.org/sop.htm' },
  ashi_sop: { id: 'ashi_sop', label: 'ASHI', version: '2027-01-01', source: 'https://www.homeinspector.org/wp-content/uploads/2026/11/ASHI-SOP-Effective-01-01-2027.pdf' },
};

const HEATING = ['hvac_furnace', 'hvac_type_boiler', 'hvac_older_steam_boiler', 'hvac_older_gravity_furnace', 'hvac_older_oil_furnace', 'hvac_type_minisplit', 'hvac_hp_operation'];
const COOLING = ['ac_type_split', 'ac_type_heatpump', 'ac_type_minisplit', 'hvac_ms_heads'];
const WOOD_FIRE = ['fp_t_wood_masonry', 'fp_t_wood_prefab'];
const NOT_TESTED = 'Not tested by home inspectors';

export const STARTING_ANSWERS: Record<string, readonly StartingEntry[]> = {
  // InterNACHI Home Inspection Standards of Practice, last revised October 2022. Quotes are word for word from the
  // copy read; … marks a cut (the doc's open point: full sentences from the published PDF before release).
  internachi_sop: [
    { items: HEATING, answer: 'required', ref: '3.4.I.1', quote: 'the heating system, using normal operating controls.', basis: 'stated' },
    { items: COOLING, answer: 'required', ref: '3.5.I.1', quote: 'the cooling system, using normal operating controls.', basis: 'stated',
      addReasons: ['Below 65°F outdoors'] },
    { items: ['plumb_sinks', 'plumb_tubshower'], answer: 'required', ref: '3.6.I.4', quote: 'interior water supply, including all fixtures and faucets, by running the water;', basis: 'stated' },
    { items: ['plumb_toilets'], answer: 'required', ref: '3.6.I.5', quote: 'all toilets for proper operation by flushing;', basis: 'stated' },
    { items: ['elec_grounding'], answer: 'required', ref: '3.7.I.11', quote: 'all ground-fault circuit interrupter receptacles and circuit breakers observed and deemed to be GFCIs using a GFCI tester, where possible; and', basis: 'stated' },
    { items: ['fp_damper'], answer: 'required', ref: '3.8.I.3', quote: 'damper doors by opening and closing them, if readily accessible and manually operable; and', basis: 'stated' },
    { items: ['int_doors', 'int_windows'], answer: 'required', ref: '3.10.I.1', quote: 'a representative number of doors and windows by opening and closing them;', basis: 'stated' },
    { items: ['gar_door', 'gar_opener'], answer: 'required', ref: '3.10.I.5', quote: 'garage vehicle doors and the operation of garage vehicle door openers, using normal operating controls.', basis: 'stated' },
    { items: WOOD_FIRE, answer: 'starts_not_operated', ref: '3.8.IV.10', quote: 'ignite or extinguish fires.', basis: 'stated', reason: NOT_TESTED },
    { items: ['fp_t_gas_insert'], answer: 'starts_not_operated', ref: '3.8.IV.4', quote: 'operate gas fireplace inserts.', basis: 'stated', reason: NOT_TESTED },
  ],
  // ASHI Standard of Practice for Home Inspections, effective March 1, 2014 (its 2026 changes are approved, not yet in
  // effect). Outside 10.1.F, operation comes from its definition: "Inspect: The process of examining readily accessible
  // systems and components by (1) applying this Standard, and (2) operating normal operating controls, and (3) opening
  // readily openable access panels."
  // ASHI 2027 (effective January 1, 2027; owner approved the mapping 2026-12-10: "Approve 2027 mapping … just do now. It
  // won't be live to paying customers before 2027"). Quotes from ASHI-SOP-Effective-01-01-2027.pdf, verbatim.
  ashi_sop: [
    { items: HEATING, answer: 'required', ref: '9.1.B.1', quote: 'permanently installed heating and cooling systems.', basis: 'definition' },
    { items: COOLING, answer: 'required', ref: '9.1.B.1', quote: 'permanently installed heating and cooling systems.', basis: 'definition' },
    { items: ['plumb_sinks', 'plumb_tubshower'], answer: 'required', ref: '7.1.A.1', quote: 'interior water service and predominant distribution systems including fixtures and faucets.', basis: 'definition' },
    { items: ['plumb_toilets'], answer: 'required', ref: '7.1.A.2', quote: 'predominant interior drain, waste and vent systems including fixtures.', basis: 'definition' },
    { items: ['elec_grounding', 'elec_receptacles', 'int_lighting'], answer: 'required', ref: '8.1.A.8', quote: 'a representative number of installed lighting fixtures, switches and receptacles, ground fault circuit interrupters (GFCIs) and arc fault circuit interrupters (AFCIs) when possible.', basis: 'definition' },
    { items: ['int_doors', 'int_windows'], answer: 'required', ref: '10.1.B.1', quote: 'a representative number of doors and windows.', basis: 'definition' },
    { items: ['gar_door', 'gar_opener'], answer: 'required', ref: '14.1.B.2', quote: 'garage vehicle doors including automatic door openers and entrapment protection mechanisms, excluding remote control devices.', basis: 'definition' },
    { items: ['kit_range', 'kit_oven', 'kit_microwave', 'kit_dishwasher', 'kit_disposal'], answer: 'required', ref: '10.1.B.2', quote: 'permanently installed household appliances (i.e. ovens, ranges, surface cooking appliances, microwave ovens, dishwashing machines and food waste disposers) by using normal operating controls to activate the primary function.', basis: 'stated' },
    { items: WOOD_FIRE, answer: 'starts_not_operated', ref: '15.2.D.7', quote: 'ignite or extinguish fires, pilot lights, burners, and other open flames that require manual ignition.', basis: 'stated', reason: NOT_TESTED },
  ],
};

type Node = { id: string; label?: string; kind?: string; pointsTo?: unknown; operate?: unknown; children?: readonly Node[] };
const baseOf = (id: string) => String(id).replace(/~i\d+$/, '');

/** One proposed change per item: its Operated section with every picked standard's starting answer merged in, keeping
 *  what the company already set (on, proof photo, checklist, its own reasons). An item already holding this standard's
 *  current version is left alone; an older version is proposed again (the standard changed). `who` = the person
 *  reviewing, recorded as `acceptedBy` on the entries they accept. */
/** THE LIBRARY IN THE DATABASE (owner 2026-12-10, "Go with database"; #178 operate_library_versions): the published version
 *  of each standard, as the website loads it. Absent (or a standard missing from it) → this file's copy. */
export type OperateLibrary = { docs: Record<string, StandardDoc>; answers: Record<string, readonly StartingEntry[]> };
export function startingOperateOps(tree: { systems: readonly Node[] }, standards: readonly string[], who: string, nowIso: string,
  library?: OperateLibrary | null):
  Array<{ op: { op: 'setNodeField'; nodeId: string; field: 'operate'; value: OperateDef }; rationale: string; nodeId: string; label: string }> {
  const DOCS: Record<string, StandardDoc> = { ...STANDARD_DOCS, ...(library?.docs ?? {}) };
  const ANSWERS: Record<string, readonly StartingEntry[]> = { ...STARTING_ANSWERS, ...(library?.answers ?? {}) };
  const picked = standards.filter(s => ANSWERS[s] && DOCS[s]);
  if (!picked.length) return [];
  const out: ReturnType<typeof startingOperateOps> = [];
  const walk = (n: Node) => {
    if (n.kind === 'component' && !n.pointsTo) {
      const base = baseOf(n.id);
      const cur = (n.operate && typeof n.operate === 'object' ? n.operate : {}) as OperateDef;
      const required: OperateRequirement[] = [...(cur.required ?? [])];
      let startsReason: string | null = null;
      const reasons = new Set<string>(cur.reasons ?? []);
      const why: string[] = [];
      let changed = false;
      for (const std of picked) {
        const doc = DOCS[std];
        for (const e of ANSWERS[std]) {
          if (!e.items.includes(base)) continue;
          const tag = `${doc.label} ${e.ref}${e.basis === 'definition' ? ' (its definition of "inspect")' : ''}: "${e.quote}"`;
          if (e.answer === 'required') {
            const have = required.findIndex(r => r.standard === std);
            if (have >= 0 && required[have].version === doc.version) continue;
            const entry: OperateRequirement = { standard: std, version: doc.version, ref: e.ref, quote: e.quote, acceptedBy: who, acceptedAt: nowIso };
            if (have >= 0) required[have] = entry; else required.push(entry);
            for (const r of e.addReasons ?? []) reasons.add(r);
            why.push(`Required by ${tag}`);
            changed = true;
          } else if (!cur.startsAs && e.reason) {
            startsReason = e.reason;
            why.push(`Starts Not operated — ${tag}`);
            changed = true;
          }
        }
      }
      if (changed) {
        const value: OperateDef = { ...cur };
        if (required.length) { value.required = required; delete value.on; }
        // A standard that requires it wins over one that excludes it: required items start unanswered.
        if (startsReason && !required.length) { value.on = true; value.startsAs = 'not_operated'; value.startsReason = startsReason; }
        if (reasons.size) value.reasons = [...new Set([...DEFAULT_NOT_OPERATED_REASONS, ...reasons])];
        out.push({ op: { op: 'setNodeField', nodeId: n.id, field: 'operate', value }, rationale: why.join(' · '), nodeId: n.id, label: String(n.label ?? n.id) });
      }
    }
    (n.children ?? []).forEach(walk);
  };
  tree.systems.forEach(walk);
  return out;
}
