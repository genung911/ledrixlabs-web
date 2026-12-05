'use client';

// Hub · Notifications — everything that needs the homeowner, filterable, with the chosen one opened beside the list
// (mockup board "Notifications"). Each kind does what it does on the phone:
//   sensor alert → "Was that a real problem?" (answer_home_alert — the hub learns from it)
//   upkeep       → I've done it / Snooze 2 weeks (home_reminders, synced both ways with the phone)
//   repair       → Not started / Scheduled / Fixed (set_finding_status, as the Home Record)
//   guesses      → looked over in the app, where the item can be changed or removed
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useHub } from '../HubShell';
import { K, card, chip, btn, small, List, Row, Two, Dot, PageHead, Toast } from '../ui';
import { needLine } from '../needs';
import { answerAlert, markReminderDone, needsOf, restoreReminder, setRepair, snoozeReminder, shortDate, ago, dueLabel, type Need, type Reminder } from '@/lib/hub/data';

type Show = 'all' | 'sens' | 'care' | 'rep';

export default function Notifications() {
  const { data, reload } = useHub();
  const params = useSearchParams();
  const needs = needsOf(data);
  const [show, setShow] = useState<Show>('all');
  const [picked, setPicked] = useState<string | null>(params.get('open'));
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const rows = needs.filter(n => show === 'all' || n.kind === show);
  const open = needs.find(n => n.key === picked) ?? rows[0] ?? null;
  const count = (k: Show) => needs.filter(n => n.kind === k).length;
  const earlier = data.alerts.filter(a => a.answer).length;

  const act = async (fn: () => Promise<void>, text: string, undo?: () => Promise<void>) => {
    setBusy(true); setErr('');
    try {
      await fn(); await reload(); setPicked(null);
      setToast({ text, undo: undo ? () => { setToast(null); void undo().then(reload).catch(e => setErr((e as Error).message)); } : undefined });
      setTimeout(() => setToast(t => (t?.text === text ? null : t)), 6000);
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };

  return (<>
    <PageHead title="Notifications" sub={needs.length ? `${needs.length} need${needs.length === 1 ? 's' : ''} you` : 'All caught up'} />
    <div className="hub-cols">
      <section aria-label="The list" style={{ flex: '1 1 380px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div role="group" aria-label="Show" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {([['all', 'All', needs.length], ['sens', 'Sensors', count('sens')], ['care', 'Upkeep', count('care')], ['rep', 'Repairs', count('rep')]] as const).map(([k, label, n]) =>
            <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)} style={chip(show === k)}>{label} · {n}</button>)}
        </div>
        {rows.length ? <List>{rows.map((n, i) => { const l = needLine(n); return (
          <Row key={n.key} first={i === 0} selected={open?.key === n.key} onClick={() => setPicked(n.key)}>
            <Dot c={l.color} /><Two title={l.title} line={l.line} /><span style={{ fontSize: 13, fontWeight: 600, color: l.color, whiteSpace: 'nowrap' }}>{l.tag}</span>
          </Row>); })}</List>
          : <div style={{ ...card, padding: 18 }}>Nothing here right now.</div>}
        {earlier > 0 && <span style={small}>Earlier: {earlier} sensor alert{earlier === 1 ? '' : 's'} answered. They’re in History.</span>}
      </section>

      <section aria-label="The notification" style={{ ...card, borderRadius: 18, flex: '1 1 420px', padding: 24, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {open ? <Detail n={open} busy={busy} act={act} /> : <span style={small}>Pick a notification to see it here.</span>}
        {err && <span role="alert" style={{ color: K.red, fontSize: 14 }}>{err}</span>}
      </section>
    </div>
    {toast && <Toast text={toast.text} undo={toast.undo} />}
  </>);
}

type Act = (fn: () => Promise<void>, text: string, undo?: () => Promise<void>) => Promise<void>;
const Pill = ({ text, bg, c }: { text: string; bg: string; c: string }) => <span style={{ minHeight: 26, padding: '0 10px', borderRadius: 13, background: bg, color: c, fontSize: 13, fontWeight: 600, display: 'inline-flex', alignItems: 'center' }}>{text}</span>;
const Title = ({ t }: { t: string }) => <h2 style={{ margin: 0, fontSize: 28, fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1.15 }}>{t}</h2>;

function Detail({ n, busy, act }: { n: Need; busy: boolean; act: Act }) {
  const { data } = useHub();
  if (n.kind === 'sens') {
    const a = n.alert;
    const usual = a.usualLow != null && a.usualHigh != null ? `Usually ${a.usualLow}–${a.usualHigh}${a.unit ?? ''}` : null;
    return (<>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><Pill text={a.level === 'urgent' ? 'Sensor alert · urgent' : 'Sensor alert'} bg={K.redSoft} c={K.red} /><span style={small}>{ago(a.happenedAt)}</span></div>
      <Title t={a.title} />
      {(a.value != null || usual) && <div style={{ display: 'flex', gap: 28, alignItems: 'flex-end' }}>
        {a.value != null && <div><div style={small}>{a.room ?? 'Reading'}</div><div style={{ fontSize: 44, fontWeight: 300, lineHeight: 1, color: K.red }}>{a.value}{a.unit ?? ''}</div></div>}
        {usual && <span style={small}>{usual}</span>}
      </div>}
      {a.body && <p style={{ margin: 0, lineHeight: 1.5 }}>{a.body}</p>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <span style={{ fontWeight: 600 }}>Was that a real problem?</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button type="button" disabled={busy} onClick={() => act(() => answerAlert(a.id, 'real_problem'), 'Saved: a real problem')} style={btn('dark', !busy)}>Yes, a real problem</button>
          <button type="button" disabled={busy} onClick={() => act(() => answerAlert(a.id, 'explained'), 'Saved: there was a reason')} style={btn('plain', !busy)}>There was a reason</button>
          <button type="button" disabled={busy} onClick={() => act(() => answerAlert(a.id, 'false_alarm'), 'Saved: Ledrix got it wrong')} style={btn('plain', !busy)}>Ledrix got it wrong</button>
        </div>
        <span style={small}>Your answer teaches your hub. Two “got it wrong” in a row quiet the next one.</span>
      </div>
    </>);
  }
  if (n.kind === 'care') {
    const r: Reminder = n.reminder; const d = dueLabel(r);
    return (<>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><Pill text={`Upkeep · ${d.text}`} bg={K.dueSoft} c={K.dueText} />{r.every > 0 && <span style={small}>Every {r.every >= 365 ? `${Math.round(r.every / 365)} year${r.every >= 730 ? 's' : ''}` : `${r.every} days`}</span>}</div>
      <Title t={r.title} />
      {r.notes && <p style={{ margin: 0, lineHeight: 1.5 }}>{r.notes}</p>}
      <div style={{ ...small }}>{r.lastDone ? `Last done ${shortDate(r.lastDone)}.` : 'Not done yet in Ledrix.'}{r.productName ? ` You’ll need: ${r.productName}.` : ''}</div>
      {r.productLink && /^https:/i.test(r.productLink) && <a href={r.productLink} target="_blank" rel="noopener noreferrer" style={{ color: K.copper, fontWeight: 600 }}>Where to buy it ›</a>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        <button type="button" disabled={busy} onClick={() => act(() => markReminderDone(data, r), `Done: ${r.title}`, () => restoreReminder(r))} style={btn('dark', !busy)}>I’ve done it</button>
        <button type="button" disabled={busy} onClick={() => act(() => snoozeReminder(r), 'Snoozed for 2 weeks', () => restoreReminder(r))} style={btn('plain', !busy)}>Snooze 2 weeks</button>
      </div>
    </>);
  }
  if (n.kind === 'rep') {
    const f = n.finding;
    const set = (s: typeof f.status, text: string) => act(() => setRepair(f, s), text, () => setRepair(f, f.status));
    return (<>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><Pill text={f.severity === 'safety' ? 'Safety repair' : 'Repair'} bg={K.slateSoft} c={K.slate} /><span style={small}>From your inspection{f.reportDate ? ` · ${shortDate(f.reportDate)}` : ''}</span></div>
      <Title t={f.title} />
      <div style={small}>{[f.system, f.location].filter(Boolean).join(' · ')}</div>
      {f.status === 'scheduled' && <div style={{ padding: '10px 14px', borderRadius: 12, background: K.slateSoft, color: K.slate, fontSize: 14 }}>Scheduled{f.scheduledOn ? ` ${shortDate(f.scheduledOn)}` : ''}{f.scheduledWith ? ` with ${f.scheduledWith}` : ''}</div>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        <button type="button" disabled={busy} onClick={() => set('fixed', 'Marked fixed')} style={btn('dark', !busy)}>It’s fixed</button>
        {f.status !== 'scheduled' && <button type="button" disabled={busy} onClick={() => set('scheduled', 'Marked scheduled')} style={btn('plain', !busy)}>It’s scheduled</button>}
        {f.status === 'scheduled' && <button type="button" disabled={busy} onClick={() => set('open', 'Marked not started')} style={btn('plain', !busy)}>Not started</button>}
      </div>
      <span style={small}>To add the day and who’s doing it, or a photo of the fix, use the Ledrix Home app.</span>
    </>);
  }
  return (<>
    <div><Pill text="Ledrix guessed" bg={K.chip} c={K.dim} /></div>
    <Title t={`${n.items.length} thing${n.items.length === 1 ? '' : 's'} to look over`} />
    <p style={{ margin: 0, lineHeight: 1.5 }}>Ledrix guessed these from your answers. Keep what your home has and remove what it doesn’t.</p>
    <List>{n.items.map((i, k) => <Row key={i.id} first={k === 0}><Two title={i.name} line={i.room ?? undefined} /></Row>)}</List>
    <span style={small}>Look them over in the Ledrix Home app, where you can keep, change or remove each one.</span>
  </>);
}
