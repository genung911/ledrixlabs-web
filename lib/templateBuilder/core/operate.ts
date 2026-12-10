// ─── operate — OPERATED, its own section on an item (owner 2026-12-10, mockup EBFUwodFDB9AbxuY1mzQXs#artboard-Operated,
//     "Approve") ─────────────────────────────────────────────────────────────────────────────────────────────────────
// Four answers per item: Seen (any photo) · OPERATED · Details · Condition. Operated says whether the inspector ran it
// (faucets, toilets, the furnace), separate from Satisfactory; a limitation ("Not operated: water off") sits IN it and
// prints there. This file is the FORMAT (step 1 of the build): what a company template stores on an item, what one job
// records, and the pure rules both read. Nothing here reads a store.
//
//   • REQUIRED comes from a STANDARD the company picked in the template builder (State · Association · Your company).
//     Each entry is ACCEPTED by a person (HITL, owner 2026-12-10: "Do we have a HITL in there so someone can look through
//     what Ledrix is suggesting and approve it?") and carries the standard's version, section and quote — never written
//     by Ledrix alone. A required item must be stated: Operated, or Not operated with a reason (Must fix at send).
//   • A company may switch operating ON for an item no standard requires (pellet stove, refrigerator), start an item as
//     Not operated (wood-burning fireplace: not tested by home inspectors — the inspector may still test it), require a
//     proof photo (Worth a look when missing, never a block), give it a CHECKLIST for partial tests (refrigerator:
//     Temperature checked · Water / ice tested), and name its Not-operated reasons.
//
// The website's template builder runs this file as a byte-identical copy (scripts/web-preview-sync.json).
// PURE. No imports.

/** One standard's requirement that this item be operated, as a person accepted it into the template. */
export type OperateRequirement = {
  /** The standard's id as the builder names it: 'internachi_sop' · 'ashi_sop' · 'state_sop:ID' · a company's own. */
  standard: string;
  /** The document version it was read from ("2024-06"), so a later version can be compared. */
  version: string;
  /** Section reference ("3.6.II.A"). */
  ref: string;
  /** The standard's own words — what the requirement stands on. */
  quote: string;
  /** Who accepted it into this template, and when (ISO). */
  acceptedBy: string;
  acceptedAt: string;
};

/** What a company template stores on an item (`TemplateNode.operate`). Absent = the item has no Operated section. */
export type OperateDef = {
  /** Standards that require it (accepted entries). Present and non-empty = REQUIRED: the section can't be switched off. */
  required?: OperateRequirement[];
  /** Operating switched on by the company for an item no standard requires. */
  on?: boolean;
  /** How a new job starts the section. 'not_operated' needs `startsReason` (fireplace: "Not tested by home inspectors"). */
  startsAs?: 'unanswered' | 'not_operated';
  startsReason?: string;
  /** The company requires a photo as proof. Missing = Worth a look, never a block. */
  proofPhoto?: boolean;
  /** A checklist for partial tests. Absent = one "Operated" answer. */
  steps?: string[];
  /** The Not-operated reasons offered. Absent = DEFAULT_NOT_OPERATED_REASONS. */
  reasons?: string[];
};

export const DEFAULT_NOT_OPERATED_REASONS: readonly string[] = [
  'Utilities off', 'Occupied / in use', 'Access blocked by stored items', 'Unsafe to operate', 'Not tested by home inspectors',
];
const MAX_STEPS = 12, MAX_REASONS = 20, MAX_TEXT = 300, MAX_QUOTE = 2000;

/** The section on one job's item, as the inspector answered it (step 3 stores it). */
export type OperatedAnswer = {
  state: 'operated' | 'not_operated';
  /** With steps: which were done (step text → true). A step not done prints as Not operated with its own line. */
  steps?: Record<string, boolean>;
  /** Not operated (or a step not done): the reason picked or typed. */
  reason?: string;
  /** Photos kept as proof (evidence ids) — the inspector's, or Ledrix's "saw it running" once used. */
  proof?: string[];
  /** Who answered: always a person; `fromLedrix` when they took Ledrix's suggestion. */
  by: string;
  at: string;
  fromLedrix?: true;
};

// ── the item's effective section ─────────────────────────────────────────────────────────────────────────────────
export type OperateSection = {
  /** The item shows an Operated section. */
  asked: boolean;
  /** A standard requires it: unstated at send = Must fix. */
  required: boolean;
  /** The standards that require it, for "Required · InterNACHI". */
  requiredBy: string[];
  startsAs: 'unanswered' | 'not_operated';
  startsReason: string | null;
  proofPhoto: boolean;
  steps: string[];
  reasons: string[];
};
const clean = (xs: unknown): string[] =>
  Array.isArray(xs) ? [...new Set(xs.filter((x): x is string => typeof x === 'string').map(x => x.trim()).filter(Boolean))] : [];

/** What the item's Operated section is. Lenient: a malformed definition reads as "no section" rather than throwing. */
export function operateOf(node: { operate?: unknown } | null | undefined): OperateSection {
  const d = (node?.operate && typeof node.operate === 'object' && !Array.isArray(node.operate) ? node.operate : {}) as OperateDef;
  const requiredBy = clean((Array.isArray(d.required) ? d.required : []).map(r => r?.standard));
  const required = requiredBy.length > 0;
  const startsReason = d.startsAs === 'not_operated' && typeof d.startsReason === 'string' && d.startsReason.trim() ? d.startsReason.trim() : null;
  const reasons = clean(d.reasons);
  return {
    asked: required || d.on === true,
    required, requiredBy,
    startsAs: startsReason ? 'not_operated' : 'unanswered',
    startsReason,
    proofPhoto: d.proofPhoto === true,
    steps: clean(d.steps),
    reasons: reasons.length ? reasons : [...DEFAULT_NOT_OPERATED_REASONS],
  };
}

/** Where one job's item stands. `answer` null with a 'not_operated' start = Not operated by the company's default. */
export type OperatedStatus = 'not_asked' | 'unstated' | 'operated' | 'partial' | 'not_operated';
export function operatedStatus(sec: OperateSection, answer: OperatedAnswer | null | undefined): OperatedStatus {
  if (!sec.asked) return 'not_asked';
  if (!answer) return sec.startsAs === 'not_operated' ? 'not_operated' : 'unstated';
  if (answer.state === 'not_operated') return 'not_operated';
  if (sec.steps.length) {
    const done = sec.steps.filter(s => answer.steps?.[s] === true).length;
    if (done === 0) return 'unstated';
    return done === sec.steps.length ? 'operated' : 'partial';
  }
  return 'operated';
}
/** At send: Must fix when a REQUIRED item is unstated (owner 2026-12-10, answer 1). A company default start counts. */
export const operatedMustFix = (sec: OperateSection, answer: OperatedAnswer | null | undefined): boolean =>
  sec.required && operatedStatus(sec, answer) === 'unstated';
/** At send: Worth a look when the company wants a proof photo and an Operated answer has none (answer 2). */
export const operatedNeedsProof = (sec: OperateSection, answer: OperatedAnswer | null | undefined): boolean => {
  const st = operatedStatus(sec, answer);
  return sec.proofPhoto && (st === 'operated' || st === 'partial') && !(answer?.proof ?? []).length;
};

// ── validation (the builder's setNodeField check, and templateValidate) ──────────────────────────────────────────
const isText = (v: unknown, max = MAX_TEXT) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const textList = (v: unknown, max: number): string | null => {
  if (!Array.isArray(v)) return 'must be a list';
  if (v.length > max) return `at most ${max}`;
  if (!v.every(x => isText(x))) return 'each must be non-empty text';
  if (new Set(v.map(x => String(x).trim().toLowerCase())).size !== v.length) return 'no two may be the same';
  return null;
};
/** null when `v` is a valid OperateDef; otherwise what is wrong, in words. */
export function checkOperate(v: unknown): string | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return 'must be an object';
  const o = v as Record<string, unknown>;
  const allowed = ['required', 'on', 'startsAs', 'startsReason', 'proofPhoto', 'steps', 'reasons'];
  const extra = Object.keys(o).find(k => !allowed.includes(k));
  if (extra) return `"${extra}" is not an Operated setting`;
  if (o.required !== undefined) {
    if (!Array.isArray(o.required)) return 'required must be a list';
    for (const r of o.required as unknown[]) {
      if (!r || typeof r !== 'object' || Array.isArray(r)) return 'each requirement must be an object';
      const q = r as Record<string, unknown>;
      const rk = Object.keys(q).find(k => !['standard', 'version', 'ref', 'quote', 'acceptedBy', 'acceptedAt'].includes(k));
      if (rk) return `"${rk}" is not part of a requirement`;
      // HITL: every requirement names its standard, version, section, quote — and the person who accepted it, when.
      if (!isText(q.standard) || !isText(q.version) || !isText(q.ref)) return 'a requirement names its standard, version and section';
      if (!isText(q.quote, MAX_QUOTE)) return 'a requirement quotes the standard';
      if (!isText(q.acceptedBy) || typeof q.acceptedAt !== 'string' || Number.isNaN(Date.parse(q.acceptedAt))) return 'a requirement records who accepted it, and when';
    }
    const ids = (o.required as Record<string, unknown>[]).map(r => String(r.standard));
    if (new Set(ids).size !== ids.length) return 'a standard is listed twice';
  }
  if (o.on !== undefined && typeof o.on !== 'boolean') return 'on must be true or false';
  if (o.on === false && Array.isArray(o.required) && o.required.length) return 'a required item can\'t be switched off';
  if (o.startsAs !== undefined && o.startsAs !== 'unanswered' && o.startsAs !== 'not_operated') return 'startsAs must be unanswered or not_operated';
  if (o.startsAs === 'not_operated' && !isText(o.startsReason)) return 'starting as Not operated needs a reason';
  if (o.startsReason !== undefined && !isText(o.startsReason)) return 'startsReason must be non-empty text';
  if (o.proofPhoto !== undefined && typeof o.proofPhoto !== 'boolean') return 'proofPhoto must be true or false';
  if (o.steps !== undefined) { const e = textList(o.steps, MAX_STEPS); if (e) return `steps: ${e}`; }
  if (o.reasons !== undefined) { const e = textList(o.reasons, MAX_REASONS); if (e) return `reasons: ${e}`; }
  return null;
}

// ── one job's answer, as stored (build step 3) ───────────────────────────────────────────────────────────────────
/** Where the answer lives: the item's own spec entry under this attribute id (beside Method's `__method`), so it syncs,
 *  conflicts and is read exactly like every other answer on the item. The value is this JSON, versioned (`v`). */
export const OPERATED_ATTR_ID = '__operated';
export function encodeOperated(a: OperatedAnswer): string { return JSON.stringify({ v: 1, ...a }); }
/** The stored answer, or null when absent or unreadable (an unreadable entry reads as unstated, never as Operated). */
export function decodeOperated(raw: string | null | undefined): OperatedAnswer | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const o = JSON.parse(raw);
    if (!o || o.v !== 1 || (o.state !== 'operated' && o.state !== 'not_operated') || typeof o.by !== 'string' || typeof o.at !== 'string') return null;
    const { v: _v, ...a } = o;
    return a as OperatedAnswer;
  } catch { return null; }
}

/** How a standard reads on the item ("Required · InterNACHI"). */
export function standardLabel(id: string): string {
  if (id === 'internachi_sop') return 'InterNACHI';
  if (id === 'ashi_sop') return 'ASHI';
  if (id.startsWith('state_sop:')) return `${id.slice(10)} standard`;
  return 'Your company';
}

// ── at send: what a job still owes (the gates read this; pure, injected like owedFacts) ─────────────────────────
type OpNode = { id: string; label: string; kind?: string; pointsTo?: unknown; operate?: unknown; children?: readonly OpNode[] };
export type OperatedOwed = { nodeId: string; label: string; systemLabel: string; owes: 'statement' | 'proof' };
/** Required items not stated (Must fix) and Operated answers missing a required proof photo (Worth a look). An item owes
 *  only when it applies to this job AND somebody has been to it — the facts gate's rule (a template lists what COULD be
 *  there; a Boiler row on a furnace house owes nothing). A room's link never owes: its item does. */
export function owedOperated(systems: readonly OpNode[], q: {
  isApplicable: (nodeId: string) => boolean;
  encountered: (nodeId: string) => boolean;
  answerOf: (node: OpNode) => OperatedAnswer | null;
}): OperatedOwed[] {
  const out: OperatedOwed[] = [];
  for (const sys of systems) {
    const walk = (n: OpNode) => {
      if (n.kind === 'component' && !n.pointsTo) {
        const sec = operateOf(n);
        if (sec.asked && q.isApplicable(n.id) && q.encountered(n.id)) {
          const a = q.answerOf(n);
          if (operatedMustFix(sec, a)) out.push({ nodeId: n.id, label: n.label, systemLabel: sys.label, owes: 'statement' });
          else if (operatedNeedsProof(sec, a)) out.push({ nodeId: n.id, label: n.label, systemLabel: sys.label, owes: 'proof' });
        }
      }
      (n.children ?? []).forEach(walk);
    };
    walk(sys);
  }
  return out;
}
