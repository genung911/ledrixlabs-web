'use client';

// GFCI / AFCI, area by area, on the website (ledrix-app DECISIONS 2026-12-21 "GFCI and AFCI split", mockup
// BYGkjqoABYQkN3awbf2Gcw). The same per-area Yes / No the phone keeps, through the phones' own server function
// (put_inspection_values) and rules (lib/scope/core/taxonomy/protectionAreas.ts, copied byte for byte). The item's answer is
// derived from the areas ("Partial · 6 of 8 protected"), never picked. Shown on the Scope checklist under the item's system,
// and beside a finding filed on GFCI or AFCI Protection. Findings are added on the phone (Add finding on a No).
import { useCallback, useEffect, useState } from 'react';
import { loadHouseFacts, loadTemplate, loadValues, putValue } from '@/lib/scope/api';
import { protectionViewOf, sectionAccess, valueMapOf, type ProtectionAreaView, type TeamLike, type ValueMap } from '@/lib/scope/model';
import type { TemplateNode } from '@/lib/scope/core/templates/InspectionTemplate';
import type { EditLock } from './FindingEditor';

type Loaded = { template: { systems?: TemplateNode[] } | null; values: ValueMap; house: Record<string, unknown> | null };

export function ProtectionAreas({ inspectionId, nodeId, team, lock, onChanged }: {
  inspectionId: string; nodeId: string; team: TeamLike; lock: EditLock; onChanged?: () => void;
}) {
  const [data, setData] = useState<Loaded | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const [template, rows, house] = await Promise.all([loadTemplate(inspectionId), loadValues(inspectionId), loadHouseFacts(inspectionId)]);
      setData({ template: template as Loaded['template'], values: valueMapOf(rows), house });
    } catch { setData(null); }
  }, [inspectionId]);
  useEffect(() => { void load(); }, [load]);

  const view = data ? protectionViewOf(data.template, data.values, nodeId, { extras: data.house, inMain: true }) : null;
  if (!view) return null;
  const editable = sectionAccess(team, view.section) === 'edit' && !lock.heldBy;

  const put = async (key: string, label: string, value: string, seq: number | null): Promise<boolean> => {
    const lease = await lock.ensure();
    if (!lease) return false;
    const r = await putValue(inspectionId, { key, kind: 'spec', section: view.section, value: { label, value }, baseSeq: seq });
    if (r.kind === 'saved') return true;
    setNote(r.kind === 'refused' && r.reason === 'changed' ? 'Someone changed this on their phone first. Theirs is showing now.'
      : r.kind === 'refused' ? 'The server didn’t take that answer. Reload and try again.' : r.message);
    return false;
  };
  const answer = async (rows: ProtectionAreaView[], v: 'Yes' | 'No' | '') => {
    setBusy(rows.map(r => r.key).join(',')); setNote(null);
    try { for (const r of rows) if (!(await put(r.storeKey, `${view.node.label} · ${r.label}`, v, r.seq))) break; }
    finally { setBusy(null); await load(); onChanged?.(); }
  };
  const addArea = async (id: string) => {
    if (!id) return;
    setBusy('add'); setNote(null);
    try { await put(view.added.key, `${view.node.label} · areas added`, [...view.added.list, id].join(', '), view.added.seq); }
    finally { setBusy(null); await load(); onChanged?.(); }
  };
  const tone = view.summary.state === 'all' ? 'text-emerald-700 dark:text-emerald-400'
    : view.summary.state === 'partial' || view.summary.state === 'none' ? 'text-amber-700 dark:text-amber-400' : 'text-muted';

  return (
    <section aria-label={`${view.node.label} areas`} className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 px-1">
        <h3 className="mr-auto text-sm text-muted">{view.node.label} · <span className={`font-semibold ${tone}`}>{view.summary.head}</span></h3>
        <button type="button" disabled={!editable || !!busy} onClick={() => void answer(view.rows, 'Yes')}
          className="rounded-full border border-emerald-600 px-3 py-1 text-sm font-semibold text-emerald-700 hover:bg-emerald-600/10 disabled:opacity-50 dark:text-emerald-400">All protected</button>
        {view.kind === 'afci' && (
          <button type="button" disabled={!editable || !!busy} onClick={() => void answer(view.rows, 'No')}
            className="rounded-full border border-amber-600 px-3 py-1 text-sm font-semibold text-amber-700 hover:bg-amber-600/10 disabled:opacity-50 dark:text-amber-400">None found</button>
        )}
      </div>
      <ul className="overflow-hidden rounded-xl border border-hairline bg-surface divide-y divide-hairline">
        {view.rows.map(r => (
          <li key={r.key} className="flex items-center gap-2 px-4 py-2.5 text-sm">
            <span className="min-w-0 flex-1">
              <span className="block text-ink">{r.label}</span>
              <span className={`block text-xs ${r.answer === 'No' ? 'text-amber-700 dark:text-amber-400' : 'text-muted'}`}>{r.line}{r.answer === 'No' ? ` · ${r.required === false ? 'an upgrade recommendation' : 'add the finding on the phone'}` : ''}</span>
            </span>
            {(['Yes', 'No'] as const).map(v => {
              const on = r.answer === v;
              return (
                <button key={v} type="button" aria-pressed={on} disabled={!editable || !!busy} onClick={() => void answer([r], on ? '' : v)}
                  className={`w-12 rounded-lg border py-1 text-sm ${on ? (v === 'Yes' ? 'border-emerald-600 bg-emerald-600/10 font-semibold text-emerald-700 dark:text-emerald-400' : 'border-amber-600 bg-amber-600/10 font-semibold text-amber-700 dark:text-amber-400') : 'border-hairline text-muted hover:bg-ink/5'} disabled:cursor-default disabled:opacity-60`}>{v}</button>
              );
            })}
          </li>
        ))}
        {!view.rows.length && <li className="px-4 py-2.5 text-sm text-muted">No areas listed.</li>}
      </ul>
      <div className="flex flex-wrap items-center gap-2 px-1 text-xs text-muted">
        {view.offers.length > 0 && editable && (
          <select aria-label="Add an area" value="" disabled={!!busy} onChange={e => void addArea(e.target.value)}
            className="rounded-full border border-hairline bg-surface px-3 py-1 text-sm text-ink">
            <option value="">+ Area</option>
            {view.offers.map(a => <option key={a.id} value={a.id}>{a.label}</option>)}
          </select>
        )}
        <span>Dates are national code years; the company can change them for its state. Year built comes from Property.</span>
        {!editable && <span>View only.</span>}
      </div>
      {note && <p role="status" className="rounded-xl bg-amber-600/10 px-3 py-2 text-sm text-ink">{note}</p>}
    </section>
  );
}
