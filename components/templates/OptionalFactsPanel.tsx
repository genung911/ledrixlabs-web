'use client';

// OPTIONAL FACTS (owner 2026-12-12: "If it's in the template, it's required. I think a list of items the company has made
// optional … would be a better setup"; mockup https://claude.ai/artifact/X8H5XogsUaBK1qkV3MfgDq, "Approved"). Every fact in
// the template must be answered before a report is sent — except these: asked on the phone, shown grey "Optional", never
// counted "to answer" and never holding Send. Stored on the field itself (templateOps ATTR_FIELDS.optional, which the phone
// already honours: scopeRules.factFieldsOf). "Made optional by": Ledrix's default template marks it, or the company did.
import { useMemo, useState } from 'react';
import type { InspectionTemplate, TemplateNode } from '@/lib/templateBuilder/core/InspectionTemplate';
import type { TemplateOp } from '@/lib/templateBuilder/core/templateOps';
import ledrixDefault from '@/lib/templates/baselines/ledrixDefault.json';
import { btn, field } from './ui';

type Fact = { nodeId: string; attrId: string; fact: string; where: string; optional: boolean; ledrix: boolean };

const isInstance = (id: string) => /~i\d+$/.test(id);

/** Every field the template asks, with where it sits ("Heating › Heating Plant"). */
export function factsOf(tree: InspectionTemplate, ledrixOptional: ReadonlySet<string>): Fact[] {
  const out: Fact[] = [];
  const walk = (n: TemplateNode, trail: string[]) => {
    if (isInstance(n.id)) return;
    for (const a of (n.attributes ?? []) as { id: string; label?: string; optional?: boolean }[]) {
      if (!a?.id || a.id.startsWith('__')) continue;
      const key = `${n.id}|${a.id}`;
      const fact = a.label && a.label !== n.label ? a.label : n.label;
      out.push({ nodeId: n.id, attrId: a.id, fact, where: [...trail, n.label].filter((x, i, xs) => x !== xs[i - 1]).join(' › '),
        optional: a.optional === true, ledrix: ledrixOptional.has(key) });
    }
    for (const c of n.children ?? []) walk(c, [...trail, n.label]);
  };
  for (const s of tree.systems ?? []) for (const c of s.children ?? []) walk(c, [s.label]);
  return out;
}

/** The fields Ledrix's own default template marks optional. */
function ledrixOptionalSet(): Set<string> {
  const out = new Set<string>();
  const walk = (n: { id: string; attributes?: { id: string; optional?: boolean }[]; children?: unknown[] }) => {
    for (const a of n.attributes ?? []) if (a?.optional === true) out.add(`${n.id}|${a.id}`);
    for (const c of (n.children ?? []) as typeof n[]) walk(c);
  };
  for (const s of ((ledrixDefault as { systems?: unknown[] }).systems ?? []) as Parameters<typeof walk>[0][]) walk(s);
  return out;
}

export function OptionalFactsPanel({ tree, onOps, disabled }: { tree: InspectionTemplate; onOps: (o: TemplateOp[]) => boolean; disabled: boolean }) {
  const ledrixOpt = useMemo(ledrixOptionalSet, []);
  const facts = useMemo(() => factsOf(tree, ledrixOpt), [tree, ledrixOpt]);
  const optional = facts.filter(f => f.optional);
  const counted = facts.filter(f => !f.optional);
  const [pick, setPick] = useState('');
  const set = (f: Fact, on: boolean) => onOps([{ op: 'setAttributeField', nodeId: f.nodeId, attrId: f.attrId, field: 'optional', value: on ? true : null } as TemplateOp]);

  return (
    <div className="flex flex-col gap-3">
      <p className="max-w-3xl text-sm text-body">Every fact in this template must be answered before a report is sent, except these. Inspectors are still asked them; they show as Optional and never hold Send.</p>
      <div className="overflow-x-auto rounded-xl border border-hairline bg-surface">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr className="border-b border-hairline text-left text-[11px] font-semibold uppercase tracking-wide text-muted">
              <th className="px-4 py-2.5 font-semibold">Fact</th>
              <th className="px-4 py-2.5 font-semibold">System › item</th>
              <th className="px-4 py-2.5 font-semibold">Made optional by</th>
              <th className="px-4 py-2.5"><span className="sr-only">Change</span></th>
            </tr>
          </thead>
          <tbody>
            {optional.length ? optional.map(f => (
              <tr key={`${f.nodeId}|${f.attrId}`} className="border-b border-hairline last:border-b-0">
                <td className="px-4 py-2.5 font-semibold text-ink">{f.fact}</td>
                <td className="px-4 py-2.5 text-body">{f.where}</td>
                <td className="px-4 py-2.5 text-body">{f.ledrix ? 'Ledrix default' : 'Your company'}</td>
                <td className="px-4 py-2.5 text-right">
                  <button className={btn.secondary + ' !px-3 !py-1 text-xs'} disabled={disabled} onClick={() => set(f, false)}
                    aria-label={`Make ${f.fact} (${f.where}) count`}>Make it count</button>
                </td>
              </tr>
            )) : (
              <tr><td colSpan={4} className="px-4 py-4 text-sm text-muted">Nothing is optional: every fact must be answered before sending.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select className={`${field} max-w-md`} value={pick} disabled={disabled} onChange={e => setPick(e.target.value)} aria-label="A fact to make optional">
          <option value="">Choose a fact…</option>
          {counted.map(f => <option key={`${f.nodeId}|${f.attrId}`} value={`${f.nodeId}|${f.attrId}`}>{f.where} · {f.fact}</option>)}
        </select>
        <button className={btn.primary} disabled={disabled || !pick} onClick={() => {
          const f = counted.find(x => `${x.nodeId}|${x.attrId}` === pick);
          if (f && set(f, true)) setPick('');
        }}>+ Make a fact optional</button>
      </div>
      <p className="text-xs text-muted">Saved with the template. Each new inspection keeps the template it started with.</p>
    </div>
  );
}
