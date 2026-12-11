'use client';

// OPERATED ON THE OVERVIEW (owner 2026-12-10, mockup https://claude.ai/artifact/EBFUwodFDB9AbxuY1mzQXs#artboard-
// StandardsWatch panel 3, "Approved"; was artboard-OperatedBuilder's review). Ledrix vouches for its library, so what the
// company's standards require is applied by itself (lib/templates/operateAuto, from the template page) — this card is
// information: what the template asks, the standards it follows, the list with each section and quote, and a notice when
// Ledrix applied changes (a standard's new version), until dismissed. The company still switches Operated on for other
// items, and sets proof photos, checklists and reasons on each item's Operated screen.
import { useEffect, useMemo, useState } from 'react';
import type { TemplateDraft } from '@/lib/templateBuilder/core/templateDraft';
import { operateOf } from '@/lib/templateBuilder/core/operate';
import { STANDARD_DOCS, type OperateLibrary } from '@/lib/templateBuilder/core/operateLibrary';
import type { TemplateNode } from '@/lib/templateBuilder/core/InspectionTemplate';
import { locate } from '@/lib/templates/editorModel';
import { noticeDismissed, dismissNotice } from '@/lib/templates/lastPlace';
import { Modal, btn } from './ui';

type Row = { id: string; title: string; line: string };
const titleCase = (x: string) => x.toLowerCase().replace(/(^|[\s/(-])(\w)/g, (_m, p, c) => p + c.toUpperCase());
const quote = (q: string) => `“${String(q ?? '').trim()}”`;
const std = (id: string) => STANDARD_DOCS[id]?.label ?? id;

export function OperatedCard({ core, standards, library, onSelect }: {
  core: TemplateDraft; standards: readonly string[]; library?: OperateLibrary | null; onSelect: (s: { systemId: string | null; nodeId: string | null }) => void;
  /** Kept for the page's call; the card no longer edits. */
  change?: unknown; author?: unknown; readOnly?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const docs = { ...STANDARD_DOCS, ...(library?.docs ?? {}) };
  const names = standards.filter(s => docs[s]).map(s => `${docs[s].label} ${docs[s].version}`);
  const { rows, required, startsNot, on } = useMemo(() => {
    const rows: Row[] = [];
    let required = 0, startsNot = 0, on = 0;
    const walk = (n: TemplateNode) => {
      if (n.kind === 'component' && !n.pointsTo) {
        const s = operateOf(n as { operate?: unknown });
        const v = (n as { operate?: any }).operate ?? {};
        if (s.asked) {
          if (s.required) required++; else if (s.startsAs === 'not_operated') startsNot++; else on++;
          const loc = locate(core.tree, n.id);
          const title = loc ? [loc.system.label, n.label].filter((x, i, a) => i === 0 || x !== a[0]).map(titleCase).join(' › ') : n.label;
          const reqs: { standard: string; ref: string; quote: string }[] = Array.isArray(v.required) ? v.required : [];
          const line = reqs.length ? `Required by ${reqs.map(r => `${std(r.standard)} ${r.ref}: ${quote(r.quote)}`).join(' · ')}`
            : s.startsAs === 'not_operated' ? `Starts Not operated: ${quote(s.startsReason ?? '')}. Inspectors can still test it.`
            : 'Switched on by your company';
          rows.push({ id: n.id, title, line });
        }
      }
      (n.children ?? []).forEach(walk);
    };
    core.tree.systems.forEach(walk);
    return { rows, required, startsNot, on };
  }, [core.tree]);

  // THE NOTICE: the latest change Ledrix applied by itself, until dismissed on this computer.
  const auto = [...core.log].reverse().find(c => String(c.id).startsWith('operate-auto-'));
  const key = auto ? `operated:${core.templateId}:${auto.id}` : '';
  const [dismissed, setDismissed] = useState(true);
  useEffect(() => { setDismissed(!key || noticeDismissed(key)); }, [key]);
  const dismiss = () => { dismissNotice(key); setDismissed(true); };
  // The first time is "applied your standards"; a later one is a standard's new version.
  const updated = core.log.filter(c => String(c.id).startsWith('operate-auto-')).length > 1;

  const what = [required ? `${required} item${required === 1 ? '' : 's'} required by your standards` : '', startsNot ? `${startsNot} start Not operated` : '',
    on ? `${on} switched on by you` : ''].filter(Boolean).join(' · ');

  return (
    <div className="rounded-xl border border-hairline bg-surface px-4 py-3 text-sm">
      <div className="flex items-baseline justify-between gap-2">
        <p className="font-semibold text-ink">Operated</p>
        <p className="text-xs text-muted">{names.length ? `Standards: ${names.join(' · ')}` : 'No association standard picked'}</p>
      </div>
      <p className="mt-1 text-body">{what ? `${what}${required || startsNot ? ' · applied by Ledrix' : ''}` : 'No items ask inspectors whether they operated them yet.'}</p>
      {rows.length > 0 && <button className="mt-1 text-xs font-semibold text-accent-ink hover:underline" onClick={() => setOpen(true)}>View the list ›</button>}
      {!names.length && <p className="mt-2 text-xs text-muted">Pick InterNACHI or ASHI in your company’s standards and Ledrix applies what they require. You can switch Operated on for any item yourself.</p>}
      {auto && !dismissed && (
        <div className="mt-3 flex items-start gap-3 rounded-lg border border-accent/30 bg-accent/5 px-3 py-2.5 text-xs">
          <p className="min-w-0 flex-1 text-body">
            <span className="font-semibold text-ink">{updated ? `${names.join(' · ')} updated · ` : 'Ledrix applied your standards · '}{auto.entries.length} item{auto.entries.length === 1 ? '' : 's'} {updated ? 'changed' : 'set'} · applied</span><br />
            {new Date(auto.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })} · goes live when you publish ·{' '}
            <button className="font-semibold text-accent-ink hover:underline" onClick={() => setOpen(true)}>See the list</button>
          </p>
          <button className={btn.ghost + ' text-xs'} onClick={dismiss}>Dismiss</button>
        </div>
      )}
      <Modal open={open} wide title="Operated · what your standards require" onClose={() => setOpen(false)}
        footer={<p className="text-[11px] text-muted">Applied by Ledrix from {names.join(' and ') || 'your standards'}. Proof photos, checklists and reasons are set on each item.</p>}>
        <div className="space-y-2">
          {rows.map(r => (
            <div key={r.id} className="rounded-xl border border-hairline bg-surface px-3 py-2.5">
              <button className="text-left text-sm font-semibold text-ink hover:underline" onClick={() => { const loc = locate(core.tree, r.id); setOpen(false); if (loc) onSelect({ systemId: loc.system.id, nodeId: r.id }); }}>{r.title}</button>
              <p className="mt-0.5 text-xs leading-relaxed text-body">{r.line}</p>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
