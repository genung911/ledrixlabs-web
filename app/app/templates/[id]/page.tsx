'use client';

// The template editor — a workspace with eight sections as TABS under the header (owner 2026-11-05, "Use
// recommendations": the same feel as the CRM's tabs, so the second menu column is gone): Overview · Systems · Building
// Types · Gates · How Many? · Requirements · Report Content · Review & Publish. Publish / Save draft / Discard stay in the
// header on every tab; the template-version box lives on Overview. Systems & Components is the tree (searchable, expandable), the
// selected system or component's workspace (Details · Requirements · Fields · Applicability · Report) or Ask Ledrix,
// and the inspector preview (right).
//
// Everything edits ONE private draft (lib/templates/useDraft): hand edits and accepted Ledrix proposals both go
// through template operations, the preview renders the draft, and nothing reaches the live template until the
// OWNER publishes. Publishing never changes an inspection already started — each keeps its own snapshot.
// BUILDING TYPES (2026-10-24) are a second view of the same draft (components/templates/BuildingTypes): which of the
// template's systems each kind of building starts with. Publishing is refused while they have an error.
// REQUIREMENTS (2026-10-26) can be drafted on items but not published: inspections can't evaluate them yet, so the
// Publish button says why and useDraft.publish refuses as well.
// /app/templates/new?draft=<id> opens a template that isn't published yet.
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useWorkspace } from '@/components/workspace/WorkspaceShell';
import { ErrorBox, Loading } from '@/components/workspace/ui';
import { Banner, Modal, Pill, btn, timeAgo } from '@/components/templates/ui';
import { SystemTree } from '@/components/templates/Tree';
import { NodeWorkspace, type ComponentTab, type Reveal } from '@/components/templates/Workspace';
import { OverviewSection, RequirementsSection, ReportSection, ReviewSection, issueCounts } from '@/components/templates/Sections';
import { publishFixes } from '@/lib/templates/publishFixes';
import { LevelPill } from '@/components/templates/RequirementsEditor';
import { LedrixPanel } from '@/components/templates/LedrixPanel';
import { PhonePreview } from '@/components/templates/PhonePreview';
import { buildingTypeChanges, buildingTypeIssues } from '@/components/templates/BuildingTypes';
import { BuildingLensProvider, BuildingPicker } from '@/components/templates/BuildingLens';
import { buildingsOf } from '@/lib/templates/buildingModel';
import { LimitationsList } from '@/components/templates/GatesPanel';
import { canAuthorTemplates } from '@/lib/templateBuilder/access';
import type { InspectionTemplate } from '@/lib/templateBuilder/core/InspectionTemplate';
import type { TemplateOp } from '@/lib/templateBuilder/core/templateOps';
import { validateTemplate } from '@/lib/templateBuilder/core/templateValidate';
import { applyManual, locate, locateOff } from '@/lib/templates/editorModel';
import { LEVEL_MEANING, REQUIREMENT_LEVELS, levelCounts, pinnedDefaultSet, requirementsOf, unpublishableRequirements } from '@/lib/templates/requirementModel';
import { useDraft } from '@/lib/templates/useDraft';
import { GuidedSetup } from '@/components/templates/GuidedSetup';
import { previewAnswer, typeLayoutOf, type TypeLayout } from '@/lib/templates/typeLayout';
import { rulesFor } from '@/components/templates/phonePreviewModel';
import type { TypeView } from '@/components/templates/EditorParts';
import { TemplateApiError, loadCompanyContext, loadOperateLibrary } from '@/lib/templates/api';
import type { OperateLibrary } from '@/lib/templateBuilder/core/operateLibrary';
import { OperatedCard } from '@/components/templates/OperatedCard';
import { applyLedrixOperate } from '@/lib/templates/operateAuto';
import { forgetPlace, placeKey, readPlace, writePlace } from '@/lib/templates/lastPlace';

type Sel = { systemId: string | null; nodeId: string | null };
type Section = 'overview' | 'systems' | 'report' | 'review';

// A GUIDED BUILDER (owner 2026-11-06, mockup https://claude.ai/artifact/W8UhcgEhYqmY2ZBQpgbKbx, "That all sounds and looks
// good" → "Build and push"): four numbered steps with Back / Next, every one still clickable. Overview is not a step —
// it's the summary a published template opens on. How Many? left the builder (the phone keeps Ledrix's count questions);
// the requirements list is part of Review & Publish (each item's own Requirements tab is where they're set).
// THREE STEPS (owner 2026-11-07, mockup FSTfPJUMmjGDVFqiqneD6o, "Approved" → "Build and push"): Limitations left the
// steps — each system's screen lists its own, under the groups; Review & Publish lists them all once.
const SECTIONS: Array<{ id: Section; label: string; icon: string }> = [
  { id: 'systems', label: 'What you inspect', icon: 'M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5M3 17l9 5 9-5' },
  { id: 'report', label: 'Report', icon: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7' },
  { id: 'review', label: 'Review & Publish', icon: 'M4 12l16-8-6 16-3-7-7-1z' },
];
/** An old place or link to a section that left the steps. */
const sectionOf = (s: string): Section => (s === 'requirements' ? 'review' : s === 'counts' || s === 'gates' ? 'systems' : (['overview', 'systems', 'report', 'review'].includes(s) ? s as Section : 'systems'));

/** Ask Ledrix (the template assistant) is HIDDEN, not deleted (owner 2026-11-05: "hide both" — the tab and, with only one
 *  tab left, the Editor label). Ledrix's suggested parts in each type's list cover "what am I missing?" with no model
 *  call. The panel, /api/template-assistant and lib/templates/assistant.ts stay as they are; flip this to bring it back. */
const ASK_LEDRIX = false;

export default function TemplateEditorPage() {
  const { access } = useWorkspace();
  const params = useParams<{ id: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const templateId = decodeURIComponent(params?.id ?? '');
  const draftId = search?.get('draft') ?? null;
  const author = canAuthorTemplates(access.role);
  const owner = access.role === 'owner';

  if (!access.companyId || !author) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="text-sm font-semibold text-ink">Only a company owner or admin can edit templates.</p>
        <Link href="/app/templates" className="mt-4 inline-block text-sm font-semibold text-accent-ink hover:underline">Back to templates</Link>
      </div>
    );
  }
  return <Editor companyId={access.companyId} templateId={templateId} draftId={draftId} owner={owner}
    me={{ userId: access.userId, role: access.role }} onDone={() => router.push('/app/templates')} />;
}

function Editor({ companyId, templateId, draftId, owner, me, onDone }: {
  companyId: string; templateId: string; draftId: string | null; owner: boolean; me: { userId: string; role: string }; onDone: () => void;
}) {
  const d = useDraft({ companyId, templateId, draftId });
  // OPERATED (2026-12-10): the standards the company picked (company context) — Ledrix's starting answers come from these.
  const [standards, setStandards] = useState<string[]>([]);
  useEffect(() => {
    let on = true;
    loadCompanyContext(companyId).then(r => { if (on && r && r !== 'unavailable') setStandards(r.context.standards); }).catch(() => {});
    // The published library (#178); `undefined` while loading, so nothing is applied from the built-in copy first.
    loadOperateLibrary().then(l => { if (on) setLibrary(l); }).catch(() => { if (on) setLibrary(null); });
    return () => { on = false; };
  }, [companyId]);
  const [library, setLibrary] = useState<OperateLibrary | null | undefined>(undefined);
  const [sel, setSel] = useState<Sel>({ systemId: null, nodeId: null });
  const [section, setSection] = useState<Section>('systems');
  // Steps looked at this visit — a ✓ on the step bar; never a gate (every step stays clickable).
  const [visited, setVisited] = useState<Set<Section>>(() => new Set());
  useEffect(() => { setVisited(v => (v.has(section) ? v : new Set([...v, section]))); }, [section]);
  // The building Systems shows (owner 2026-11-06, mockup HHfBh3wvLanc1CG4UcNxaU): null = the home itself.
  const [building, setBuilding] = useState<string | null>(null);
  const [ctab, setCtab] = useState<ComponentTab>('overview');
  const [typePick, setTypePick] = useState<Record<string, string>>({});
  const [mode, setMode] = useState<'edit' | 'ledrix'>('edit');
  const [view, setView] = useState<'edit' | 'preview'>('edit');
  // GUIDED SETUP (owner 2026-11-14, mockup CRnpRrr8VpZL4s9rzkj3ms): "What you inspect" opens on the guided walk; All
  // settings is today's full editor. Same draft, same edits.
  const [walk, setWalk] = useState<'guided' | 'all'>('guided');
  const [problem, setProblem] = useState<string | null>(null);
  const [dialog, setDialog] = useState<null | 'publish' | 'discard' | 'replace'>(null);
  const [busy, setBusy] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 30_000); return () => clearInterval(t); }, []);

  // WHERE YOU LEFT OFF (owner 2026-11-05): reopening a template puts you back on the system, item, Builder section, tab
  // and type chips you had — remembered on this computer (lib/templates/lastPlace). Restored once, before the draft
  // loads, so the "first system" fallback below never overrides it; ids that no longer exist fall back as usual.
  const pk = placeKey(templateId, draftId);
  const [placeReady, setPlaceReady] = useState(false);
  const restored = useRef(false);
  useEffect(() => {
    const p = readPlace(companyId, pk);
    if (p) { setSel(p.sel); setSection(sectionOf(p.section)); setCtab(p.ctab as ComponentTab); setTypePick(p.typePick ?? {}); }
    restored.current = !!p;
    setPlaceReady(true);
  }, [companyId, pk]);   // eslint-disable-line react-hooks/exhaustive-deps

  const m = d.model;
  const tree = m?.core.tree;
  // A published template with no draft opens on its summary (Overview); anything else on step 1 — unless a place was
  // remembered on this computer.
  const landed = useRef(false);
  useEffect(() => {
    if (landed.current || !placeReady || !m) return;
    landed.current = true;
    if (!restored.current && m.live && !m.hasDraft) setSection('overview');
  }, [placeReady, m]);
  useEffect(() => {
    if (!placeReady || !tree || !m || !sel.systemId) return;
    const sys = tree.systems.find(x => x.id === sel.systemId);
    const node = sel.nodeId ? locate(tree, sel.nodeId)?.node : null;
    const where = section === 'systems' ? [sys?.label, node?.label].filter((x): x is string => !!x) : [SECTIONS.find(x => x.id === section)?.label ?? ''];
    writePlace(companyId, pk, {
      sel, section, ctab, typePick, title: m.core.name, where, at: Date.now(),
      href: templateId === 'new' && draftId ? `/app/templates/new?draft=${encodeURIComponent(draftId)}` : `/app/templates/${encodeURIComponent(templateId)}`,
    });
  }, [placeReady, tree, m, sel, section, ctab, typePick, companyId, pk, templateId, draftId]);
  useEffect(() => { if (tree && !sel.systemId && tree.systems[0]) setSel({ systemId: tree.systems[0].id, nodeId: null }); }, [tree, sel.systemId]);
  // A selection whose item was removed falls back to its system, then to the first system.
  useEffect(() => {
    if (!tree) return;
    // A switched-OFF system, group or item is still there (owner 2026-11-05): it stays selected with its switch Off.
    if (sel.nodeId && !locate(tree, sel.nodeId) && !locateOff(tree, sel.nodeId)) setSel(s => ({ ...s, nodeId: null }));
    if (sel.systemId && !tree.systems.some(s => s.id === sel.systemId) && !locateOff(tree, sel.systemId)) setSel({ systemId: tree.systems[0]?.id ?? null, nodeId: null });
  }, [tree, sel]);

  // BUILT BY TYPE (owner 2026-11-05): each typed system's layout, read from the rules a new inspection would capture from
  // this draft (the preview's own rulesFor), and the type the builder is looking at, per system. The preview follows it.
  const layouts = useMemo(() => {
    const out = new Map<string, TypeLayout>();
    if (!tree) return out;
    const defs = rulesFor(tree);
    for (const s of tree.systems) { const L = typeLayoutOf(tree, s, defs); if (L) out.set(s.id, L); }
    return out;
  }, [tree]);
  const typeViewFor = useCallback((systemId: string | null): TypeView | null => {
    const L = systemId ? layouts.get(systemId) : undefined;
    if (!L || !systemId) return null;
    const want = typePick[systemId];
    const pick = want && (want.startsWith('__') || L.question.values.includes(want)) ? want : L.question.values[0];
    return { layout: L, pick, onPick: v => setTypePick(p => ({ ...p, [systemId]: v })) };
  }, [layouts, typePick]);
  const selView = typeViewFor(sel.systemId);
  // The tree's section rows (a typed system shows only its sections — owner 2026-11-05) scroll the editor to a section.
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const onReveal = useCallback((id: string) => setReveal(r => ({ id, n: (r?.n ?? 0) + 1 })), []);
  const answer = selView ? previewAnswer(selView.layout, selView.pick) : null;

  const readOnly = d.conflict === 'draft' ? 'This draft was saved somewhere else. Reload it to keep editing.'
    : d.conflict === 'base' ? 'The live template changed (for example on a phone) before your first change was saved. Reload to start from the newest version — your unsaved change is not kept.'
    : d.conflict === 'gone' ? 'This draft no longer exists.' : null;

  // OPERATED APPLIES BY ITSELF (owner 2026-12-10, artboard-StandardsWatch "Approved"): what the company's standards require is
  // put on the draft without asking (lib/templates/operateAuto) — once per standards/version, whenever the template opens.
  useEffect(() => {
    if (!m || readOnly || !owner || !standards.length || library === undefined) return;
    const next = applyLedrixOperate(m.core, standards, Date.now(), library);
    if (next) d.change(next);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m?.core.tree, standards.join(','), readOnly, owner, library]);

  const onOps = useCallback((o: TemplateOp[]): boolean => {
    if (!m || readOnly) return false;
    const r = applyManual(m.core, o, me, Date.now());
    if (!r.ok) { setProblem(r.error); return false; }
    setProblem(null); d.change(r.draft); return true;
  }, [m, readOnly, me, d]);

  // Selecting anything opens its rows (2026-11-07: one shape at every level); go() can then pick one of its screens.
  const select = useCallback((s: Sel) => { setSel(s); setMode('edit'); setCtab('overview'); }, []);
  const go = useCallback((s: string, to?: Sel, tab?: ComponentTab) => {
    // 'buildings' (the old Building Types tab, 2026-11-06): Systems, with the first building selected in the strip.
    if (s === 'buildings') { setSection('systems'); setBuilding(tree ? buildingsOf(tree)[0]?.id ?? null : null); return; }
    setSection(sectionOf(s)); if (to) select(to); if (tab) setCtab(tab);
  }, [select, tree]);
  const issues = useMemo(() => (tree ? validateTemplate(tree) : []), [tree]);

  if (d.loadError) return <div className="mx-auto max-w-3xl px-4 py-8"><ErrorBox message={d.loadError} onRetry={d.reload} />
    <Link href="/app/templates" className="mt-4 inline-block text-sm font-semibold text-accent-ink hover:underline">Back to templates</Link></div>;
  if (!m || !tree) return <div className="px-4 py-8"><Loading label="Opening the template…" /></div>;

  const server = m.backend === 'server';
  const isNew = !m.live;
  const nextVersion = (m.live?.rowVersion ?? 0) + 1;
  const status = (() => {
    const saved = d.save.kind === 'saving' ? 'Saving…' : d.save.kind === 'dirty' ? 'Unsaved changes' : d.save.kind === 'saved' ? `Saved ${timeAgo(d.save.at)}`
      : d.save.kind === 'error' ? 'Not saved' : m.hasDraft ? `Saved ${timeAgo(m.server ? Date.parse(m.server.updatedAt) : m.core.updatedAt)}` : '';
    if (isNew) return `New template · not published${saved ? ` · ${saved}` : ''}`;
    if (!m.hasDraft && d.save.kind === 'clean') return server ? `Live · v${m.live!.rowVersion} · editing starts a shared draft` : 'Live · editing starts a draft in this browser';
    const where = server ? `Draft · started from live v${m.server?.basedOnVersion ?? m.live!.rowVersion}` : 'Draft in this browser';
    return saved ? `${where} · ${saved}` : where;
  })();
  const stage = isNew ? 'New' : (m.hasDraft || d.save.kind !== 'clean') ? 'Draft' : 'Live';

  const doPublish = async (replace: boolean) => {
    setBusy(true); setProblem(null);
    try { await d.publish(replace); setDialog(null); onDone(); }
    catch (e) {
      if (e instanceof TemplateApiError && e.reason === 'live_template_changed') setDialog('replace');
      else { setDialog(null); setProblem(e instanceof Error ? e.message : 'The template could not be published.'); }
    } finally { setBusy(false); }
  };
  const doDiscard = async () => {
    setBusy(true);
    try { await d.discard(); forgetPlace(companyId, pk); setDialog(null); if (isNew) onDone(); }
    catch (e) { setProblem(e instanceof Error ? e.message : 'The draft could not be discarded.'); }
    finally { setBusy(false); }
  };

  const bIssues = buildingTypeIssues(tree);
  const bChanges = buildingTypeChanges(m.live?.tree ?? null, tree);
  const reqs = unpublishableRequirements(tree);
  const publishBlock = !server ? 'Publishing turns on with the next Ledrix app update.' : !owner ? 'Only the company owner can publish.'
    : bIssues.errors.length ? `Fix the building types first: ${bIssues.errors[0].message}`
    : reqs.length ? `Not publishable yet — inspections can’t use ${reqs.join('; ')} yet.` : null;
  const canSave = !busy && !readOnly && d.save.kind !== 'clean' && d.save.kind !== 'saved' && d.save.kind !== 'saving';
  const canDiscard = !busy && (m.hasDraft || d.save.kind !== 'clean');
  const canPublish = !publishBlock && !busy && !readOnly && !(!m.hasDraft && d.save.kind === 'clean');
  const counts = issueCounts(issues);
  const fixes = publishFixes(tree, issues, { errors: bIssues.errors.map(i => i.message), warnings: bIssues.warnings.map(i => i.message) });
  const blocking = fixes.filter(f => f.blocks).length;
  const reqTotal = reqs.length ? tree.systems.reduce((a, s) => a + countReqs(s), 0) : 0;

  return (
    <div className="flex min-h-screen flex-col lg:h-screen">
      {/* top bar */}
      <div className="border-b border-hairline bg-surface px-4 py-3 lg:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/app/templates" className={btn.ghost} aria-label="Back to templates">‹ Templates</Link>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-0.5">
            <h1 className="truncate text-lg font-bold tracking-tight text-ink">{m.core.name}</h1>
            <Pill tone={stage === 'Live' ? 'ok' : stage === 'Draft' ? 'neutral' : 'accent'}>{stage}</Pill>
            <p className="w-full truncate text-xs text-muted sm:w-auto" aria-live="polite">{status}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(m.hasDraft || d.save.kind !== 'clean') && <button className={btn.secondary} disabled={busy} onClick={() => setDialog('discard')}>Discard draft</button>}
            {/* The save / publish explanation is a hover note now (owner 2026-11-06: "text that I think can be moved to
                hover notes"), not a line under the title. */}
            <button className={btn.secondary} disabled={!canSave} onClick={() => d.flush()}
              title={`Keeps changes private${server ? ' and shared with your owner and admins' : ' in this browser'}. The live template doesn’t change.`}>Save draft</button>
            <button className={btn.primary} disabled={!canPublish} title={publishBlock ?? 'Changes the live template — for new inspections only.'} onClick={() => setDialog('publish')}>Publish</button>
          </div>
        </div>
        {/* Only what needs doing stays on the page: what to fix before publishing, or why Publish is off. */}
        {(blocking > 0 && !(!server || !owner)) || publishBlock ? (
          <p className="mt-1.5 text-[11px] text-muted">
            {blocking > 0 && !(!server || !owner)
              ? <button className="font-semibold text-accent-ink hover:underline" onClick={() => go('review')}>{blocking} to fix before publishing →</button>
              : publishBlock}
          </p>
        ) : null}
        <div className="flex items-end gap-2">
        <nav aria-label="Template sections" className="-mb-3 mt-2 flex min-w-0 flex-1 gap-1 overflow-x-auto">
          <button type="button" onClick={() => setSection('overview')} aria-current={section === 'overview' ? 'page' : undefined}
            className={`flex shrink-0 items-center whitespace-nowrap border-b-2 px-3 py-2 text-sm ${section === 'overview' ? 'border-accent font-semibold text-ink' : 'border-transparent text-muted hover:text-ink'}`}>Overview</button>
          <span aria-hidden className="mx-1 my-2 w-px shrink-0 bg-hairline" />
          {SECTIONS.map((s, i) => {
            const on = section === s.id;
            const seen = visited.has(s.id) && !on;
            const badge = s.id === 'systems' && bIssues.errors.length ? <span className="h-2 w-2 rounded-full bg-safety" aria-label="needs attention" />
              : s.id === 'review' && (counts.errors || reqs.length) ? <span className="h-2 w-2 rounded-full bg-safety" aria-label="needs attention" /> : null;
            return (
              <button key={s.id} type="button" onClick={() => setSection(s.id)} aria-current={on ? 'page' : undefined}
                className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-sm ${on ? 'border-accent font-semibold text-ink' : 'border-transparent text-muted hover:text-ink'}`}>
                <span className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${seen ? 'bg-accent text-white' : on ? 'border-[1.5px] border-accent text-accent' : 'border-[1.5px] border-hairline'}`}>{seen ? '✓' : i + 1}</span>
                {s.label}{badge}
              </button>
            );
          })}
        </nav>
        {/* Edit / Preview at the end of the tab row (2026-11-06, mockup 28zjLMm9yntyJYgbKHcPbZ) — only where the preview
            column doesn't fit beside the editor, as before. */}
        {section === 'systems' && (
          <div role="tablist" aria-label="How to edit" className="mb-[-6px] inline-flex shrink-0 rounded-lg border border-hairline bg-ground p-0.5">
            {(['guided', 'all'] as const).map(v => <button key={v} role="tab" aria-selected={walk === v} onClick={() => setWalk(v)}
              className={`rounded-md px-2.5 py-0.5 text-xs font-semibold ${walk === v ? 'bg-surface text-ink shadow-sm' : 'text-body'}`}>{v === 'guided' ? 'Guided' : 'All settings'}</button>)}
          </div>
        )}
        {section === 'systems' && walk === 'all' && (
          <div role="tablist" aria-label="View" className="mb-[-6px] inline-flex shrink-0 rounded-lg border border-hairline bg-ground p-0.5 2xl:hidden">
            {(['edit', 'preview'] as const).map(v => <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)}
              className={`rounded-md px-2.5 py-0.5 text-xs font-semibold ${view === v ? 'bg-surface text-ink shadow-sm' : 'text-body'}`}>{v === 'edit' ? 'Edit' : 'Preview'}</button>)}
          </div>
        )}
        </div>
      </div>

      <div className="space-y-2 px-4 pt-3 empty:hidden lg:px-6">
        {!server && <Banner title="Draft in this browser.">Shared drafts, publishing and inspection-type assignments turn on with the next Ledrix app update. Your draft never reaches inspectors until then.</Banner>}
        {readOnly && <Banner tone="error" title={readOnly} actions={<button className={btn.secondary} onClick={d.reload}>Reload draft</button>} />}
        {d.liveMoved && !readOnly && <Banner tone="warn" title="The live template changed after this draft started."
          actions={<><button className={btn.secondary} onClick={() => setDialog('discard')}>Start over from live</button></>}>
          Publishing now would replace those changes — you’ll be asked first.</Banner>}
        {d.save.kind === 'error' && !readOnly && <Banner tone="error" title={d.save.message} actions={<button className={btn.secondary} onClick={() => d.flush()}>Try again</button>} />}
        {problem && <Banner tone="warn" title={problem} actions={<button className={btn.ghost} onClick={() => setProblem(null)}>Dismiss</button>} />}
      </div>

      <div className="flex min-h-0 flex-1 flex-col">
        <main aria-label="Template section" className="flex min-h-0 min-w-0 flex-1 flex-col">
          {section === 'overview' && (
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 lg:px-6">
              {/* The summary, not a step (2026-11-06): Edit goes to step 1. */}
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <button className={btn.primary} onClick={() => setSection('systems')}>Edit this template ›</button>
                <span className="text-xs text-muted">Three steps: What you inspect · Report · Review &amp; Publish.</span>
              </div>
              <section aria-label="Template version" className="mb-4 rounded-xl border border-hairline bg-surface px-4 py-3 text-xs">
                <p className="font-semibold uppercase tracking-wide text-muted">Template version</p>
                <p className="mt-1 font-semibold text-ink">{isNew ? 'Not published yet' : `Live v${m.live!.rowVersion}`}</p>
                {!isNew && stage === 'Draft' && <p className="text-muted">Draft from v{m.server?.basedOnVersion ?? m.live!.rowVersion} · publishes as v{nextVersion}</p>}
                <p className="mt-2 text-muted">Requirement defaults: {pinnedDefaultSet(tree) === 'ledrix-r0' ? 'Ledrix r0' : pinnedDefaultSet(tree)}</p>
                <p className="mt-2 text-[11px] leading-snug text-muted">Each inspection keeps the copy of the template it started with.</p>
              </section>
              <OverviewSection tree={tree} status={status} issues={issues} onGo={go} onOps={onOps} disabled={!!readOnly}
                operated={<OperatedCard core={m.core} change={d.change} author={me} standards={standards} library={library ?? null} readOnly={readOnly} onSelect={select} />} />
            </div>
          )}
          {section === 'report' && <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 lg:px-6"><ReportSection tree={tree} onGo={go} onOps={onOps} disabled={!!readOnly} /></div>}
          {section === 'review' && (
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 lg:px-6">
              <ReviewSection tree={tree} status={status} issues={issues} buildingErrors={bIssues.errors.map(i => i.message)} buildingWarnings={bIssues.warnings.map(i => i.message)}
                buildingChanges={bChanges} publishBlock={publishBlock} readOnly={readOnly} liveMoved={d.liveMoved} edits={m.core.log.length} saveState={d.save.kind}
                isNew={isNew} nextVersion={nextVersion} canSave={canSave} canDiscard={canDiscard} canPublish={canPublish} busy={busy}
                onSave={() => d.flush()} onDiscard={() => setDialog('discard')} onPublish={() => setDialog('publish')} onGo={go} fixes={fixes} onOps={onOps} />
              {/* The requirements list (owner 2026-11-06: no Requirements tab — each item's Requirements tab sets them). */}
              <div className="mt-6"><RequirementsSection tree={tree} onGo={go} /></div>
              {/* Every limitation once (2026-11-07); each is set on its system's screen. */}
              <div className="mt-6"><LimitationsList tree={tree} onOpen={(sid, util) => go('systems', { systemId: sid, nodeId: null }, util ? 'utilities' : 'limitations')} /></div>
            </div>
          )}
          {/* Systems & Components stays mounted (hidden) so Ask Ledrix keeps its conversation across sections. */}
          <div className={`${section === 'systems' ? 'flex' : 'hidden'} min-h-0 flex-1 flex-col`}>
            <BuildingLensProvider tree={tree} buildingId={building}>
            {walk === 'guided' ? (
              <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto px-4 py-3 lg:px-6 xl:grid-cols-[minmax(0,1fr)_350px]">
                <GuidedSetup tree={tree} onOps={onOps} disabled={!!readOnly} onFocus={s => setSel(s)} onAllSettings={() => setWalk('all')} />
                <aside aria-label="Inspector preview" className="flex min-h-0 flex-col items-center gap-3">
                  <PhonePreview tree={tree} selection={sel} onSelect={s => setSel(s)} answer={answer} />
                </aside>
              </div>
            ) : (<>
            {/* THE WAY BACK (owner 2026-11-14, test run x4: "now I cannot get back") — the Guided | All settings switch is
                small, at the end of the tab row; this says it where the eye is. */}
            <div className="px-4 pt-2 lg:px-6"><button type="button" className="text-sm font-semibold text-accent" onClick={() => setWalk('guided')}>‹ Back to guided setup</button></div>
            <div className="grid min-h-0 flex-1 gap-3 px-4 py-3 lg:grid-cols-[250px_minmax(0,1fr)] lg:px-6 2xl:grid-cols-[250px_minmax(0,1fr)_350px]">
              <div className={`${view === 'edit' ? 'flex' : 'hidden'} max-h-[45vh] min-h-0 flex-col lg:max-h-none 2xl:flex`}>
                {/* THE BUILDING, at the top of the column it acts on (2026-11-06): its systems list is right under it. */}
                <div className="mb-2"><BuildingPicker tree={tree} value={building} onChange={setBuilding} onOps={onOps} disabled={!!readOnly} /></div>
                <SystemTree tree={tree} sel={sel} onSelect={select} onOps={onOps} disabled={!!readOnly} utilitiesOn={ctab === 'utilities'} onOpenUtilities={() => { setMode('edit'); setCtab('utilities'); }}
                  expectedLifeOn={ctab === 'expectedlife'} onOpenExpectedLife={() => { setMode('edit'); setCtab('expectedlife'); }}
                  optionalOn={ctab === 'optional'} onOpenOptional={() => { setMode('edit'); setCtab('optional'); }} />
              </div>
              <section aria-label="Editor" className={`${view === 'edit' ? 'flex' : 'hidden'} relative min-h-[560px] flex-col overflow-hidden rounded-xl border border-hairline bg-surface lg:min-h-0 2xl:flex`}>
                {ASK_LEDRIX && <div role="tablist" aria-label="Editor mode" className="flex items-center gap-1 border-b border-hairline px-2">
                  {(['edit', 'ledrix'] as const).map(t => <button key={t} role="tab" aria-selected={mode === t} onClick={() => setMode(t)}
                    className={`-mb-px border-b-2 px-3 py-2 text-xs font-semibold uppercase tracking-wide ${mode === t ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink'}`}>
                    {t === 'edit' ? 'Editor' : <>Ask Ledrix <Pill tone="accent">AI</Pill></>}</button>)}
                </div>}
                <div className={`${mode === 'edit' ? 'flex' : 'hidden'} min-h-0 flex-1 flex-col`}>
                  <NodeWorkspace tree={tree} sel={sel} onSelect={select} onOps={onOps} disabled={!!readOnly} tab={ctab} setTab={setCtab} typeView={selView} reveal={reveal}
                    onOpenBuildingTypes={() => setBuilding(buildingsOf(tree)[0]?.id ?? null)} />
                </div>
                {ASK_LEDRIX && <div className={`min-h-0 flex-1 ${mode === 'ledrix' ? 'flex flex-col' : 'hidden'}`}>
                  <LedrixPanel core={m.core} change={d.change} selection={sel} onSelect={select} author={me} readOnly={readOnly}
                    target={m.live ? { templateId: m.live.id } : { draftId: m.server!.id }} />
                </div>}
              </section>
              <aside aria-label="Inspector preview" className={`${view === 'preview' ? 'flex' : 'hidden'} min-h-0 flex-col items-center gap-3 overflow-y-auto lg:col-span-2 2xl:col-span-1 2xl:flex`}>
                <PhonePreview tree={tree} selection={sel} onSelect={s => select(s)} answer={answer} />
                <CompletionCard tree={tree} nodeId={sel.nodeId} />
              </aside>
            </div>
            </>)}
            </BuildingLensProvider>
          </div>
          {/* BACK / NEXT (2026-11-06): a convenience through the steps, never a gate. */}
          {(() => {
            const i = SECTIONS.findIndex(x => x.id === section);
            if (i < 0) return null;
            const prev = SECTIONS[i - 1], next = SECTIONS[i + 1];
            return (
              <div className="flex items-center gap-2 border-t border-hairline bg-surface px-4 py-2 lg:px-6" aria-label="Steps">
                {prev ? <button className={btn.secondary} onClick={() => setSection(prev.id)}>‹ Back: {prev.label}</button> : <span className="text-xs text-muted">Step 1 of {SECTIONS.length}</span>}
                <span className="flex-1" />
                {next && <button className={btn.primary} onClick={() => setSection(next.id)}>Next: {next.label} ›</button>}
              </div>
            );
          })()}
        </main>
      </div>

      <Modal open={dialog === 'publish'} title={`Publish ${m.core.name}${isNew ? '' : ` as v${nextVersion}`}?`} onClose={() => setDialog(null)} footer={<>
        <button className={btn.secondary} onClick={() => setDialog(null)}>Cancel</button>
        <button className={btn.primary} disabled={busy || !!publishBlock} title={publishBlock ?? undefined} onClick={() => doPublish(false)}>{busy ? 'Publishing…' : 'Publish'}</button>
      </>}>
        <p>{isNew ? 'It becomes a live template your company can assign to inspection types.' : 'New inspections that use this template start from this version.'}</p>
        <p className="mt-2">Inspections already started or finished keep the copy they started with — nothing about them changes.</p>
        {bChanges.length > 0 && (<>
          <p className="mt-3 font-semibold text-ink">Building types</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">{bChanges.map(c => <li key={c}>{c}</li>)}</ul>
          <p className="mt-1 text-xs text-muted">Buildings already added to an inspection keep their own systems.</p>
        </>)}
        {bIssues.warnings.length > 0 && <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-muted">{bIssues.warnings.map(w => <li key={w.code + w.message}>{w.message}</li>)}</ul>}
      </Modal>
      <Modal open={dialog === 'replace'} title="The live template changed" onClose={() => setDialog(null)} footer={<>
        <button className={btn.secondary} onClick={() => setDialog(null)}>Cancel</button>
        <button className={btn.secondary} onClick={() => setDialog('discard')}>Start over from live</button>
        <button className={btn.danger} disabled={busy || !!publishBlock} onClick={() => doPublish(true)}>Publish anyway — replace</button>
      </>}>
        <p>Someone changed the live template (for example on a phone) after this draft started. Publishing anyway replaces those changes with this draft.</p>
      </Modal>
      <Modal open={dialog === 'discard'} title="Discard this draft?" onClose={() => setDialog(null)} footer={<>
        <button className={btn.secondary} onClick={() => setDialog(null)}>Keep editing</button>
        <button className={btn.danger} disabled={busy} onClick={doDiscard}>Discard draft</button>
      </>}>
        <p>Every change in the draft is removed, including accepted Ledrix proposals. {isNew ? 'This new template is removed too.' : 'The live template is not affected.'}</p>
      </Modal>
    </div>
  );
}

function countReqs(n: InspectionTemplate['systems'][number]): number {
  return requirementsOf(n).length + (n.children ?? []).reduce((a, c) => a + countReqs(c), 0);
}

/** The selected item's authored requirements by level — what the item WOULD owe. Not used by inspections yet, and
 *  only Required counts toward what is owed (ADR 2026-10-25 §4 M6); Recommended and Optional are shown apart. */
function CompletionCard({ tree, nodeId }: { tree: InspectionTemplate; nodeId: string | null }) {
  const node = nodeId ? locate(tree, nodeId)?.node ?? null : null;
  if (!node || node.kind !== 'component') return null;
  const defs = requirementsOf(node);
  const c = levelCounts(defs);
  return (
    <section aria-label="Completion logic for this item" className="w-full max-w-[340px] rounded-xl border border-hairline bg-surface px-4 py-3 text-xs">
      <p className="text-sm font-semibold text-ink">Completion logic <span className="font-normal text-muted">(this item)</span></p>
      {defs.length ? (<>
        <div className="mt-2 flex items-center gap-3">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-4 border-hairline text-sm font-bold text-ink">0/{c.required}</div>
          <ul className="space-y-1">{REQUIREMENT_LEVELS.map(l => <li key={l} className="flex items-center gap-2"><LevelPill level={l} /><span className="text-body">{c[l]} — {LEVEL_MEANING[l].toLowerCase()}</span></li>)}</ul>
        </div>
        <p className="mt-2 text-muted">Checked on the phone before the report is sent. The inspector can send without them.</p>
      </>) : <p className="mt-1 text-muted">No company requirements. Today the app’s built-in rules decide what this item owes.</p>}
    </section>
  );
}
