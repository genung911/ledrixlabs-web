'use client';

// Hub · Work — upkeep (tick it done), the inspection's repairs with progress, projects, and a month calendar of what's
// due and booked (mockup board "Work"). Upkeep is the one list the phone and the website share (home_reminders, synced
// both ways); a tick here reaches the phone on its next sync.
import { useMemo, useState } from 'react';
import { useHub } from '../HubShell';
import { K, card, chip, small, h2, link, List, Row, Two, Dot, PageHead, Toast, Empty } from '../ui';
import { dueLabel, liveReminders, markReminderDone, restoreReminder, setRepair, shortDate, today, type Finding, type Reminder } from '@/lib/hub/data';

export default function Work() {
  const { data, reload } = useHub();
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState('');
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null);
  const [err, setErr] = useState('');

  const live = useMemo(() => liveReminders(data.reminders).sort((a, b) => String(a.due).localeCompare(String(b.due))), [data.reminders]);
  const soon = live.filter(r => { const d = dueLabel(r); return d.tone !== 'later'; });
  const shown = all ? live : (soon.length ? soon : live.slice(0, 6));
  const fixed = data.findings.filter(f => f.status === 'fixed').length;

  const run = async (key: string, fn: () => Promise<void>, text: string, undo?: () => Promise<void>) => {
    setBusy(key); setErr('');
    try {
      await fn(); await reload();
      setToast({ text, undo: undo ? () => { setToast(null); void undo().then(reload).catch(e => setErr((e as Error).message)); } : undefined });
      setTimeout(() => setToast(t => (t?.text === text ? null : t)), 6000);
    } catch (e) { setErr((e as Error).message); }
    setBusy('');
  };
  const done = (r: Reminder) => run(r.id, () => markReminderDone(data, r), r.every > 0 ? `Done. Next ${shortDate(nextOf(r))}` : `Done: ${r.title}`, () => restoreReminder(r));
  const repair = (f: Finding, s: Finding['status']) => run(f.id, () => setRepair(f, s), s === 'fixed' ? 'Marked fixed' : s === 'scheduled' ? 'Marked scheduled' : 'Marked not started', () => setRepair(f, f.status));

  return (<>
    <PageHead title="Work" sub="Upkeep, repairs and projects" />
    {err && <span role="alert" style={{ color: K.red, fontSize: 14 }}>{err}</span>}
    <div className="hub-cols">
      <div style={{ flex: '2 1 480px', display: 'flex', flexDirection: 'column', gap: 22 }}>
        <section aria-labelledby="up" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <h2 id="up" style={{ ...h2, flexGrow: 1 }}>Upkeep</h2>
            <button type="button" aria-pressed={!all} onClick={() => setAll(false)} style={chip(!all)}>Due soon</button>
            <button type="button" aria-pressed={all} onClick={() => setAll(true)} style={chip(all)}>All · {live.length}</button>
          </div>
          {!data.tenureId ? <Empty>Your upkeep list shows here once your home is claimed in the Ledrix Home app.</Empty>
            : shown.length ? <List>{shown.map((r, i) => { const d = dueLabel(r); return (
              <Row key={r.id} first={i === 0}>
                <button type="button" disabled={!!busy} onClick={() => done(r)} aria-label={`Mark ${r.title} done`} style={{ width: 28, height: 28, borderRadius: 14, border: `2px solid ${K.faint}`, background: '#fff', cursor: busy ? 'default' : 'pointer', flexShrink: 0, padding: 0 }} />
                <Two title={r.title} line={[r.system && cap(r.system), r.every > 0 && every(r.every), r.lastDone && `last done ${shortDate(r.lastDone)}`].filter(Boolean).join(' · ')} />
                <span style={{ fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', color: d.tone === 'later' ? K.dim : K.due }}>{busy === r.id ? 'Saving…' : d.text}</span>
              </Row>); })}</List>
            : <Empty>Nothing due.</Empty>}
          {!all && live.length > shown.length && <button type="button" onClick={() => setAll(true)} style={{ ...link, alignSelf: 'flex-start' }}>All {live.length} upkeep tasks ›</button>}
        </section>

        <section aria-labelledby="rp" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
            <h2 id="rp" style={{ ...h2, flexGrow: 1 }}>Repairs from your inspection</h2>
            {data.findings.length > 0 && <span style={{ fontSize: 14, color: K.dim }}>{fixed} of {data.findings.length} done</span>}
          </div>
          {data.findings.length ? <>
            <div style={{ height: 6, borderRadius: 3, background: K.slateSoft, overflow: 'hidden' }}><div style={{ width: `${Math.round((fixed / data.findings.length) * 100)}%`, height: 6, background: K.slate }} /></div>
            <List>{data.findings.map((f, i) => (
              <Row key={`${f.shareId}:${f.id}`} first={i === 0}>
                <Dot c={f.status === 'fixed' ? K.green : K.slate} />
                <Two title={<span style={{ textDecoration: f.status === 'fixed' ? 'line-through' : 'none', color: f.status === 'fixed' ? K.dim : K.ink }}>{f.title}</span>}
                  line={[f.system, f.status === 'scheduled' && `Scheduled${f.scheduledOn ? ` ${shortDate(f.scheduledOn)}` : ''}${f.scheduledWith ? ` with ${f.scheduledWith}` : ''}`].filter(Boolean).join(' · ')} />
                <select aria-label={`State of ${f.title}`} disabled={!!busy} value={f.status} onChange={e => repair(f, e.target.value as Finding['status'])}
                  style={{ font: 'inherit', fontSize: 14, fontWeight: 600, color: f.status === 'fixed' ? K.green : K.slate, border: `1px solid ${K.line}`, borderRadius: 10, padding: '6px 8px', background: '#fff' }}>
                  <option value="open">Not started</option><option value="scheduled">Scheduled</option><option value="fixed">Fixed</option>
                </select>
              </Row>))}</List>
          </> : <Empty>No inspection is linked to this home yet. When your inspector shares the report and you claim it, its repairs show here.</Empty>}
        </section>

        <section aria-labelledby="pj" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 id="pj" style={h2}>Projects</h2>
          {data.projects.length ? <List>{data.projects.map((p, i) => (
            <Row key={p.id} first={i === 0}><Two title={p.title} line={[stage(p.status), p.vendor, p.scheduledFor && `on ${shortDate(p.scheduledFor)}`, p.budget && `budget ${p.budget}`].filter(Boolean).join(' · ')} /></Row>
          ))}</List> : <Empty>No projects yet. Start one in the Ledrix Home app.</Empty>}
        </section>
      </div>

      <Calendar reminders={live} findings={data.findings} projects={data.projects} />
    </div>
    {toast && <Toast text={toast.text} undo={toast.undo} />}
  </>);
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const every = (n: number) => n % 365 === 0 ? (n === 365 ? 'every year' : `every ${n / 365} years`) : n % 30 === 0 ? (n === 30 ? 'every month' : `every ${n / 30} months`) : `every ${n} days`;
const stage = (s: string | null) => ({ identified: 'Planned', quoted: 'Quoted', scheduled: 'Scheduled', in_progress: 'In progress', resolved: 'Done', cancelled: 'Cancelled' } as Record<string, string>)[s ?? ''] ?? 'Planned';
function nextOf(r: Reminder) { const d = new Date(`${today()}T12:00:00`); d.setDate(d.getDate() + r.every); return d.toISOString().slice(0, 10); }

function Calendar({ reminders, findings, projects }: { reminders: Reminder[]; findings: Finding[]; projects: { scheduledFor: string | null; title: string }[] }) {
  const now = new Date();
  const [m, setM] = useState({ y: now.getFullYear(), mo: now.getMonth() });
  const first = new Date(m.y, m.mo, 1), days = new Date(m.y, m.mo + 1, 0).getDate();
  const key = (d: number) => `${m.y}-${String(m.mo + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const due = new Set(reminders.map(r => r.due?.slice(0, 10)).filter(Boolean) as string[]);
  const booked = new Set([...findings.filter(f => f.status === 'scheduled' && f.scheduledOn).map(f => f.scheduledOn!.slice(0, 10)), ...projects.filter(p => p.scheduledFor).map(p => p.scheduledFor!.slice(0, 10))]);
  const t = today();
  const step = (n: number) => setM(({ y, mo }) => { const d = new Date(y, mo + n, 1); return { y: d.getFullYear(), mo: d.getMonth() }; });
  const navBtn = { width: 36, height: 36, borderRadius: 18, border: `1px solid ${K.line}`, background: '#fff', font: 'inherit', cursor: 'pointer' } as const;
  const inMonth = reminders.filter(r => r.due?.startsWith(key(1).slice(0, 7))).length;
  return (
    <aside aria-labelledby="cal" style={{ ...card, borderRadius: 18, flex: '1 1 300px', padding: 18, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <h2 id="cal" style={{ ...h2, fontSize: 18, flexGrow: 1 }}>{first.toLocaleDateString('en-US', { month: 'long', year: m.y === now.getFullYear() ? undefined : 'numeric' })}</h2>
        <button type="button" aria-label="Previous month" onClick={() => step(-1)} style={navBtn}>‹</button>
        <button type="button" aria-label="Next month" onClick={() => step(1)} style={navBtn}>›</button>
      </div>
      <div aria-hidden style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4, textAlign: 'center', fontSize: 12, color: K.dim }}>{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <span key={i}>{d}</span>)}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4 }}>
        {Array.from({ length: first.getDay() }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: days }, (_, i) => {
          const k = key(i + 1), isDue = due.has(k), isBooked = booked.has(k), isToday = k === t;
          return <span key={k} aria-label={`${k}${isDue ? ', upkeep due' : ''}${isBooked ? ', booked' : ''}`} style={{ height: 38, borderRadius: 19, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, boxSizing: 'border-box',
            border: isToday ? `2px solid ${K.copper}` : 0, fontWeight: isToday || isDue || isBooked ? 600 : 400,
            background: isBooked ? K.slateSoft : isDue ? K.dueSoft : 'transparent', color: isBooked ? K.slate : isDue ? K.dueText : K.ink }}>{i + 1}</span>;
        })}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: 12, color: K.dim }}><span><span style={{ color: K.due }}>●</span> Due</span><span><span style={{ color: K.slate }}>●</span> Booked</span><span><span style={{ color: K.copper }}>○</span> Today</span></div>
      <div style={{ height: 1, background: K.line }} />
      <span style={small}>{inMonth ? `${inMonth} upkeep task${inMonth === 1 ? '' : 's'} due this month.` : 'No upkeep due this month.'} Ledrix sets the dates from what your house has.</span>
    </aside>
  );
}
