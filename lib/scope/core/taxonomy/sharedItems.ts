// ─── sharedItems — one record per shared item, and where it is shown (owner 2026-12-12) ───────────────────────────────
//
// Owner: "Counters should be a parent item in interior and a 'shown in' item in kitchen or bathroom. This allows inspectors
// to inspect by systems or by rooms with one layout." → mockup DRobhXsxtohdQB2VS3Pt32, then "Yes every shared item should
// work this way. Including ones the companies add to be shown in other systems or rooms."
//
// Every link (`pointsTo`) is the target's one record. This index says, for a row: on its own system's page, the other
// sections that show it ("Shown in Kitchen · Bathroom"); on any other page, the system it belongs to ("From Interior").
//
// ── EACH ROOM'S OWN ANSWER, ONE CONDITION (owner 2026-12-15, mockup FyLoGGrTabjADuDnA6HpYQ, "Approved") ──
// "The parent is interior for these ventilation fans. But each area needs its own… if there's no issues ever brought up,
// then it's just ventilation fans are satisfactory. But if we have an issue in one of those… it makes it not
// satisfactory." An item ROOMS show — two or more rooms (a space's links, each room instance counted) — keeps ONE
// condition (OK / finding / limitation on the item's own id, the 12-12 rule), but its DETAILS (type, material) are each
// room's own: stored under the room's LINK id, never shown in another room. `roomAnswerNode` is that room's answer node:
// the item's fields under the link's id, `recordOf` naming the item. An item one room shows (the Kitchen's appliances,
// the Laundry's hookups, the Garage's walls) stays one record, details included.
//
// ── ROOMS ARE A FILTER, NOT THE TRUTH (owner 2026-12-21, fifteenth, "Go") ── a room still OWNS its items (its links and its
// own answer nodes: where each item is — the floor plan places the room from them), but nothing on a room is required: the
// item's own answer, asked once for the house on its system page, is the answer of record (houseSeedFromRooms, asRoomDetail).
// Pure, NO IMPORTS.

type Node = { id: string; label?: string; space?: boolean; pointsTo?: { nodeId?: string } | null; children?: Node[]; recordOf?: string };

/** A room's link to a shared item: where that room's own answer is kept (`linkId`). */
/** `targetId` is the item's id as the link names it (an instance keeps its suffix). */
export interface RoomLink { linkId: string; spaceId: string; room: string; targetId: string }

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
  /** item base id → the ROOMS (space sections) that link it, in template order: each room's own answer lives at `linkId`. */
  roomLinks: Map<string, RoomLink[]>;
  /** a room link's id → its RoomLink. */
  byLink: Map<string, RoomLink>;
  /** item base id → the sections that are NOT rooms that link it (Exterior's GFCI): the item's own answer is shown there. */
  outside: Map<string, string[]>;
  /** The rooms (space sections), by id. */
  rooms?: Set<string>;
}

export function sharedIndex(systems: readonly Node[] | null | undefined): SharedIndex {
  const shownIn = new Map<string, string[]>(), owner = new Map<string, { sysId: string; label: string }>(), topOf = new Map<string, string>();
  const roomLinks = new Map<string, RoomLink[]>(), byLink = new Map<string, RoomLink>(), outside = new Map<string, string[]>();
  const rooms = new Set<string>();
  for (const sys of systems ?? []) {
    if (sys.space === true) rooms.add(sys.id);
    const label = sectionWords(sys.label, sys.id);
    const walk = (n: Node) => {
      topOf.set(n.id, sys.id);
      if (n.pointsTo?.nodeId) {
        const t = base(n.pointsTo.nodeId);
        const list = shownIn.get(t) ?? [];
        if (!list.includes(label)) list.push(label);
        shownIn.set(t, list);
        if (sys.space === true && !(roomLinks.get(t) ?? []).some(r => r.spaceId === sys.id)) {
          const r: RoomLink = { linkId: n.id, spaceId: sys.id, room: label, targetId: String(n.pointsTo.nodeId) };
          roomLinks.set(t, [...(roomLinks.get(t) ?? []), r]);
          byLink.set(n.id, r);
        } else if (sys.space !== true && !(outside.get(t) ?? []).includes(sys.id)) outside.set(t, [...(outside.get(t) ?? []), sys.id]);
        return;
      }
      if (!(n.children ?? []).length && n !== sys && !owner.has(base(n.id))) owner.set(base(n.id), { sysId: sys.id, label });
      (n.children ?? []).forEach(walk);
    };
    walk(sys);
  }
  return { shownIn, owner, topOf, roomLinks, byLink, outside, rooms };
}

/** Does each room keep its own answer for this item? Two or more rooms show it (owner 2026-12-15). */
export function perRoomItem(ix: SharedIndex | null | undefined, itemId: string): boolean {
  return !!ix && (ix.roomLinks?.get(base(itemId))?.length ?? 0) >= 2;
}
/** The rooms that keep their own answer for this item, in template order ([] when it is one record). */
export function roomsOfItem(ix: SharedIndex | null | undefined, itemId: string): RoomLink[] {
  return perRoomItem(ix, itemId) ? [...(ix!.roomLinks.get(base(itemId)) ?? [])] : [];
}
/** On a room's page (`pageId`, the room or any node in it), the room's own link for this item — null when the page is not
 *  a room that shows it, or the item is one record. */
export function roomLinkOn(ix: SharedIndex | null | undefined, pageId: string | null | undefined, itemId: string): RoomLink | null {
  if (!ix || !pageId || !perRoomItem(ix, itemId)) return null;
  const page = ix.topOf.get(pageId) ?? pageId;
  return (ix.roomLinks.get(base(itemId)) ?? []).find(r => r.spaceId === page) ?? null;
}
/** A room link's id (or an id that is not one) → its RoomLink, when the item it shows keeps an answer per room. */
export function roomLinkById(ix: SharedIndex | null | undefined, id: string | null | undefined): RoomLink | null {
  const r = id ? ix?.byLink?.get(id) : undefined;
  return r && perRoomItem(ix, r.targetId) ? r : null;
}
/** The room's own answer node: the item's fields under the room link's id, `recordOf` naming the item — what every
 *  Details read and write in that room goes through. Never the link itself (a link owns no fields). */
export function roomAnswerNode<T extends Node>(item: T, linkId: string): T {
  const { pointsTo: _p, children: _c, ...body } = item as any;
  return { ...body, id: linkId, recordOf: base(String(item.recordOf ?? item.id)) } as T;
}

/** ── NOTHING ON A ROOM IS REQUIRED; THE ANSWER OF RECORD IS THE SYSTEM'S (owner 2026-12-21, fifteenth: "Bedrooms and other
 *  rooms should not be required. Think of rooms as a way to filter the systems in a room type inspection workflow, but not
 *  the truth. Truth is always systems." + "Rooms do still own their items" → "Go") ──
 *  Every item is asked ONCE for the house on its own system's page (Interior › Walls: every material present), and that is
 *  what is owed, sent and printed. A room's own answer (`roomAnswerNode`, above) stays — shown on the room's page as an
 *  optional detail, never owed — and so does the room link itself: it is WHERE the item is (the floor plan places the room
 *  from it). Replaces 2026-12-15 `answeredOnlyInRooms` / 2026-12-18 `roomOwedNodes` (the item's own page asking nothing and
 *  each room owing its answer) and `carryRoomOf` (an item's own answer moved into a room).
 *
 *  SEEDING THE HOUSE ANSWER FROM THE ROOMS: the house field is empty and a room holds an answer → the house takes the union
 *  of the rooms' answers (each value once, in room order). Never over an answer the house already holds (the inspector's,
 *  or Ledrix's approved), and only when the rooms' answers CHANGED since they were last seen (`roomsChanged`) — so a house
 *  answer the inspector clears stays cleared until a room is answered again. Pure. */
export function houseSeedFromRooms(houseNow: string | null | undefined, roomValues: readonly (string | null | undefined)[],
  roomsChanged: boolean): string | null {
  if (!roomsChanged || String(houseNow ?? '').trim()) return null;
  const seen = new Set<string>(), out: string[] = [];
  for (const v of roomValues) for (const x of String(v ?? '').split(',').map(t => t.trim())) {
    if (!x || x === 'Present' || /\(Limitation\)$/i.test(x) || seen.has(x.toLowerCase())) continue;
    seen.add(x.toLowerCase()); out.push(x);
  }
  return out.length ? out.join(', ') : null;
}

/** A page's question, as far as these two need it: the node it is asked on and the field. */
type AskedQ = { node: { attributes?: readonly { id: string; optional?: boolean }[] | null }; attrId?: string };
/** Is this question optional — its field marked `optional` on the node the page asks it on? Every counter of "needed" reads
 *  this (the Information card, the page count, a system tile, a cell's "needs you"): an optional question is asked, never owed. */
export function isOptionalQuestion(q: AskedQ): boolean {
  return (q.node.attributes ?? []).some(a => a?.id === q.attrId && a.optional === true);
}
/** A ROOM PAGE'S QUESTION (owner 2026-12-21, fifteenth — "Bedrooms and other rooms should not be required"): the same question,
 *  same node id and keys, with its fields marked optional — an optional detail on the room's page, never needed there. */
export function asRoomDetail<Q extends AskedQ>(q: Q): Q {
  const attrs = (q.node.attributes ?? []) as readonly { id: string; optional?: boolean }[];
  return { ...q, node: { ...q.node, attributes: attrs.map(a => ({ ...a, optional: true })) } };
}

/** ANOTHER SYSTEM'S ITEM ON THIS SYSTEM PAGE (owner 2026-12-21, Exterior listing Windows & Doors' items "From Windows &
 *  Doors": "maybe we can remove these all together" — "We can change [the system] on the camera itself"): true when the row is
 *  an item another section owns and this page only shows it. A system page lists only its own items; the item is checked
 *  and counted on its own page, and a finding seen from here is filed to its system from the camera. (Rooms are unchanged.) */
export function fromOtherSection(ix: SharedIndex | null | undefined, rowId: string, pageId: string | null | undefined): boolean {
  if (!ix || !rowId || !pageId) return false;
  const own = ix.owner.get(base(rowId));
  const page = ix.topOf.get(pageId) ?? ix.topOf.get(base(pageId)) ?? pageId;
  return !!own && base(page) !== base(own.sysId) && page !== own.sysId;
}

/** The line under a row ON A ROOM'S PAGE: "From Interior" (or the room's own optional answer), else null. `pageId` is the
 *  page's section (or any node in it).
 *  NO CROSS-LINKS ON A SYSTEM PAGE (owner 2026-12-21: "you can remove cross links on systems. Rooms stay as 'filters'"): the
 *  item's own page no longer says "Shown in Kitchen · Bathroom" — null there. A room's page is unchanged. */
export function sharedLine(ix: SharedIndex | null | undefined, rowId: string, pageId: string | null | undefined): string | null {
  if (!ix || !rowId) return null;
  const b = base(rowId);
  const own = ix.owner.get(b);
  const page = pageId ? (ix.topOf.get(pageId) ?? ix.topOf.get(base(pageId)) ?? pageId) : null;
  if (!page || !(ix.rooms?.has(page) ?? false)) return null;
  if (own && page && base(page) !== base(own.sysId) && page !== own.sysId) {
    // A ROOM'S OWN ANSWER (owner 2026-12-15): the details are this room's (optional since 2026-12-21), the condition the item's.
    const mine = (ix.roomLinks?.get(b)?.length ?? 0) >= 2 ? (ix.roomLinks.get(b) ?? []).find(r => r.spaceId === page) : undefined;
    // 2026-12-21 (fifteenth): the room's own answer is an optional detail; the house's answer is the system's.
    return mine ? `${mine.room}'s own · optional · ${own.label} answers for the house` : `From ${own.label}`;
  }
  const where = (ix.shownIn.get(b) ?? []).filter(l => !own || l !== own.label);
  return where.length ? `Shown in ${where.join(' · ')}` : null;
}

/** Does `nodeId` carry a finding that isn't rejected? A finding from any room files to the item's one record, and while it
 *  stands the item can't be OK (owner 2026-12-12). */
export const standingFindingOn = (findings: readonly any[], nodeId: string): boolean =>
  findings.some(a => a && a.nodeId === nodeId && a.status !== 'rejected');

/** The index for a template's systems, built once per systems array (services with a template in hand). */
const _ixOf = new WeakMap<object, SharedIndex>();
export function sharedIndexOf(systems: readonly Node[] | null | undefined): SharedIndex {
  if (!systems) return sharedIndex(systems);
  const hit = _ixOf.get(systems as object);
  if (hit) return hit;
  const ix = sharedIndex(systems);
  _ixOf.set(systems as object, ix);
  return ix;
}

/** A room link's id → that room's answer node (the item's fields under the link's id), by `find` over the same template.
 *  null when `id` is not a room's link. Every lookup by id that writes or reads a field goes through this first. */
export function roomAnswerOf<T extends Node>(systems: readonly Node[] | null | undefined, id: string | null | undefined, find: (id: string) => T | null): T | null {
  const r = id ? sharedIndexOf(systems).byLink.get(id) : undefined;
  if (!r) return null;
  const item = find(r.targetId) ?? find(base(r.targetId));
  return item && !item.pointsTo ? roomAnswerNode(item, id!) : null;
}

// The index for the inspection open now — set by Scope when its template changes, read by every checklist row.
let current: SharedIndex | null = null;
export const setSharedIndex = (ix: SharedIndex | null): void => { current = ix; };
export const getSharedIndex = (): SharedIndex | null => current;
