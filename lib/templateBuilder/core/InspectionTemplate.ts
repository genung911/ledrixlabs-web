// ─── InspectionTemplate — TYPES ONLY, for the vendored Template Builder core ──────────────────────────────
//
// The other files in this folder are byte-identical copies of ledrix-app src/core/templates/{templateOps,
// templateValidate, templateChangeSets, templateDraft, templateAuthoring, templateOpSummary}.ts — the pure
// Template Builder core (no React Native, no store, no clock). They import only TYPES from ./InspectionTemplate.
//
// The app's InspectionTemplate.ts also carries the taxonomy runtime (packs, resolvers, equipment rules), which
// the browser must not load. This file re-declares just the template SHAPE. scripts/verify-template-builder.mjs
// checks the copies byte for byte and checks that TemplateNode / InspectionTemplate here name exactly the fields
// the app's types name, so the two cannot drift apart silently.
//
// Types referenced from elsewhere in the app are reduced to what the core reads.

export type NodeKind = 'system' | 'subsystem' | 'component';

export type WalkZone = 'roof' | 'exterior' | 'garage' | 'attic' | 'crawlspace' | 'basement' | 'mechanical' | 'interior';

export type NodeFacet = 'spec' | 'condition' | 'both';

export type ComponentAttribute = {
  id: string;
  label: string;
  values: string[];
  multi?: boolean;
  legacyBareKey?: boolean;
};

export type EquipmentType = { id: string; label: string; matchKeywords: string[] };

export type EvidenceRequirement = {
  id: string;
  label: string;
  kind: 'photo' | 'video';
  hint?: string;
  keywords?: string[];
  exampleUri?: string;
  jurisdictionFlag?: string;
};

export type TemplateNode = {
  id: string;
  label: string;
  description?: string;
  kind: NodeKind;
  sectionType?: 'room' | 'system' | 'structure';
  icon?: string;
  defaultActive?: boolean;
  inScope?: boolean;
  /** System-level (app 2026-11-14, addOnServices.ts): an add-on service — starts off for every new job; booking it at intake switches it into that job's scope. */
  addOn?: boolean;
  locationAxis?: 'room' | 'elevation' | 'none';
  walkZones?: WalkZone[];
  instanceOf?: string;
  evidenceRequirements?: EvidenceRequirement[];
  equipmentTypes?: EquipmentType[];
  appliesToTypes?: string[];
  keywords?: string[];
  trimmedOptions?: string[];
  options?: string[];
  facet?: NodeFacet;
  limitationOptions?: string[];
  attributes?: ComponentAttribute[];
  condition?: boolean;
  limitations?: string[];
  method?: string[];
  /** A method row's "could not be done" chip, opening its limitation reasons (app 2026-11-03: Roof Method's
   *  "Not walked / not inspected"). Absent = no chip. */
  limitLabel?: string;
  /** "We don't operate it" (owner 2026-11-06, Fireplace): per type answer, the item starts as this limitation and the
   *  report prints the company's sentence. Mirrors the app's InspectionTemplate.ts. */
  startsLimited?: Array<{ field: string; value: string; reason: string; sentence: string }>;
  /** A CHECK TAKES ITS ANSWER AS ITS NAME (owner 2026-12-17, taxonomy/checkNames): the field whose answer names the check,
   *  the noun after it, and word fixes for a Ledrix answer. Absent = the plain name, its answers on the grey line. */
  nameFrom?: { field: string; noun: string; words?: Record<string, string> };
  /** ONE CHECK PER ANSWER (owner 2026-12-17): this condition check is for one answer of another item's question (Gas Piping
   *  › CSST → "CSST gas piping"); absent `value` = the item's typed ("Other") answers. Its quick findings are the item's. */
  answerOf?: { node: string; attr: string; value?: string };
  /** WHY IT WAS LIMITED (owner 2026-12-16): Attic / Crawlspace Access's own "Why?" list. Mirrors the app's InspectionTemplate.ts. */
  whyReasons?: string[];
  freeFormValue?: boolean;
  pointsTo?: { systemId: string; nodeId: string };
  /** A ROOM'S OWN COPY of a system's item (app 2026-11-12): in an inspection a space's link becomes the room's own record;
   *  this names the item it was copied from. Company templates keep links, so the builder never writes it. */
  recordOf?: string;
  /** A SPACE (app 2026-11-10): a top-level room section whose items are all links — the app's TemplateNode.space. */
  space?: true;
  /** The room a space files captures under (app TemplateNode.room). */
  room?: string;
  /** On a room: the items its "+ Item" offers first (app 2026-11-17, mockup Unrt8THVU1FKXw2D9AE6wJ). */
  commonAdds?: string[];
  /** On a room: the name it starts a NEW job with, and the further rooms of its kind a new job starts with, each less the
   *  items in `without` (app 2026-12-21, templates/startRooms.ts — Primary / Hall / Half Bathroom, Primary Bedroom + Bedroom). */
  startLabel?: string;
  startCopies?: Array<{ label: string; without?: string[] }>;
  /** GFCI / AFCI area by area (app 2026-12-21, sixteenth; app taxonomy/protectionAreas.ts): the item's kind and its areas, each
   *  with the code year it was first required — company data. Each area is answered Yes / No on the job. */
  protection?: { kind: 'gfci' | 'afci'; areas: Array<{ id: string; label: string; since: number; rooms?: string[]; perRoom?: boolean; foundation?: string; extra?: boolean; at?: string }> };
  /** Company requirements on this item (app Phase A, 2026-10-25, requirementsContract.ts). Not read at runtime yet. */
  requirements?: import('./requirementsContract').RequirementDef[];
  /** Equipment component catalog entry this item or group was picked from (app equipmentCatalog.ts). Provenance only. */
  catalogRef?: string;
  /** The company's era (app x2 phase 2, 2026-11-14): when this item shows by the job's year built; replaces Ledrix's. */
  era?: { before?: number; from?: number; through?: number };
  /** Setup switched off on this item (Details fields, Requirements), kept so switching back on restores it (app). */
  parked?: { attributes?: ComponentAttribute[]; requirements?: import('./requirementsContract').RequirementDef[] };
  children?: TemplateNode[];
  trimmed?: TemplateNode[];
};

export type InspectionTemplate = {
  id: string;
  name: string;
  version: number;
  systems: TemplateNode[];
  trimmedSystems?: TemplateNode[];
  retained?: Array<{ node: TemplateNode; parentId: string | null; at?: number }>;
  unitDefinitions?: Record<string, { node: TemplateNode; parentId: string | null }>;
  /** Inspection snapshots only (app 2026-10-21): the frozen applicability rules. Never on a company template. */
  ruleDefinitions?: import('./templateRules').RuleDefinitions;
  offeringModel?: 1;
  advisories?: unknown[];
  /** "Should Ledrix suggest advisories to your inspector from the home's details?" (owner 2026-11-06). false = No. Mirrors the app. */
  suggestAdvisories?: boolean;
  /** Things Ledrix watches for (2026-12-22): lib/templates/watchFeatures.WatchFeature[]; absent = Ledrix's list. */
  watchFeatures?: unknown[] | null;
  /** Company building types (app 2026-10-24, templates/structureTypes.ts). On a snapshot: captured at creation. */
  structureTypes?: import('./structureTypes').StructureTypeDef[];
  /** Inspection snapshots only (app 2026-10-24): the buildings added during the inspection. Never on a company template. */
  buildings?: import('./structureTypes').SnapshotBuilding[];
  /** The pinned Ledrix default requirement set (app Phase A); absent = 'ledrix-r0'. */
  requirementDefaults?: string;
  /** What kind of property this template is for (propertyTypes.ts, 2026-10-27). A label and a filter (app). */
  propertyTypes?: import('./propertyTypes').PropertyTypeId[];
  /** The year before which the company calls a home "older" (app, 2026-11-05). Stored only. */
  olderCutoffYear?: number;
  /** Older / Log / New construction — the kinds of home this template is for beyond its property types (owner
   *  2026-11-05; mirrors the app's InspectionTemplate.alsoKinds). */
  alsoKinds?: Array<'older' | 'log' | 'new_construction'>;
  /** Systems every NEW job starts with marked Not inspected — association responsibility (app, 2026-11-05). */
  associationNotInspected?: string[];
  /** Company overrides of the pinned set's requirements (app Phase A). */
  requirementOverrides?: Record<string, import('./requirementsContract').RequirementOverride>;
  /** GATES (app 2026-11-03, taxonomy/gates.ts — the copy in lib/scope/core). On a company template: its changes to
   *  Ledrix's gates by id (a gate, or `{ id, removed: true }`); "Reset to Ledrix" removes the entry. */
  gates?: Array<import('../../scope/core/taxonomy/gates').Gate | { id: string; removed: true }>;
  /** Inspection snapshots only (app 2026-11-03): the effective gates, captured at creation and kept. */
  gateDefinitions?: import('../../scope/core/taxonomy/gates').Gate[];
  /** COUNT RULES (app 2026-11-03, taxonomy/countRules.ts — "How many …?"). On a company template: its changes to
   *  Ledrix's rules by id; "Reset to Ledrix" removes the entry. */
  counts?: Array<Partial<import('../../scope/core/taxonomy/countRules').CountRule> & { id: string }>;
  /** Inspection snapshots only (app 2026-11-03): the effective count rules, captured at creation and kept. */
  countDefinitions?: import('../../scope/core/taxonomy/countRules').CountRule[];
  /** EXPECTED SERVICE LIFE (owner 2026-11-12, scope/core/taxonomy/serviceLife.ts — the app's file). On a COMPANY
   *  template: its changes to Ledrix's years, by id — "Reset to Ledrix" removes the entry. */
  serviceLives?: Array<Partial<import('../../scope/core/taxonomy/serviceLife').ServiceLife> & { id: string }>;
  /** INSPECTION SNAPSHOTS ONLY: the effective service lives, captured at creation and kept. Absent = Ledrix's. */
  serviceLifeDefinitions?: import('../../scope/core/taxonomy/serviceLife').ServiceLife[];
};
