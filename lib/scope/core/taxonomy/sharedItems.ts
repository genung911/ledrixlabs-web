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
}

export function sharedIndex(systems: readonly Node[] | null | undefined): SharedIndex {
  const shownIn = new Map<string, string[]>(), owner = new Map<string, { sysId: string; label: string }>(), topOf = new Map<string, string>();
  const roomLinks = new Map<string, RoomLink[]>(), byLink = new Map<string, RoomLink>(), outside = new Map<string, string[]>();
  for (const sys of systems ?? []) {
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
  return { shownIn, owner, topOf, roomLinks, byLink, outside };
}

/** Does each room keep its own answer for this item? Two or more rooms show it (owner 2026-12-15). */
export function perRoomItem(ix: SharedIndex | null | undefined, itemId: string): boolean {
  return !!ix && (ix.roomLinks?.get(base(itemId))?.length ?? 0) >= 2;
}
/** Is the item's own Details answer asked nowhere but in its rooms? Rooms answer it each for themselves, and no other
 *  section (Exterior showing Electrical's GFCI) shows the item's own answer — then its own page does not ask it. */
export function answeredOnlyInRooms(ix: SharedIndex | null | undefined, itemId: string): boolean {
  const own = ix?.owner.get(base(itemId))?.sysId;
  return perRoomItem(ix, itemId) && !(ix!.outside?.get(base(itemId)) ?? []).some(id => id !== own);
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

/** WHERE AN ITEM ANSWERED ONLY IN ITS ROOMS OWES ITS FACTS (owner 2026-12-18, Blue Hill Ln, Exhaust Fan in Send's review:
 *  "I don't see an option to choose" — Laundry Room and Bathroom both answered, Next still dim): in each room's own answer
 *  node, never the item's own fields, which no page asks. Null when the item keeps one answer of its own. */
export function roomOwedNodes<T extends Node>(ix: SharedIndex | null | undefined, item: T): { room: string; node: T }[] | null {
  if (!answeredOnlyInRooms(ix, item.id)) return null;
  return roomsOfItem(ix, item.id).map(r => ({ room: r.room, node: roomAnswerNode(item, r.linkId) }));
}

/** AN ANSWER GIVEN BEFORE THE ITEM WAS PER-ROOM (owner 2026-12-15, "Fix or finish what you can on the not done list"):
 *  an item answered while one room (or none) showed it, which a second room now shows too. The answer sat on the item's
 *  own key, which no room reads any more; it moves to the room that showed the item BEFORE (`prev`, the index the page
 *  had a moment ago) — never to the room just added. Every room new (none showed it before) → the first in template
 *  order. Null when the item is not newly per-room: not per-room now, per-room before too, or no earlier index (a job
 *  opened fresh is never moved — an old job's shared value may belong to any room, and stays on the item itself). */
export function carryRoomOf(prev: SharedIndex | null | undefined, ix: SharedIndex | null | undefined, itemId: string): RoomLink | null {
  if (!prev || !ix || !perRoomItem(ix, itemId) || perRoomItem(prev, itemId)) return null;
  const rooms = roomsOfItem(ix, itemId);
  const before = prev?.roomLinks?.get(base(itemId)) ?? [];
  return rooms.find(r => before.some(b => b.linkId === r.linkId)) ?? rooms[0] ?? null;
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

/** The line under a row: "From Interior" on a page that shows another section's item, "Shown in Kitchen · Bathroom" on
 *  the item's own page when other sections show it, else null. `pageId` is the page's section (or any node in it). */
export function sharedLine(ix: SharedIndex | null | undefined, rowId: string, pageId: string | null | undefined): string | null {
  if (!ix || !rowId) return null;
  const b = base(rowId);
  const own = ix.owner.get(b);
  const page = pageId ? (ix.topOf.get(pageId) ?? ix.topOf.get(base(pageId)) ?? pageId) : null;
  if (own && page && base(page) !== base(own.sysId) && page !== own.sysId) {
    // A ROOM'S OWN ANSWER (owner 2026-12-15): the details are this room's, the condition the item's.
    const mine = (ix.roomLinks?.get(b)?.length ?? 0) >= 2 ? (ix.roomLinks.get(b) ?? []).find(r => r.spaceId === page) : undefined;
    return mine ? `${mine.room}'s own · condition rolls up to ${own.label}` : `From ${own.label}`;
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
