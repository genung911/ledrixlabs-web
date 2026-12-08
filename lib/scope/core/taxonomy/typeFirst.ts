// ─── typeFirst — a group asks the question its own items wait on (w16, owner 2026-11-24) ─────────────────────────
//
// "On those items like Exterior Doors that require a material answer, how should this be set up?" → mockup
// DWLzJ3J7vSGRSsjntYaXqV → "Approve the rule for all". A group whose items appear only once one of ITS OWN questions is
// answered (Fiberglass Doors waits on Door Material; Vinyl Siding on Siding Material; the mast and drop on Service
// Entrance) shows that question as its first row, and its tile says so until it is answered. One rule, read from the
// rules the inspection runs (the frozen rule set, else the pack) — never a list of groups — so a company's own group
// set up the same way gets it too.
//
// PURE, no imports: verify-type-first executes it.

export type TypeFirstNode = { id: string; label?: string; kind?: string; children?: TypeFirstNode[];
  attributes?: { id: string; label?: string; values?: unknown[] }[] };
export type TypeFirstRules = (baseId: string) => { requires?: unknown } | null | undefined;

/** A node's base id: an instance (`~i2`) and a room copy's suffix never change what it is. */
const baseOf = (id: string): string => String(id).split('~')[0];

/** Every spec node id a `requires` names (its predicates, and their `orSpec` alternatives), as base ids. */
export function namedSpecIds(requires: unknown): string[] {
  const out: string[] = [];
  const visit = (p: unknown) => {
    if (!p || typeof p !== 'object') return;
    const r = p as { specNodeId?: unknown; orSpec?: unknown };
    if (typeof r.specNodeId === 'string' && r.specNodeId) out.push(r.specNodeId.split('::')[0]);
    if (Array.isArray(r.orSpec)) r.orSpec.forEach(visit);
  };
  if (Array.isArray(requires)) requires.forEach(visit); else visit(requires);
  return out;
}

export type GroupTypeQuestion = { node: TypeFirstNode; attrId: string; gated: number };

/** The group's type questions, in the group's order: a leaf with authored choices that at least one OTHER leaf of the
 *  same group waits on. `gated` counts those leaves (the row's name depends on it). */
export function groupTypeQuestions(group: TypeFirstNode | null | undefined, rules: TypeFirstRules): GroupTypeQuestion[] {
  const leaves = (group?.children ?? []).filter(c => !(c.children ?? []).length);
  const askable = leaves.filter(q => (q.attributes ?? []).some(a => Array.isArray(a.values) && a.values.length > 0));
  const out: GroupTypeQuestion[] = [];
  for (const q of askable) {
    const qb = baseOf(q.id);
    const gated = leaves.filter(o => o.id !== q.id && namedSpecIds(rules(baseOf(o.id))?.requires).includes(qb)).length;
    if (!gated) continue;
    const attr = (q.attributes ?? []).find(a => Array.isArray(a.values) && a.values.length > 0)!;
    out.push({ node: q, attrId: attr.id, gated });
  }
  return out;
}

/** The row's name. A question that picks between many items is a list of TYPES ("Door Material" → "Door types",
 *  "Floors" → "Floor types"); one that decides a few follow-ups keeps its own name ("Service Entrance"). */
export const TYPES_AT = 4;
export function typeQuestionLabel(label: string, gated: number): string {
  const own = String(label ?? '').trim();
  if (gated < TYPES_AT) return own;
  let noun = own.replace(/\s+(material|materials|type|types)$/i, '').trim();
  if (/[^s]s$/i.test(noun)) noun = noun.slice(0, -1);
  return `${noun} types`;
}
