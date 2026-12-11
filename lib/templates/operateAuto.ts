// ─── operateAuto — Ledrix's Operated answers apply by themselves (owner 2026-12-10: "I don't think these should be optional
//     now. These are according to standards … They should be documented without asking" → mockup EBFUwodFDB9AbxuY1mzQXs#
//     artboard-StandardsWatch, "Approved") ──────────────────────────────────────────────────────────────────────────────
// Ledrix vouches for its library (the owner approves each standard's version), so a company on InterNACHI or ASHI is not
// asked to accept them one by one: what the standards require — and the fireplaces they exclude — is applied to the
// template's draft, recorded as "Ledrix library", and goes live with the next publish. The company still sets proof
// photos, checklists, reasons, and Operated on any other item. A review left open from the old cards is cleared.
import type { TemplateDraft } from '@/lib/templateBuilder/core/templateDraft';
import { applyToDraft } from '@/lib/templateBuilder/core/templateDraft';
import { createChangeSet, setStatus } from '@/lib/templateBuilder/core/templateChangeSets';
import { startingOperateOps, type OperateLibrary } from '@/lib/templateBuilder/core/operateLibrary';

export const LEDRIX_LIBRARY = 'Ledrix library';

/** The draft with Ledrix's Operated answers applied, or null when there is nothing to apply (or it could not be). */
export function applyLedrixOperate(core: TemplateDraft, standards: readonly string[], now: number, library?: OperateLibrary | null): TemplateDraft | null {
  const ops = startingOperateOps(core.tree, standards, LEDRIX_LIBRARY, new Date(now).toISOString(), library);
  if (!ops.length) return null;
  const made = createChangeSet({ id: `operate-auto-${now}`, source: 'ledrix_update', author: { userId: LEDRIX_LIBRARY, role: 'ledrix' },
    base: core.tree, now, ops: ops.map(o => ({ op: o.op, rationale: `${o.label} — ${o.rationale}` })) });
  if (!made.ok) return null;
  let cs = made.cs;
  for (const e of cs.entries) cs = setStatus(cs, e.id, 'accepted') ?? cs;
  const base = core.pending?.source === 'ledrix_update' ? { ...core, pending: null } : core;
  const r = applyToDraft(base, cs, now);
  return r.ok ? r.draft : null;
}
