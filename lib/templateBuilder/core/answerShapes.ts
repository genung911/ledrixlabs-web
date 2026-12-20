// ─── answerShapes — one answer shaping how another field is offered and titled (owner 2026-11-07) ──────────────────
//
// Mockup https://claude.ai/artifact/7W41vFJnKg12JmmQWreorf → "approved yes on all 3". The furnace's efficiency class
// shapes its venting choices and its title:
//
//   offeredValues   a field's `offeredWhen` (pack): while the answer it names EQUALS a value (or, `includesAny`, names any of
//                   several — 2026-11-22), the field offers only the
//                   listed choices — Furnace Flue / Venting on a 90%+ furnace offers PVC (High-Eff) and Direct Vent
//                   (Sealed). NEVER a removal: a choice already picked stays offered, "+ Add" still takes anything, and a
//                   list that would come out empty (a company renamed every choice) offers them all. A rule reading an
//                   unanswered or several-valued answer does nothing.
//   titleFromType   a row titled by its picked type (`typeTitle`: the Furnace → "Gas Furnace"; since 2026-12-17 the type and
//                   its Fuel are two answers, so `fuel` adds the fuel's word to a type that takes one), with an optional class
//                   prefix from another answer ("90% Gas Furnace") — only for the types the prefix names, so a heat
//                   pump with a leftover efficiency answer never reads "90% Heat Pump". Display only.
//
// PURE — no store, no React. Scope (useSpecField, ScopeRowList) passes a reader; the website's phone preview runs a
// byte-identical copy against its own picks (verify:furnace-class).

/** `equals`: the one answer that narrows (the first rule that matches wins). `includesAny` (2026-11-22, Distribution follows
 *  What heats): matches when the answer — one value or several — includes any of these; EVERY matching rule adds its
 *  choices, so a house heated by a furnace and a boiler is offered both sets. */
export type OfferRule = { specNodeId: string; equals?: string; includesAny?: readonly string[]; values: readonly string[] };
export type TypeTitle = {
  field: string;
  map?: Record<string, string>;
  /** The fuel's word before a type that takes one (Heating Type + Fuel split, 2026-12-17): Furnace + Natural Gas → "Gas Furnace". */
  fuel?: { field: string; onlyFor?: readonly string[]; map: Record<string, string> };
  prefix?: { field: string; onlyFor?: readonly string[]; map: Record<string, string> };
};
/** Reads a stored answer by its key: a bare id (a one-field item) or `host::field`. */
export type ReadAnswer = (key: string) => string | null | undefined;

const one = (v: string | null | undefined): string | null => {
  const e = String(v ?? '').split(',').map(x => x.trim()).filter(Boolean);
  return e.length === 1 ? e[0] : null;
};

/** The choices a field offers now, in its own order. */
export function offeredValues(all: readonly string[], picked: readonly string[], rules: readonly OfferRule[] | null | undefined, read: ReadAnswer): string[] {
  if (!Array.isArray(rules) || !rules.length) return [...all];
  const entries = (v: string | null | undefined) => String(v ?? '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
  const anyHits = rules.filter(r => r && typeof r.specNodeId === 'string' && Array.isArray(r.includesAny)
    && entries(read(r.specNodeId)).some(e => r.includesAny!.some((w: string) => String(w).toLowerCase() === e)));
  const hit = anyHits.length ? null : rules.find(r => r && typeof r.specNodeId === 'string' && typeof r.equals === 'string' && one(read(r.specNodeId)) === r.equals);
  if (!anyHits.length && !hit) return [...all];
  const allowed = anyHits.length ? anyHits.flatMap(r => [...r.values]) : [...hit!.values];
  const narrowed = all.filter(v => allowed.includes(v));
  if (!narrowed.length) return [...all];
  return all.filter(v => narrowed.includes(v) || picked.includes(v));
}

/** The picked type with its fuel's word, when the type takes one and the fuel is answered ("Gas Furnace"); else the type.
 *  Also the key quick findings are listed under (findingIntents.TYPE_INTENTS). */
export function typeWithFuel(tt: TypeTitle | null | undefined, typeValue: string | null | undefined, read: ReadAnswer): string {
  const v = typeValue ? String(typeValue).trim() : '';
  const f = tt?.fuel;
  if (!f || !v || (Array.isArray(f.onlyFor) && !f.onlyFor.includes(v))) return v;
  const fuel = one(read(f.field));
  const word = fuel && typeof f.map?.[fuel] === 'string' ? f.map[fuel] : null;
  return word ? `${word} ${v}` : v;
}

/** A row's title: its label, or its picked type (with its fuel's word) through `map`, with the class prefix when it applies. */
export function titleFromType(tt: TypeTitle | null | undefined, label: string, typeValue: string | null | undefined, read: ReadAnswer): string {
  const v = typeValue ? String(typeValue).trim() : '';
  if (!tt || !v) return label;
  const typed = typeWithFuel(tt, v, read);
  const base = tt.map && typeof tt.map[typed] === 'string' ? tt.map[typed] : typed;
  const p = tt.prefix;
  if (!p || (Array.isArray(p.onlyFor) && !p.onlyFor.includes(typed))) return base;
  const cls = one(read(p.field));
  const word = cls && typeof p.map?.[cls] === 'string' ? p.map[cls] : null;
  return word ? `${word} ${base}` : base;
}
