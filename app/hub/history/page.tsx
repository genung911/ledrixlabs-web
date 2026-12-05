'use client';

// Hub · History — what's been done to the house and what happened: upkeep ticked off, repairs fixed, sensor alerts and
// how they were answered. Newest first.
import { useHub } from '../HubShell';
import { K, List, Row, Two, Dot, PageHead, Empty } from '../ui';
import { shortDate } from '@/lib/hub/data';

const ANSWER: Record<string, string> = { real_problem: 'a real problem', explained: 'there was a reason', false_alarm: 'Ledrix got it wrong' };

export default function History() {
  const { data } = useHub();
  const rows = [
    ...data.events.map(e => ({ key: `e:${e.id}`, at: e.at, title: e.title, line: ['Done', e.vendor && `by ${e.vendor}`, e.costCents != null && `$${(e.costCents / 100).toFixed(2)}`].filter(Boolean).join(' · '), c: K.green })),
    ...data.alerts.map(a => ({ key: `a:${a.id}`, at: a.happenedAt, title: a.title, line: a.answer ? `Sensor alert · you said ${ANSWER[a.answer] ?? 'answered'}` : 'Sensor alert · not answered yet', c: a.answer ? K.faint : K.red })),
    ...data.findings.filter(f => f.status === 'fixed').map(f => ({ key: `f:${f.id}`, at: '', title: f.title, line: 'Repair from your inspection · fixed', c: K.slate })),
  ].sort((a, b) => String(b.at).localeCompare(String(a.at)));

  return (<>
    <PageHead title="History" sub="What’s been done and what happened" />
    {rows.length ? <List>{rows.map((r, i) => (
      <Row key={r.key} first={i === 0}><Dot c={r.c} /><Two title={r.title} line={r.line} /><span style={{ fontSize: 13, color: K.dim, whiteSpace: 'nowrap' }}>{shortDate(r.at)}</span></Row>
    ))}</List> : <Empty>Nothing yet. When you tick off upkeep, fix a repair or answer an alert, it shows here.</Empty>}
  </>);
}
