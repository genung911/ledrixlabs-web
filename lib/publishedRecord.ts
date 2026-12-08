// ─── publishedRecord — what the homeowner's web record may carry, and where it comes from (2026-10-24) ────────
//
// Report-integrity remediation, Phase 0 (docs/architecture/INSPECTION_PROGRAM_FOUNDATION_AUDIT.md §5, §7).
//
// 1. AN ALLOW-LIST, NEVER A SPREAD. ShareService used to publish each confirmed finding as `{ ...a, … }`, so every
//    field the device holds — inspector notes, the raw dictation transcript, the unprinted second concern, AI
//    confidence and the AI's original wording — went into `home_records.anomalies`, and /api/share/[token] handed it
//    to anyone holding the link. Only the fields below leave the device, and the website filters through this SAME
//    module (a byte-identical copy, ledrixlabs-web lib/publishedRecord.ts) before it answers, so a row published
//    before this rule is cleaned at the server boundary too.
//    The lists are exactly what the homeowner portal renders (its own `Anomaly` / `Spec` types,
//    ledrixlabs-web app/share/[id]/page.tsx, plus `issue`, which lib/homeownerRecommendation.ts reads). Nothing the
//    homeowner sees today is removed; adding a field here is a disclosure decision, not a convenience.
// 2. THE PUBLISHED RECORD IS THE FROZEN RECORD. The published PDF and web report are rendered from the frozen record
//    (frozenReportsStore); the findings and specs beside them were the screen's LIVE state, so an edit after
//    finalizing changed the homeowner's dashboard and left the sealed report as it was. `publishedSource` decides
//    the source for every publish: the frozen record when one exists; a refusal when the inspection is finalized
//    without one; live state only for a draft that was never frozen.
//
// IMPORT-FREE, so verify:published-record executes this file as shipped, and the website runs it unchanged.

/** Finding fields a homeowner may see. Everything else on the device row stays on the device. */
export const PUBLISHED_FINDING_FIELDS = [
  'id', 'issueTitle', 'issue', 'observationBullets', 'description', 'severity', 'isSafety',
  'unit', 'component', 'location', 'room', 'structureId',
  'recommendation', 'prosToCall', 'imageUri',
  // The section the PDF prints the finding under, decided on the phone (findingGroups.reportSystemOf) — the website has
  // no template, so a company's Move to… and its own sections reach the share page only this way (owner 2026-11-06).
  'reportSystem', 'reportSystemLabel',
  // …and the component heading it prints under (Carpet → FLOORS, owner 2026-11-21).
  'reportComponent',
] as const;

/** Spec fields a homeowner may see. Both spellings of the manual fields, as the device and the server use them. */
export const PUBLISHED_SPEC_FIELDS = [
  'category', 'material', 'status', 'system', 'room', 'structureId', 'instanceLabel', 'attributes',
  'manual_url', 'manual_verified_at', 'manual_maintenance', 'manualUrl', 'manualVerifiedAt', 'manualMaintenance',
] as const;

type Row = Record<string, unknown>;

function pick(row: unknown, fields: readonly string[]): Row | null {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const out: Row = {};
  for (const f of fields) {
    const v = (row as Row)[f];
    if (v !== undefined) out[f] = v;
  }
  return out;
}

/** One finding as the homeowner record may carry it. */
/** Bullets that no longer read as the description are stale — it was changed somewhere the bullets never saw (the
 *  website, 2026-11-24) — so the description wins. Same rule as findingText.currentBullets, inline here (this file stays import-free). */
function withoutStaleBullets<T>(a: T): T {
  const r = a as any;
  if (!r || !Array.isArray(r.observationBullets) || !r.observationBullets.length) return a;
  const d = typeof r.description === 'string' ? r.description.replace(/\s+/g, ' ').trim() : '';
  if (!d) return a;
  const joined = r.observationBullets.filter((b: unknown) => typeof b === 'string').map((b: string) => b.trim()).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  if (joined === d) return a;
  const { observationBullets: _stale, ...rest } = r;
  return rest as T;
}
export function toPublishedFinding(row: unknown): Row | null { return pick(withoutStaleBullets(row), PUBLISHED_FINDING_FIELDS); }

/** One spec as the homeowner record may carry it. */
export function toPublishedSpec(row: unknown): Row | null { return pick(row, PUBLISHED_SPEC_FIELDS); }

/** A whole published list, filtered — what the server answers with whatever is stored. */
export function publishedFindings(rows: unknown): Row[] {
  return Array.isArray(rows) ? rows.map(toPublishedFinding).filter((r): r is Row => !!r) : [];
}
export function publishedSpecs(rows: unknown): Row[] {
  return Array.isArray(rows) ? rows.map(toPublishedSpec).filter((r): r is Row => !!r) : [];
}

/** THE FOUNDATION (owner 2026-12-08, "Yes on all 4"): the inspector's own answer to the main building's
 *  `found_type::type` ("Crawlspace", "Basement, Crawlspace"), from the spec values the report printed — the main
 *  building's key is the unscoped one. Nothing answered → null. Published as home_records.foundation (#176). */
export function foundationOf(values: Record<string, unknown> | null | undefined): string | null {
  const e = (values ?? {})['found_type::type'] as { value?: unknown } | string | undefined;
  const v = String((typeof e === 'string' ? e : e?.value) ?? '').trim();
  return v ? v.slice(0, 120) : null;
}

/** EVERYTHING THE REPORT ANSWERED (owner 2026-12-08: "The report sends information and all that should transfer over to
 *  the home"; mockup DHbKUevM991t2XCFxDkoaV, "Mockups approved"). Published as home_records.report_details (#177):
 *  · answers — each confirmed Details answer of the main building ("Countertops: Quartz", "Water Heater — Location:
 *    Garage"), with the report section it sits in; a bare "OK" or a limitation is not an answer;
 *  · checked — each condition the inspector marked Satisfactory and nothing else ("Bonding & Grounding").
 *  Labels and values only, as the report printed them; nothing about the inspector or the job. */
export type ReportAnswer = { key: string; section: string | null; label: string; value: string };
export type ReportChecked = { key: string; section: string | null; label: string };
export type ReportDetails = { v: 1; answers: ReportAnswer[]; checked: ReportChecked[] };
const cut = (x: unknown, n: number) => String(x ?? '').trim().slice(0, n);
export function reportDetailsOf(specs: Record<string, unknown> | null | undefined, conditions: Record<string, unknown> | null | undefined,
                                sectionOf: (nodeId: string) => string | null): ReportDetails | null {
  const main = (k: string) => !k.startsWith('struct:');
  const answers: ReportAnswer[] = [];
  for (const [k, e] of Object.entries(specs ?? {})) {
    if (!main(k)) continue;
    const raw = typeof e === 'string' ? e : (e as { value?: unknown } | null)?.value;
    const value = cut(raw, 200);
    if (!value || value === 'OK' || /\(Limitation\)$/.test(value)) continue;
    const label = cut(typeof e === 'object' && e ? (e as { label?: unknown }).label : '', 120) || k;
    answers.push({ key: k, section: sectionOf(k.split('::')[0]), label, value });
  }
  const checked: ReportChecked[] = [];
  for (const [k, e] of Object.entries(conditions ?? {})) {
    if (!main(k)) continue;
    const vals = Array.isArray((e as { values?: unknown } | null)?.values) ? (e as { values: unknown[] }).values : [];
    if (!vals.length || !vals.every(v => v === 'OK')) continue;
    checked.push({ key: k, section: sectionOf(k.split('::')[0]), label: cut((e as { label?: unknown }).label, 120) || k });
  }
  if (!answers.length && !checked.length) return null;
  return { v: 1, answers: answers.slice(0, 400), checked: checked.slice(0, 400) };
}

/** Header fields a frozen record may supply in place of the screen's (the sealed report's own header). */
export const PUBLISHED_HEADER_FIELDS = [
  'address', 'city', 'state', 'zip', 'yearBuilt', 'sqft', 'beds', 'baths', 'garage', 'date', 'inspectionType',
] as const;

export type PublishedSource =
  | { ok: true; from: 'frozen' | 'live'; findings: unknown[]; specs: unknown[]; header: Row }
  | { ok: false; reason: 'finalized_without_record' };

/** Where a publish takes its findings, specs and header from.
 *  · a frozen record exists      → its findings, its spec inventory, its inspection header — what the published
 *                                  PDF and web report were rendered from;
 *  · finalized, no frozen record → refused: there is nothing authoritative to publish, and live state is not it;
 *  · otherwise (a draft)         → the screen's live state, as before. */
export function publishedSource(x: {
  frozenInputs: Row | null | undefined;
  finalized: boolean;
  live: { findings: unknown[]; specs: unknown[]; header: Row };
}): PublishedSource {
  const fz = x.frozenInputs;
  if (fz && Array.isArray(fz.findings)) {
    const insp = (fz.inspection && typeof fz.inspection === 'object') ? fz.inspection as Row : {};
    const header: Row = { ...x.live.header };
    for (const f of PUBLISHED_HEADER_FIELDS) if (insp[f] !== undefined && insp[f] !== null) header[f] = insp[f];
    return {
      ok: true, from: 'frozen',
      findings: fz.findings as unknown[],
      specs: Array.isArray(fz.specInventory) ? fz.specInventory as unknown[] : [],
      header,
    };
  }
  if (x.finalized) return { ok: false, reason: 'finalized_without_record' };
  return { ok: true, from: 'live', findings: x.live.findings, specs: x.live.specs, header: x.live.header };
}
