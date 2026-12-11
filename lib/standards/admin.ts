// The Ledrix admin's standards actions, in the browser as the signed-in admin (owner 2026-12-10, #178). Every write here is
// allowed by the tables' row-level security only for a Ledrix admin (is_ledrix_admin); the page (app/app/admin/standards)
// only calls these. The owners' notice goes through the server route, which checks the admin again.
import { workspace } from '@/lib/workspace/client';

export type LibraryEntry = { items: string[]; answer: string; ref: string; quote: string; basis?: string; reason?: string };
export type LibraryVersion = { id: string; standard: string; version: string; label: string; source: string; entries: LibraryEntry[]; status: string; approved_at: string | null };
export type StandardCheck = { id: string; standard: string; checked_at: string; changed: boolean; changes: Array<{ ref: string; before?: string; note: string }> | null;
  decision: string | null; owners_notified_at: string | null; error: string | null; source_url: string };

export async function amLedrixAdmin(): Promise<boolean> {
  const a = await workspace.rpc('is_ledrix_admin');
  if (a.error) throw new Error(a.error.message);
  return !!a.data;
}

export async function loadStandards(): Promise<{ versions: LibraryVersion[]; checks: StandardCheck[] }> {
  const [v, c] = await Promise.all([
    workspace.from('operate_library_versions').select('id, standard, version, label, source, entries, status, approved_at').order('created_at', { ascending: false }),
    workspace.from('standard_checks').select('id, standard, checked_at, changed, changes, decision, owners_notified_at, error, source_url').order('checked_at', { ascending: false }).limit(24),
  ]);
  if (v.error || c.error) throw new Error((v.error ?? c.error)!.message);
  return { versions: (v.data ?? []) as LibraryVersion[], checks: (c.data ?? []) as StandardCheck[] };
}

async function me(): Promise<string | undefined> { const { data } = await workspace.auth.getUser(); return data.user?.id; }

export async function markNotRelevant(checkId: string): Promise<string | null> {
  const r = await workspace.from('standard_checks').update({ decision: 'not_relevant', decided_by: await me(), decided_at: new Date().toISOString() }).eq('id', checkId);
  return r.error?.message ?? null;
}

/** Publish a new version: the current one is retired first (one published per standard), and put back if the new one fails. */
export async function publishVersion(args: { standard: string; label: string; version: string; entries: LibraryEntry[]; current: LibraryVersion | null; checkId: string | null }): Promise<string | null> {
  const who = await me();
  const { current } = args;
  if (current) { const r = await workspace.from('operate_library_versions').update({ status: 'retired' }).eq('id', current.id); if (r.error) return r.error.message; }
  const ins = await workspace.from('operate_library_versions').insert({ standard: args.standard, version: args.version, label: args.label,
    source: current?.source ?? '', entries: args.entries, status: 'published', approved_by: who, approved_at: new Date().toISOString() }).select('id').maybeSingle();
  if (ins.error) {
    if (current) await workspace.from('operate_library_versions').update({ status: 'published' }).eq('id', current.id);   // put it back
    return ins.error.message;
  }
  if (args.checkId) await workspace.from('standard_checks').update({ decision: 'approved', decided_by: who, decided_at: new Date().toISOString(), draft_version_id: (ins.data as { id: string }).id }).eq('id', args.checkId);
  return null;
}

/** The owners' notice (server route; it checks the admin again). */
export async function notifyOwners(standard: string, checkId: string | null, summary: string): Promise<{ ok: true; sent: number; companies: number } | { ok: false; error: string }> {
  const { data: s } = await workspace.auth.getSession();
  const r = await fetch('/api/standards-notify', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.session?.access_token ?? ''}` },
    body: JSON.stringify({ standard, checkId, summary }) }).catch(() => null);
  const j = r ? await r.json().catch(() => ({})) : {};
  return r?.ok ? { ok: true, sent: Number(j.sent) || 0, companies: Number(j.companies) || 0 } : { ok: false, error: j.error ?? 'The notice could not be sent.' };
}
