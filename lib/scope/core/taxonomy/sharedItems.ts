// ─── sharedItems — one record per shared item, and where it is shown (owner 2026-12-12) ───────────────────────────────
//
// Owner: "Counters should be a parent item in interior and a 'shown in' item in kitchen or bathroom. This allows inspectors
// to inspect by systems or by rooms with one layout." → mockup DRobhXsxtohdQB2VS3Pt32, then "Yes every shared item should
// work this way. Including ones the companies add to be shown in other systems or rooms."
//
// Every link (`pointsTo`) is the target's one record. This index says, for a row: on its own system's page, the other
// sections that show it ("Shown in Kitchen · Bathroom"); on any other page, the system it belongs to ("From Interior").
// Pure, NO IMPORTS.

type Node = { id: string; label?: string; space?: boolean; pointsTo?: { nodeId?: string } | null; children?: Node[] };

const base = (id: string): string => String(id ?? '').split('~')[0];
/** "KITCHEN" → "Kitchen"; a label already in mixed case is kept. */
export const sectionWords = (label: string | undefined, fallback = ''): string => {
  const l = String(label ?? fallback).trim();
  if (!l || l !== l.toUpperCase()) return l;
  return l.toLowerCase().replace(/(^|[\s/&(-])([a-z])/g, (_m, a, b) => a + b.toUpperCase());
};

export interface SharedIndex {
  /** item base id → the labels of the sections that show it by a link, in template order, once each. */
  shownIn: Map<string, string[]>;
  /** item base id → its own (non-link) section's id and label. */
  owner: Map<string, { sysId: string; label: string }>;
  /** any node id (sections included) → the top-level section it sits in. */
  topOf: Map<string, string>;
}

export function sharedIndex(systems: readonly Node[] | null | undefined): SharedIndex {
  const shownIn = new Map<string, string[]>(), owner = new Map<string, { sysId: string; label: string }>(), topOf = new Map<string, string>();
  for (const sys of systems ?? []) {
    const label = sectionWords(sys.label, sys.id);
    const walk = (n: Node) => {
      topOf.set(n.id, sys.id);
      if (n.pointsTo?.nodeId) {
        const t = base(n.pointsTo.nodeId);
        const list = shownIn.get(t) ?? [];
        if (!list.includes(label)) list.push(label);
        shownIn.set(t, list);
        return;
      }
      if (!(n.children ?? []).length && n !== sys && !owner.has(base(n.id))) owner.set(base(n.id), { sysId: sys.id, label });
      (n.children ?? []).forEach(walk);
    };
    walk(sys);
  }
  return { shownIn, owner, topOf };
}

/** The line under a row: "From Interior" on a page that shows another section's item, "Shown in Kitchen · Bathroom" on
 *  the item's own page when other sections show it, else null. `pageId` is the page's section (or any node in it). */
export function sharedLine(ix: SharedIndex | null | undefined, rowId: string, pageId: string | null | undefined): string | null {
  if (!ix || !rowId) return null;
  const b = base(rowId);
  const own = ix.owner.get(b);
  const page = pageId ? (ix.topOf.get(pageId) ?? ix.topOf.get(base(pageId)) ?? pageId) : null;
  if (own && page && base(page) !== base(own.sysId) && page !== own.sysId) return `From ${own.label}`;
  const where = (ix.shownIn.get(b) ?? []).filter(l => !own || l !== own.label);
  return where.length ? `Shown in ${where.join(' · ')}` : null;
}

/** Does `nodeId` carry a finding that isn't rejected? A finding from any room files to the item's one record, and while it
 *  stands the item can't be OK (owner 2026-12-12). */
export const standingFindingOn = (findings: readonly any[], nodeId: string): boolean =>
  findings.some(a => a && a.nodeId === nodeId && a.status !== 'rejected');

// The index for the inspection open now — set by Scope when its template changes, read by every checklist row.
let current: SharedIndex | null = null;
export const setSharedIndex = (ix: SharedIndex | null): void => { current = ix; };
export const getSharedIndex = (): SharedIndex | null => current;
