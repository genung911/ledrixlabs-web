'use client';

// Things Ledrix watches for (owner 2026-12-22, mockup https://claude.ai/artifact/92dp4jmYi5MFrjqyawLAuL board 4 — "On the
// website with the template" · "Add all listed. I will need to go through and decide limitation or inspect"). Each thing the
// template does not hold — a sauna, a pool, an EV charger — is Inspect (Review offers it as an item of its section),
// Limitation (that item, carrying this sentence) or Off. Every change goes through `onChange` with the whole list; an empty
// value means Ledrix's list (lib/templates/watchFeatures), and the first change makes it this template's own.
import { useState } from 'react';
import { LEDRIX_WATCH_FEATURES, type WatchFeature, type WatchFeatureMode } from '@/lib/templates/watchFeatures';
import { btn, field } from './ui';

const inline = field.replace(/\bw-full\b\s*/, '');
const MODES: { m: WatchFeatureMode; label: string }[] = [{ m: 'inspect', label: 'Inspect' }, { m: 'limitation', label: 'Limitation' }, { m: 'off', label: 'Off' }];
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 50) || 'thing';

export function WatchFeaturesEditor({ value, sections, onChange, disabled = false }: {
  value: WatchFeature[]; sections: { id: string; label: string }[]; onChange: (list: WatchFeature[]) => void; disabled?: boolean;
}) {
  const own = value.length > 0;
  const list = own ? value : LEDRIX_WATCH_FEATURES;
  const [open, setOpen] = useState<string | null>(null);
  const put = (f: WatchFeature) => onChange(list.map(x => (x.id === f.id ? f : { ...x })));
  const sectionName = (id?: string | null) => sections.find(s => s.id === id)?.label ?? null;
  const counts = { inspect: list.filter(f => f.mode === 'inspect').length, limitation: list.filter(f => f.mode === 'limitation').length };
  return (
    <div className="overflow-hidden rounded-xl border border-hairline" aria-label="Things Ledrix watches for">
      <p className="px-3 py-3 text-sm text-body">Not on your template, but worth a line in the report. When a photo plainly shows one, Review asks your
        inspector: <b className="text-ink">Inspect it</b>, <b className="text-ink">Add limitation</b> or <b className="text-ink">Not there</b>. Your choice here is the big button.</p>
      <p className="border-y border-hairline bg-ground px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
        {list.length} things · {counts.inspect} inspect · {counts.limitation} limitation{!own && ' · Ledrix’s list until you change one'}</p>
      <ul className="divide-y divide-hairline">
        {list.map(f => {
          const where = sectionName(f.section);
          return (
            <li key={f.id} className={`px-3 py-2 ${f.mode === 'off' ? 'opacity-70' : ''}`}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-ink">{f.label}</span>
                  <span className="block text-xs text-muted">
                    {f.mode === 'off' ? 'Off — Ledrix never asks' : `${f.mode === 'inspect' ? 'Inspect' : 'Limitation'}, under ${where ?? '— pick a section'}`}
                    {f.mode === 'limitation' && <> · <button type="button" className="text-accent hover:underline" onClick={() => setOpen(open === f.id ? null : f.id)}>{open === f.id ? 'Hide wording' : 'Wording'}</button></>}
                  </span>
                </span>
                {f.mode !== 'off' && (
                  <select value={f.section ?? ''} disabled={disabled} aria-label={`${f.label}: section`} className={`${inline} px-2 py-1 text-xs`}
                    onChange={e => put({ ...f, section: e.target.value || null })}>
                    <option value="">Pick a section</option>
                    {sections.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
                  </select>
                )}
                <span role="radiogroup" aria-label={`${f.label}: inspect, limitation or off`} className="inline-flex overflow-hidden rounded-lg border border-hairline text-xs">
                  {MODES.map(({ m, label }) => (
                    <button key={m} type="button" role="radio" aria-checked={f.mode === m} disabled={disabled} onClick={() => { if (f.mode !== m) put({ ...f, mode: m }); }}
                      className={`px-2.5 py-1 ${f.mode === m ? 'bg-accent/15 font-semibold text-accent' : 'text-body'} disabled:opacity-50`}>{label}</button>
                  ))}
                </span>
              </div>
              {f.mode === 'limitation' && open === f.id && (
                <Wording text={f.text} disabled={disabled} label={f.label} onText={t => put({ ...f, text: t })} />
              )}
            </li>
          );
        })}
      </ul>
      <AddOwn list={list} sections={sections} disabled={disabled} onAdd={f => onChange([...list.map(x => ({ ...x })), f])} />
      <p className="border-t border-hairline px-3 py-2 text-[11px] text-muted">
        Ledrix looks only for what is on this list, and skips anything your template already has as an item. Either answer adds it to
        the section you pick: <b className="text-body">Inspect</b> as an item to rate, <b className="text-body">Limitation</b> as an item carrying this sentence and the photo.
        Applies to inspections started after you publish.
      </p>
    </div>
  );
}

function Wording({ text, onText, disabled, label }: { text: string; onText: (t: string) => void; disabled: boolean; label: string }) {
  const [v, setV] = useState(text);
  return (
    <textarea value={v} disabled={disabled} rows={2} maxLength={1000} aria-label={`${label} limitation wording`} onChange={e => setV(e.target.value)}
      onBlur={() => { if (!v.trim()) { setV(text); return; } if (v.trim() !== text) onText(v.trim()); }}
      className={`${field} mt-2 w-full py-1.5 text-sm`} />
  );
}

function AddOwn({ list, sections, onAdd, disabled }: { list: WatchFeature[]; sections: { id: string; label: string }[]; onAdd: (f: WatchFeature) => void; disabled: boolean }) {
  const [opened, setOpened] = useState(false);
  const [name, setName] = useState('');
  const [mode, setMode] = useState<'inspect' | 'limitation'>('limitation');
  const [section, setSection] = useState('');
  const add = () => {
    const label = name.trim();
    if (!label) return;
    let id = slug(label); let n = 2;
    while (list.some(f => f.id === id)) id = `${slug(label)}_${n++}`;
    onAdd({ id, label, mode, section: section || null,
      text: `${/^[aeiou]/i.test(label) ? 'An' : 'A'} ${label.toLowerCase()} is present. It was not inspected and is outside the scope of this inspection.` });
    setName(''); setSection(''); setOpened(false);
  };
  if (!opened) return (
    <button type="button" disabled={disabled} className="w-full border-t border-dashed border-hairline px-3 py-2 text-left text-sm text-muted hover:text-ink" onClick={() => setOpened(true)}>+ Add something</button>
  );
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-dashed border-hairline px-3 py-3" aria-label="Add something to watch for">
      <input value={name} onChange={e => setName(e.target.value)} disabled={disabled} maxLength={60} placeholder="What (e.g. Greenhouse)" aria-label="Thing to watch for" className={`${field} min-w-[12rem] flex-1 py-1.5 text-sm`} />
      <select value={mode} onChange={e => setMode(e.target.value as 'inspect' | 'limitation')} disabled={disabled} aria-label="Inspect or limitation" className={`${inline} py-1.5 text-sm`}>
        <option value="limitation">Limitation</option><option value="inspect">Inspect</option>
      </select>
      <select value={section} onChange={e => setSection(e.target.value)} disabled={disabled} aria-label="Section" className={`${inline} py-1.5 text-sm`}>
        <option value="">Pick a section</option>
        {sections.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
      </select>
      <button type="button" className={btn.ghost + ' px-3 py-1.5 text-xs'} onClick={() => setOpened(false)}>Cancel</button>
      <button type="button" className={btn.secondary + ' px-3 py-1.5 text-xs'} disabled={disabled || !name.trim()} onClick={add}>Add</button>
    </div>
  );
}
