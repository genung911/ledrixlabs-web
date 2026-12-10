'use client';

// OPERATED (owner 2026-12-10, mockup https://claude.ai/artifact/EBFUwodFDB9AbxuY1mzQXs#artboard-Operated, "Approve") — an
// item's Operated settings: whether inspectors must say they operated it, how a new job starts it, a proof photo, a
// checklist for partial tests, the Not-operated reasons. Stored as the item's `operate` (lib/templateBuilder/core/operate,
// a byte-identical copy of the app's). REQUIRED comes only from a standard the company picked and someone ACCEPTED
// (Ledrix's starting answers, reviewed one by one): it can't be switched off here, and each shows its section and quote.
import type { TemplateNode } from '@/lib/templateBuilder/core/InspectionTemplate';
import type { TemplateOp } from '@/lib/templateBuilder/core/templateOps';
import { operateOf, standardLabel, DEFAULT_NOT_OPERATED_REASONS, type OperateDef } from '@/lib/templateBuilder/core/operate';
import { ChipList, Toggle, field } from './ui';

const setOperate = (nodeId: string, value: OperateDef | null): TemplateOp =>
  ({ op: 'setNodeField', nodeId, field: 'operate', value } as TemplateOp);

export function OperatedEditor({ node, onOps, disabled }: { node: TemplateNode; onOps: (o: TemplateOp[]) => boolean; disabled: boolean }) {
  const cur = ((node as TemplateNode & { operate?: OperateDef }).operate ?? {}) as OperateDef;
  const sec = operateOf(node as { operate?: unknown });
  const write = (patch: Partial<OperateDef>) => {
    const next: OperateDef = { ...cur, ...patch };
    for (const k of Object.keys(next) as (keyof OperateDef)[]) if (next[k] === undefined) delete next[k];
    // Nothing left that makes it an Operated item: clear the field rather than store an empty object.
    const empty = !next.required?.length && !next.on;
    onOps([setOperate(node.id, empty ? null : next)]);
  };
  const row = (title: string, hint: string, control: React.ReactNode) => (
    <div className="flex items-center gap-3 px-3 py-3">
      <div className="min-w-0 flex-1"><p className="text-sm font-semibold text-ink">{title}</p><p className="text-xs text-muted">{hint}</p></div>
      {control}
    </div>
  );

  return (
    <div className="space-y-4 px-4 py-4">
      <div className="divide-y divide-hairline overflow-hidden rounded-xl border border-hairline">
        {sec.required
          ? row('Operating', `Required by ${sec.requiredBy.map(standardLabel).join(' and ')} — inspectors say Operated, or Not operated with a reason. It can't be switched off.`, <span aria-hidden className="text-xs text-muted">🔒</span>)
          : row('Operating', 'No standard you picked requires it. Switch on to ask inspectors anyway.',
              <Toggle on={!!cur.on} label="Operating" disabled={disabled} onChange={v => write({ on: v || undefined })} />)}
        {sec.asked && row('Starts as', cur.startsAs === 'not_operated' ? 'Not operated — inspectors can still test it' : 'Not answered — inspectors say which',
          <select className={`${field} w-auto py-1.5`} disabled={disabled} value={cur.startsAs === 'not_operated' ? 'not_operated' : 'unanswered'}
            aria-label="Starts as"
            onChange={e => e.target.value === 'not_operated'
              ? write({ startsAs: 'not_operated', startsReason: cur.startsReason || 'Not tested by home inspectors' })
              : write({ startsAs: undefined, startsReason: undefined })}>
            <option value="unanswered">Not answered</option>
            <option value="not_operated">Not operated</option>
          </select>)}
        {sec.asked && cur.startsAs === 'not_operated' && (
          <div className="px-3 py-3">
            <p className="text-sm font-semibold text-ink">Reason it starts Not operated</p>
            <input className={`${field} mt-2`} disabled={disabled} defaultValue={cur.startsReason ?? ''} aria-label="Reason it starts Not operated"
              onBlur={e => { const v = e.target.value.trim(); if (v && v !== cur.startsReason) write({ startsReason: v }); }} />
          </div>
        )}
        {sec.asked && row('Require a proof photo', cur.proofPhoto ? 'A photo of it running · missing shows in Worth a look, never blocks Send' : 'Off',
          <Toggle on={!!cur.proofPhoto} label="Require a proof photo" disabled={disabled} onChange={v => write({ proofPhoto: v || undefined })} />)}
        {sec.asked && (
          <div className="px-3 py-3">
            <p className="text-sm font-semibold text-ink">Checklist</p>
            <p className="text-xs text-muted">None = one “Operated” answer. Add steps for a partial test (Refrigerator: Temperature checked · Water / ice tested).</p>
            <div className="mt-2"><ChipList values={cur.steps ?? []} addLabel="Add a step" disabled={disabled}
              onChange={v => write({ steps: v.length ? v : undefined })} /></div>
          </div>
        )}
        {sec.asked && (
          <div className="px-3 py-3">
            <p className="text-sm font-semibold text-ink">Not-operated reasons</p>
            <p className="text-xs text-muted">What inspectors pick from when they couldn’t operate it.</p>
            <div className="mt-2"><ChipList values={cur.reasons ?? [...DEFAULT_NOT_OPERATED_REASONS]} addLabel="Add a reason" disabled={disabled}
              onChange={v => write({ reasons: v.length ? v : undefined })} /></div>
          </div>
        )}
      </div>

      {sec.required && (
        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">Required by</p>
          <ul className="space-y-2">
            {(cur.required ?? []).map(r => (
              <li key={r.standard} className="rounded-lg border border-hairline bg-ground px-3 py-2 text-xs text-body">
                <p className="font-semibold text-ink">{standardLabel(r.standard)} {r.ref} <span className="font-normal text-muted">· version {r.version}</span></p>
                <p className="mt-1">“{r.quote}”</p>
                <p className="mt-1 text-muted">Accepted {r.acceptedAt.slice(0, 10)}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
