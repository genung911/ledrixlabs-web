'use client';

// OPERATED ON THE OVERVIEW (owner 2026-12-10, mockup https://claude.ai/artifact/EBFUwodFDB9AbxuY1mzQXs#artboard-
// OperatedBuilder, "Approved"). Ask Ledrix is hidden (2026-11-05), so Ledrix's starting answers are reviewed from here:
// the standards the company picked, what the template already asks, and "Ledrix's starting answers · N items · Review",
// which opens the same proposal cards Ask Ledrix uses — one per item, each with its section and the standard's words,
// Accept or Decline (Operated is policy, so each is accepted on its own), then Apply to the private draft. The person
// accepting is recorded on each requirement. When a standard's version changes, the same card offers the changes.
import { useMemo, useRef, useState } from 'react';
import type { TemplateDraft } from '@/lib/templateBuilder/core/templateDraft';
import { setPending } from '@/lib/templateBuilder/core/templateDraft';
import { createChangeSet } from '@/lib/templateBuilder/core/templateChangeSets';
import { createBuilderSession } from '@/lib/templateBuilder/session';
import type { DraftStore } from '@/lib/templateBuilder/draftStore';
import { operateOf } from '@/lib/templateBuilder/core/operate';
import { startingOperateOps, STANDARD_DOCS } from '@/lib/templateBuilder/core/operateLibrary';
import type { TemplateNode } from '@/lib/templateBuilder/core/InspectionTemplate';
import { Proposals } from './LedrixPanel';
import { Modal, btn } from './ui';

export function OperatedCard({ core, change, author, standards, readOnly, onSelect }: {
  core: TemplateDraft; change: (d: TemplateDraft) => void; author: { userId: string; role?: string };
  standards: readonly string[]; readOnly: string | null; onSelect: (s: { systemId: string | null; nodeId: string | null }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const coreRef = useRef(core); coreRef.current = core;
  const session = useMemo(() => {
    const store = {
      loadDraft: () => coreRef.current, openDraft: () => coreRef.current, discardDraft: () => {},
      saveDraft: (d: TemplateDraft) => { coreRef.current = d; change(d); },
    } as unknown as DraftStore;
    return createBuilderSession({ companyId: core.companyId, templateId: core.templateId, store, call: async () => ({ ok: false, error: 'unused' }) });
  }, [core.companyId, core.templateId, change]);

  const names = standards.filter(s => STANDARD_DOCS[s]).map(s => STANDARD_DOCS[s].label);
  const starting = useMemo(() => startingOperateOps(core.tree, standards, author.userId, new Date().toISOString()), [core.tree, standards, author.userId]);
  const counts = useMemo(() => {
    let required = 0, startsNot = 0, on = 0;
    const walk = (n: TemplateNode) => {
      if (n.kind === 'component' && !n.pointsTo) {
        const s = operateOf(n as { operate?: unknown });
        if (s.required) required++; else if (s.asked && s.startsAs === 'not_operated') startsNot++; else if (s.asked) on++;
      }
      (n.children ?? []).forEach(walk);
    };
    core.tree.systems.forEach(walk);
    return { required, startsNot, on };
  }, [core.tree]);
  // An update: items that already have a requirement get a newer version (the standard changed since it was accepted).
  const updating = starting.filter(o => (operateOf(locateOperate(core.tree, o.nodeId)).required)).length;
  const reviewing = core.pending?.source === 'ledrix_update';

  function review() {
    setProblem(null);
    const cur = coreRef.current;
    if (cur.pending?.source === 'ledrix_update') { setOpen(true); return; }
    if (cur.pending && cur.pending.entries.some(e => e.status !== 'proposed')) { setProblem('Apply or dismiss the changes you are reviewing first.'); return; }
    const now = Date.now();
    const res = createChangeSet({ id: `operate-${now}`, source: 'ledrix_update', author, base: cur.tree, now,
      ops: starting.map(o => ({ op: o.op, rationale: `${o.label} — ${o.rationale}` })) });
    if (!res.ok) { setProblem('Ledrix’s starting answers could not be prepared for this draft.'); return; }
    change(setPending(cur, res.cs, now));
    setOpen(true);
  }
  const act = (r: { ok: boolean; error?: string }) => { setProblem(r.ok ? null : r.error ?? 'That could not be done.'); if (r.ok && !coreRef.current.pending) setOpen(false); };
  const accepted = core.pending?.entries.filter(e => e.status === 'accepted' || e.status === 'edited').length ?? 0;

  const what = [counts.required ? `${counts.required} item${counts.required === 1 ? '' : 's'} required` : '', counts.startsNot ? `${counts.startsNot} start Not operated` : '',
    counts.on ? `${counts.on} switched on by you` : ''].filter(Boolean).join(' · ') || 'No items ask inspectors whether they operated them yet.';
  const pendingN = reviewing ? core.pending!.entries.filter(e => e.status === 'proposed' || e.status === 'accepted' || e.status === 'edited').length : starting.length;

  return (
    <div className="rounded-xl border-2 border-accent/60 bg-accent/5 px-4 py-3 text-sm">
      <div className="flex items-baseline justify-between gap-2">
        <p className="font-semibold text-ink">Operated</p>
        <p className="text-xs text-muted">{names.length ? `Standards: ${names.join(' · ')}` : 'No association standard picked'}</p>
      </div>
      <p className="mt-1 text-body">{what}</p>
      {pendingN > 0 && (
        <div className="mt-3 flex items-center gap-3 rounded-lg border border-accent/30 bg-surface px-3 py-2.5">
          <p className="min-w-0 flex-1 text-xs text-body">
            <span className="font-semibold text-ink">{updating && !reviewing ? `${names.join(' · ')} updated · ${pendingN} change${pendingN === 1 ? '' : 's'}` : `Ledrix’s starting answers · ${pendingN} item${pendingN === 1 ? '' : 's'}`}</span><br />
            What {names.join(' and ')} say{names.length === 1 ? 's' : ''} to operate, or to leave Not operated. Each with its section and quote; you decide each one.
          </p>
          <button className={btn.accent} disabled={!!readOnly} onClick={review}>{reviewing ? 'Continue review' : `Review ${pendingN}`}</button>
        </div>
      )}
      {!names.length && <p className="mt-2 text-xs text-muted">Pick InterNACHI or ASHI in your company’s standards to get Ledrix’s starting answers. You can switch Operated on for any item yourself.</p>}
      {problem && <p role="alert" className="mt-2 text-xs text-ink">{problem}</p>}
      <Modal open={open} wide title="Operated · Ledrix’s starting answers" onClose={() => setOpen(false)}
        footer={<p className="text-[11px] text-muted">{accepted} accepted. Close keeps your review; come back to it from Overview.</p>}>
        <p className="mb-3 text-xs text-body">Accept the ones you agree with, then Apply. Your name and today’s date are recorded on each one you accept.</p>
        <Proposals core={core} live={reviewing} session={session} author={author} act={act} readOnly={readOnly}
          onSelect={s => { setOpen(false); onSelect(s); }} />
      </Modal>
    </div>
  );
}

function locateOperate(tree: { systems: readonly TemplateNode[] }, id: string): { operate?: unknown } | null {
  let hit: TemplateNode | null = null;
  const walk = (n: TemplateNode) => { if (hit) return; if (n.id === id) { hit = n; return; } (n.children ?? []).forEach(walk); };
  tree.systems.forEach(walk);
  return hit as { operate?: unknown } | null;
}
