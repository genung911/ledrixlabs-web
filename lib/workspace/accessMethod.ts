// ─── accessMethod — how the inspector gets in (owner 2026-12-11, mockup XDtPwwEe1AK43Tfpg3jR21, "Approved") ──────────────
// A choice (eKEY / Supra, Contractor box, Combo lockbox, Garage keypad, Front door keypad, Key left out, Someone lets me in,
// Other), then only what that choice needs: a code, where it is, who. Stored as ONE line in the existing lockbox field
// (inspections.lockbox, #103) — "Contractor box · 4821 · back porch" — so the job hub, the job page and the website show it
// as written and no column changes. A line written before this (free text) reads back as Other with that text. PURE.

export type AccessId = 'ekey' | 'contractor' | 'combo' | 'garage' | 'door' | 'key' | 'person' | 'other';
export type AccessMethod = { id: AccessId; label: string; icon: string; code?: string; where?: string; who?: string; free?: string };
export const ACCESS_METHODS: readonly AccessMethod[] = [
  { id: 'ekey',       label: 'eKEY / Supra',       icon: 'key-wireless',     code: 'Showing code · optional' },
  { id: 'contractor', label: 'Contractor box',     icon: 'lock-outline',     code: 'Code', where: 'Where is it? · optional' },
  { id: 'combo',      label: 'Combo lockbox',      icon: 'lock-reset',       code: 'Code', where: 'Where is it? · optional' },
  { id: 'garage',     label: 'Garage keypad',      icon: 'garage-variant',   code: 'Code' },
  { id: 'door',       label: 'Front door keypad',  icon: 'door',             code: 'Code' },
  { id: 'key',        label: 'Key left out',       icon: 'key-outline',      where: 'Where is it?' },
  { id: 'person',     label: 'Someone lets me in', icon: 'account-outline',  who: 'Who? · optional' },
  { id: 'other',      label: 'Other',              icon: 'plus',             free: 'How do you get in?' },
];
export type Access = { id: AccessId | null; code: string; where: string; who: string; free: string };
export const NO_ACCESS: Access = { id: null, code: '', where: '', who: '', free: '' };
const SEP = ' · ';

/** The one line stored: the choice's name, then what it needs, in order. Nothing chosen → ''. */
export function accessLine(a: Access): string {
  const m = ACCESS_METHODS.find(x => x.id === a.id);
  if (!m) return '';
  if (m.id === 'other') return a.free.trim();
  const parts = [m.label, m.code ? a.code.trim() : '', m.where ? a.where.trim() : '', m.who ? a.who.trim() : ''].filter(Boolean);
  return parts.join(SEP);
}

/** The line back into its parts. A known choice's name leads; else it is Other, the whole line its text. */
export function parseAccess(line: string | null | undefined): Access {
  const t = String(line ?? '').trim();
  if (!t) return { ...NO_ACCESS };
  const m = ACCESS_METHODS.find(x => x.id !== 'other' && (t === x.label || t.startsWith(x.label + SEP)));
  if (!m) return { ...NO_ACCESS, id: 'other', free: t };
  const rest = t === m.label ? [] : t.slice(m.label.length + SEP.length).split(SEP);
  const a: Access = { ...NO_ACCESS, id: m.id };
  let i = 0;
  // A code is the part that holds a digit (or the first part, for a choice with a code and nothing else).
  if (m.code && rest[i] !== undefined && (/\d/.test(rest[i]) || !m.where)) a.code = rest[i++];
  if (m.where && rest[i] !== undefined) a.where = rest.slice(i).join(SEP);
  if (m.who && rest[i] !== undefined) a.who = rest.slice(i).join(SEP);
  return a;
}

/** The line as people read it: a choice's line as written ("Contractor box · 4821"); an old code-only line ("1234") keeps
 *  its "Lockbox " so it still says what it is. */
export function accessDisplay(line: string | null | undefined): string {
  const t = String(line ?? '').trim();
  if (!t) return '';
  return /^[\d#*\s-]+$/.test(t) ? `Lockbox ${t}` : t;
}
