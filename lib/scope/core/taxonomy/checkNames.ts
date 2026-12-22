// ─── checkNames — a check takes its Information answer as its name (owner 2026-12-17) ───────────────────────────────
//
// The four rules ("Use the 4 rules"):
//   1. Materials and kinds become part of the name — an item that carries `nameFrom: { field, noun, words? }` (authored per
//      item, scripts/author-check-names.mjs) reads "<answer> <noun>": "PVC flue / venting", "Gas burners", "Aluminum gutters".
//   2. Other answers stay on a grey line under the plain name — counts, present / none, locations, yes / no: "Expansion Tank"
//      over "Present". An item named by rule 1 keeps its OTHER answers on that line ("Ball-valve main shutoff" over "Garage").
//   3. Unanswered checks keep their plain name (and an answer that only says something is absent or unknown — None, Not
//      present, Not determined, Not visible — never becomes a name).
//   4. Names change as answers change — this is computed from the answers every time, never stored. The answer's words are
//      the template's own (a company's wording carries through); `words` only tidies a Ledrix answer that reads badly
//      inside a name ("PVC (High-Eff)" → "PVC").
//
// PURE — no store, no React. The caller passes the item (its `nameFrom`, label and fields) and a reader for an answer by its
// field id, or by a `host::field` key on the same unit (the burners take the furnace's Fuel).

export type NameFrom = { field: string; noun: string; words?: Readonly<Record<string, string>> };
type Field = { id: string; label?: string; values?: readonly string[] };
type Item = { label: string; attributes?: readonly Field[]; nameFrom?: NameFrom | null };
/** An answer by the item's own field id, or by a `host::field` key. */
export type ReadField = (fieldOrKey: string) => string | null | undefined;

const ABSENT = /^(none|not present|not determined|not visible|n\/a|unknown|neither seen|present)$/i;
const picks = (v: string | null | undefined) => String(v ?? '').split(',').map(x => x.trim()).filter(Boolean);

/** Sentence case for a name: Title-Case words lowered ("Black Iron" → "Black iron"), codes kept ("PVC", "R-410A", "Square D"). */
export function nameCase(s: string): string {
  const words = s.split(' ').map((w, i) => (i > 0 && /^[A-Z][a-z]+,?$/.test(w) ? w.toLowerCase() : w));
  const out = words.join(' ');
  return out.charAt(0).toUpperCase() + out.slice(1);
}

/** The check's name and the grey line under it (null when there is nothing to say). */
export function checkName(item: Item, read: ReadField): { title: string; sub: string | null } {
  const nf = item.nameFrom ?? null;
  const fields = item.attributes ?? [];
  // The grey line: every OTHER answered field of the item, in its own order (rule 2).
  const subOf = (skip: string | null) => {
    const parts = fields.filter(f => f.id !== skip).flatMap(f => picks(read(f.id))).filter(v => !/\(limitation\)|\(finding\)/i.test(v));
    return parts.length ? parts.join(' · ') : null;
  };
  if (nf && nf.noun) {
    const answers = picks(read(nf.field)).filter(v => !ABSENT.test(v));
    if (answers.length) {
      const said = [...new Set(answers.map(v => nf.words?.[v] ?? v))].join(', ');
      const own = nf.field.includes('::') ? null : nf.field;
      return { title: nameCase(`${said} ${nf.noun}`), sub: subOf(own) };
    }
  }
  return { title: item.label, sub: subOf(null) };
}

/** AN INFORMATION ROW'S TITLE (owner 2026-12-22, fix 1 — "Info item titles may need rewording"): the item, then the field,
 *  never saying a word twice. The Idaho template's supply piping read "Visible Supply Piping — Material — Visible Supply
 *  Piping — Material" (the item named "Visible Supply Piping — Material", its first field the same) and its water source
 *  "Visible Supply Piping — Material — Water Source". The item's name is cut at its first " — " (what follows names a field);
 *  a field that repeats the item's name drops it; a field that IS the item's name adds nothing. One field: the item alone,
 *  unless the field is a plain kind word (Type, Material, Fuel, Location, Size) the item's name does not already say —
 *  "Tubs / Showers — Type". PURE. */
const KIND_WORDS = /^(type|material|fuel|location|size|style|kind)$/i;
export function infoTitle(itemLabel: string, fieldLabel: string | null | undefined, fieldCount: number): string {
  const item = String(itemLabel ?? '').trim();
  const base = item.split(' — ')[0].trim() || item;
  const low = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
  let field = String(fieldLabel ?? '').trim();
  if (field && low(field).startsWith(low(base))) field = field.slice(base.length).replace(/^[\s—–-]+/, '').trim();
  if (!field || low(field) === low(base) || low(field) === low(item)) return fieldCount > 1 && item !== base ? item : base;
  if (fieldCount > 1) return `${base} — ${field}`;
  return KIND_WORDS.test(field) && !low(base).includes(low(field)) ? `${base} — ${field}` : item;
}
