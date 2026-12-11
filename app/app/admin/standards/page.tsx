'use client';

// STANDARDS — Ledrix admin only (owner 2026-12-10, mockup EBFUwodFDB9AbxuY1mzQXs#artboard-StandardsWatch panel 1, "Approved";
// #178). What Ledrix's Operated library cites, what the monthly check found, and the two decisions that are the admin's:
// approve a new version (it becomes what templates apply), and send the owners' notice. Runs as the signed-in admin under
// the tables' row-level security (is_ledrix_admin); the notice goes through /api/standards-notify.
import { useCallback, useEffect, useState } from 'react';
import { workspace } from '@/lib/workspace/client';
import { Page, PageHeader, Loading, ErrorBox } from '@/components/workspace/ui';

type Version = { id: string; standard: string; version: string; label: string; source: string; entries: Array<{ items: string[]; answer: string; ref: string; quote: string; basis?: string; reason?: string }>; status: string; approved_at: string | null };
type Check = { id: string; standard: string; checked_at: string; changed: boolean; changes: Array<{ ref: string; before?: string; note: string }> | null; decision: string | null; owners_notified_at: string | null; error: string | null; source_url: string };
const LABEL: Record<string, string> = { internachi_sop: 'InterNACHI', ashi_sop: 'ASHI' };
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '');
const btn = 'rounded-lg px-3 py-1.5 text-sm font-semibold disabled:opacity-50';

export default function StandardsAdminPage() {
  const [state, setState] = useState<'loading' | 'denied' | 'ready' | { error: string }>('loading');
  const [versions, setVersions] = useState<Version[]>([]);
  const [checks, setChecks] = useState<Check[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ standard: string; checkId: string | null; version: string; json: string } | null>(null);
  const [notice, setNotice] = useState<{ standard: string; checkId: string | null; summary: string } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const a = await workspace.rpc('is_ledrix_admin');
    if (a.error) { setState({ error: a.error.message }); return; }
    if (!a.data) { setState('denied'); return; }
    const [v, c] = await Promise.all([
      workspace.from('operate_library_versions').select('id, standard, version, label, source, entries, status, approved_at').order('created_at', { ascending: false }),
      workspace.from('standard_checks').select('id, standard, checked_at, changed, changes, decision, owners_notified_at, error, source_url').order('checked_at', { ascending: false }).limit(24),
    ]);
    if (v.error || c.error) { setState({ error: (v.error ?? c.error)!.message }); return; }
    setVersions((v.data ?? []) as Version[]); setChecks((c.data ?? []) as Check[]); setState('ready');
  }, []);
  useEffect(() => { void load(); }, [load]);

  const published = (std: string) => versions.find(v => v.standard === std && v.status === 'published') ?? null;

  async function decide(checkId: string, decision: 'not_relevant') {
    setBusy(true); setMsg(null);
    const { data: u } = await workspace.auth.getUser();
    const r = await workspace.from('standard_checks').update({ decision, decided_by: u.user?.id, decided_at: new Date().toISOString() }).eq('id', checkId);
    setBusy(false); setMsg(r.error ? r.error.message : 'Marked not relevant.'); void load();
  }

  async function approve() {
    if (!editing) return;
    let entries: unknown;
    try { entries = JSON.parse(editing.json); } catch { setMsg('The entries are not valid JSON.'); return; }
    if (!Array.isArray(entries) || !entries.every(e => e && Array.isArray(e.items) && typeof e.ref === 'string' && typeof e.quote === 'string' && (e.answer === 'required' || e.answer === 'starts_not_operated'))) {
      setMsg('Each entry needs items, answer (required / starts_not_operated), ref and quote.'); return;
    }
    const cur = published(editing.standard);
    if (cur && cur.version === editing.version.trim()) { setMsg('Give the new version its own name (for example its effective date).'); return; }
    setBusy(true); setMsg(null);
    const { data: u } = await workspace.auth.getUser();
    const me = u.user?.id;
    if (cur) { const r = await workspace.from('operate_library_versions').update({ status: 'retired' }).eq('id', cur.id); if (r.error) { setBusy(false); setMsg(r.error.message); return; } }
    const ins = await workspace.from('operate_library_versions').insert({ standard: editing.standard, version: editing.version.trim(), label: LABEL[editing.standard] ?? editing.standard,
      source: cur?.source ?? '', entries, status: 'published', approved_by: me, approved_at: new Date().toISOString() }).select('id').maybeSingle();
    if (ins.error) {
      if (cur) await workspace.from('operate_library_versions').update({ status: 'published' }).eq('id', cur.id);   // put it back
      setBusy(false); setMsg(ins.error.message); return;
    }
    if (editing.checkId) await workspace.from('standard_checks').update({ decision: 'approved', decided_by: me, decided_at: new Date().toISOString(), draft_version_id: (ins.data as { id: string }).id }).eq('id', editing.checkId);
    const std = editing.standard, checkId = editing.checkId;
    setEditing(null); setBusy(false); setMsg(`${LABEL[std]} ${editing.version.trim()} is published. Templates on it update when their owners open them.`);
    setNotice({ standard: std, checkId, summary: '' });
    void load();
  }

  async function sendNotice() {
    if (!notice) return;
    setBusy(true); setMsg(null);
    const { data: s } = await workspace.auth.getSession();
    const r = await fetch('/api/standards-notify', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.session?.access_token ?? ''}` },
      body: JSON.stringify({ standard: notice.standard, checkId: notice.checkId, summary: notice.summary }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) { setMsg(j.error ?? 'The notice could not be sent.'); return; }
    setNotice(null); setMsg(`Sent to ${j.sent} owner${j.sent === 1 ? '' : 's'} (${j.companies} compan${j.companies === 1 ? 'y' : 'ies'} on ${LABEL[notice.standard]}).`); void load();
  }

  if (state === 'loading') return <Page><Loading /></Page>;
  if (state === 'denied') return <Page><PageHeader title="Standards" /><p className="text-sm text-body">Only Ledrix admins can open this page.</p></Page>;
  if (typeof state === 'object') return <Page><ErrorBox message={state.error} onRetry={() => void load()} /></Page>;

  return (
    <Page>
      <PageHeader title="Standards" subtitle="What Ledrix’s Operated library cites. Checked monthly; nothing reaches companies until you approve." />
      {msg && <p role="status" className="mb-4 rounded-lg border border-hairline bg-surface px-3 py-2 text-sm text-ink">{msg}</p>}

      <div className="mb-6 overflow-hidden rounded-xl border border-hairline bg-surface">
        {Object.keys(LABEL).map((std, i) => {
          const p = published(std), last = checks.find(c => c.standard === std);
          const pending = checks.find(c => c.standard === std && c.changed && !c.decision);
          return (
            <div key={std} className={`px-4 py-3 ${i ? 'border-t border-hairline' : ''} ${pending ? 'bg-amber-50' : ''}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-semibold text-ink">{LABEL[std]} SOP <span className="font-normal text-muted">· {p ? `${p.version} · ${p.entries.length} entries · approved ${when(p.approved_at)}` : 'nothing published'}</span></p>
                <p className={`text-sm ${pending ? 'font-semibold text-amber-700' : 'text-muted'}`}>
                  {pending ? 'Changed · needs you' : last ? (last.error ? `Could not check · ${when(last.checked_at)}` : `✓ No change · checked ${when(last.checked_at)}`) : 'Not checked yet'}</p>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {p && <button className={`${btn} border border-hairline text-ink`} onClick={() => setOpen(open === std ? null : std)}>{open === std ? 'Hide entries' : 'View entries'}</button>}
                {p && <button className={`${btn} border border-hairline text-ink`} onClick={() => setEditing({ standard: std, checkId: pending?.id ?? null, version: '', json: JSON.stringify(p.entries, null, 2) })}>New version…</button>}
                {p && <button className={`${btn} border border-hairline text-ink`} onClick={() => setNotice({ standard: std, checkId: null, summary: '' })}>Notify owners…</button>}
              </div>
              {open === std && p && (
                <div className="mt-3 space-y-2">
                  {p.entries.map((e, k) => (
                    <div key={k} className="rounded-lg border border-hairline px-3 py-2 text-xs text-body">
                      <span className="font-semibold text-ink">{e.ref}</span> · {e.answer === 'required' ? 'Required' : `Starts Not operated (${e.reason ?? ''})`}{e.basis === 'definition' ? ' · from its definition of inspect' : ''}
                      <br />“{e.quote}”<br /><span className="text-muted">{e.items.join(', ')}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">Checks</h2>
      <div className="space-y-2">
        {checks.length === 0 && <p className="text-sm text-muted">No checks yet. The first runs on the 1st of the month.</p>}
        {checks.map(c => (
          <div key={c.id} className="rounded-xl border border-hairline bg-surface px-4 py-3 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-semibold text-ink">{LABEL[c.standard]} · {when(c.checked_at)}</p>
              <p className="text-xs text-muted">{c.error ? 'Could not check' : c.changed ? (c.decision === 'approved' ? 'Approved' : c.decision === 'not_relevant' ? 'Not relevant' : 'Changed') : 'No change'}{c.owners_notified_at ? ` · owners told ${when(c.owners_notified_at)}` : ''}</p>
            </div>
            {c.error && <p className="mt-1 text-xs text-muted">{c.error}</p>}
            {(c.changes ?? []).map((x, k) => <p key={k} className="mt-1 text-xs text-body">{x.ref ? <b>{x.ref} · </b> : null}{x.note}{x.before ? <> Was: “{x.before}”</> : null}</p>)}
            {c.changed && !c.decision && (
              <div className="mt-2 flex flex-wrap gap-2">
                <button className={`${btn} bg-accent text-white`} disabled={busy} onClick={() => { const p = published(c.standard); setEditing({ standard: c.standard, checkId: c.id, version: '', json: JSON.stringify(p?.entries ?? [], null, 2) }); }}>Update the library…</button>
                <button className={`${btn} border border-hairline text-ink`} disabled={busy} onClick={() => void decide(c.id, 'not_relevant')}>Not relevant</button>
              </div>
            )}
          </div>
        ))}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-auto rounded-2xl bg-surface p-5">
            <p className="text-lg font-bold text-ink">New {LABEL[editing.standard]} version</p>
            <p className="mt-1 text-sm text-body">Edit the entries to match the new standard (section, quote word for word, the items). Approving publishes it: templates on {LABEL[editing.standard]} take it the next time their owner opens them.</p>
            <label className="mt-3 block text-xs font-semibold text-muted">Version (for example the effective date, 2027-01-01)</label>
            <input className="mt-1 w-full rounded-lg border border-hairline px-3 py-2 text-sm" value={editing.version} onChange={e => setEditing({ ...editing, version: e.target.value })} />
            <label className="mt-3 block text-xs font-semibold text-muted">Entries</label>
            <textarea className="mt-1 h-80 w-full rounded-lg border border-hairline px-3 py-2 font-mono text-xs" value={editing.json} onChange={e => setEditing({ ...editing, json: e.target.value })} />
            <div className="mt-3 flex gap-2">
              <button className={`${btn} bg-accent text-white`} disabled={busy || editing.version.trim().length < 4} onClick={() => void approve()}>Approve · publish</button>
              <button className={`${btn} border border-hairline text-ink`} onClick={() => setEditing(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {notice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-xl rounded-2xl bg-surface p-5">
            <p className="text-lg font-bold text-ink">Notify owners on {LABEL[notice.standard]}</p>
            <p className="mt-1 text-sm text-body">One email to each owner of a company whose templates follow {LABEL[notice.standard]}. Say what changed for Operated, in a line or two.</p>
            <textarea className="mt-3 h-28 w-full rounded-lg border border-hairline px-3 py-2 text-sm" placeholder="For example: section numbers and wording updated for ASHI 2027; every item stays required." value={notice.summary} onChange={e => setNotice({ ...notice, summary: e.target.value })} />
            <div className="mt-3 flex gap-2">
              <button className={`${btn} bg-accent text-white`} disabled={busy} onClick={() => void sendNotice()}>Send</button>
              <button className={`${btn} border border-hairline text-ink`} onClick={() => setNotice(null)}>Not now</button>
            </div>
          </div>
        </div>
      )}
    </Page>
  );
}
