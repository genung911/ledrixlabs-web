'use client';

// Hub · House — what the house has, in four areas, with where each thing is; the floor plan from the inside walk; and
// the papers (mockup board "House"). Item photos stay on the phone, so rows show the words only.
import { useState } from 'react';
import dynamic from 'next/dynamic';
import { useHub } from '../HubShell';
import { K, card, small, h2, List, Row, Two, PageHead, OnYourPhone, Empty } from '../ui';
import { areaOf, shortDate, type Area, type PlanRoom } from '@/lib/hub/data';

// The floor plan in 3D, viewing and building (ledrix-app 2026-12-06, "Floor plan on the website"); the browser only.
const HouseStudio = dynamic(() => import('@/components/plan/HouseStudio'), { ssr: false });

const AREAS: Area[] = ['Structure', 'Systems', 'Utility', 'Safety'];
const STATUS: Record<string, { t: string; c: string }> = {
  watch: { t: 'Keep an eye on it', c: K.slate }, needs_repair: { t: 'Needs a repair', c: K.slate }, scheduled: { t: 'Repair scheduled', c: K.slate },
  in_progress: { t: 'Being fixed', c: K.slate }, resolved: { t: 'Fixed', c: K.green }, ok: { t: '✓', c: K.green },
};

export default function House() {
  const { data } = useHub();
  const things = data.items.filter(i => i.kind !== 'sensor' && i.kind !== 'weather');
  const by = (a: Area) => things.filter(i => areaOf(i) === a);
  const [area, setArea] = useState<Area>(() => AREAS.find(a => by(a).length) ?? 'Systems');
  const items = by(area).sort((a, b) => a.name.localeCompare(b.name));
  const r = data.reports[0];
  const about = [
    ['Built', data.home.yearBuilt ?? r?.yearBuilt], ['Size', (data.home.sqft ?? r?.sqft) ? `${(data.home.sqft ?? r?.sqft)!.toLocaleString()} sq ft` : null],
    ['Bedrooms', r?.beds], ['Bathrooms', r?.baths], ['Garage', r?.garage], ['Front faces', data.frontFaces],
    ...data.facts.map(f => [f.label, f.value] as const),
  ].filter(([, v]) => v != null && v !== '') as [string, string | number][];

  return (<>
    <PageHead title="House" sub={data.home.address ?? undefined} />

    {data.drawing ? <HouseStudio data={data} editable={data.home.level !== 'viewer'} /> : null}

    <div role="tablist" aria-label="Areas of the house" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {AREAS.map(a => { const on = a === area, n = by(a).length; return (
        <button key={a} type="button" role="tab" aria-selected={on} onClick={() => setArea(a)} style={{ minHeight: 44, padding: '0 16px', borderRadius: 22, font: 'inherit', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, border: `1px solid ${on ? K.ink : K.line}`, background: on ? K.ink : '#fff', color: on ? '#fff' : K.ink, fontWeight: 600 }}>
          {a} <span style={{ fontWeight: 400, fontSize: 13, color: on ? '#D9D5CC' : K.dim }}>{n}</span>
        </button>); })}
    </div>

    <div className="hub-cols">
      <section aria-label={area} style={{ flex: '2 1 480px' }}>
        {items.length ? <List>{items.map((i, k) => {
          const st = i.status ? STATUS[i.status] : null;
          const what = [[i.make, i.model].filter(Boolean).join(' '), i.year && `${i.year}`, i.serial && `serial ${i.serial}`].filter(Boolean).join(' · ');
          const where = [i.where?.room ?? i.room, i.where?.note].filter(Boolean).join(', ');
          return (
            <Row key={i.id} first={k === 0}>
              <Two title={i.name} line={[what || 'Make and model not read yet', where && `Where: ${where}`].filter(Boolean).join(' · ')} />
              {st && <span style={{ fontSize: 13, fontWeight: 600, color: st.c, whiteSpace: 'nowrap' }}>{i.statusNote && i.status !== 'ok' ? i.statusNote : st.t}</span>}
            </Row>); })}</List>
          : <Empty>Nothing recorded under {area} yet. Add it in the Ledrix Home app, where a photo of its label fills in the make, model and year.</Empty>}
      </section>

      <aside style={{ flex: '1 1 300px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {data.drawing ? null : <section aria-labelledby="fp" style={{ ...card, padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'baseline' }}><h2 id="fp" style={{ ...h2, fontSize: 18, flexGrow: 1 }}>Floor plan</h2><span style={small}>Main floor</span></div>
          {data.plan.length ? <Plan rooms={data.plan.filter(p => p.floor === 'main')} /> : <span style={small}>No rooms walked yet.</span>}
          <OnYourPhone text={data.plan.length ? 'Walk the rest of the house in the Ledrix Home app to finish the plan.' : 'Walk the house in the Ledrix Home app and the plan draws itself here.'} />
        </section>}

        {about.length > 0 && <section aria-labelledby="ab" style={{ ...card, padding: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <h2 id="ab" style={{ ...h2, fontSize: 18, marginBottom: 4 }}>About the house</h2>
          {about.map(([k, v]) => <div key={k} style={{ display: 'flex', gap: 10, minHeight: 30, alignItems: 'center' }}><span style={{ flexGrow: 1, color: K.dim, fontSize: 14 }}>{k}</span><span style={{ fontWeight: 600, fontSize: 14, textAlign: 'right' }}>{v}</span></div>)}
        </section>}

        <section aria-labelledby="docs" style={{ ...card, padding: 18, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <h2 id="docs" style={{ ...h2, fontSize: 18, marginBottom: 6 }}>Papers</h2>
          {data.reports.map(rep => <div key={rep.shareId} style={{ minHeight: 44, display: 'flex', alignItems: 'center', gap: 10 }}><span style={{ flexGrow: 1 }}>Inspection report{rep.date ? ` · ${shortDate(rep.date)}` : ''}</span><span style={small}>{rep.company ?? ''}</span></div>)}
          {data.docs.map(d => d.url
            ? <a key={d.id} href={d.url} target="_blank" rel="noopener noreferrer" style={{ minHeight: 44, display: 'flex', alignItems: 'center', gap: 10, color: K.ink, textDecoration: 'none', borderTop: `1px solid ${K.line}` }}><span style={{ flexGrow: 1 }}>{d.name}</span><span style={small}>{d.createdAt ? shortDate(d.createdAt) : ''}</span></a>
            : <div key={d.id} style={{ minHeight: 44, display: 'flex', alignItems: 'center', borderTop: `1px solid ${K.line}` }}>{d.name}</div>)}
          {!data.reports.length && !data.docs.length && <span style={small}>Your inspection report and the papers you save on your Home Record show here.</span>}
        </section>
      </aside>
    </div>
  </>);
}

/** The walked rooms where the phone placed them, front of the house at the bottom. */
function Plan({ rooms }: { rooms: PlanRoom[] }) {
  if (!rooms.length) return <span style={small}>No main-floor rooms walked yet.</span>;
  const x0 = Math.min(...rooms.map(r => r.x)), y0 = Math.min(...rooms.map(r => r.y));
  const W = Math.max(...rooms.map(r => r.x + r.w)) - x0, D = Math.max(...rooms.map(r => r.y + r.d)) - y0;
  const pad = 1;
  return (
    <svg width="100%" viewBox={`${-pad} ${-pad} ${W + pad * 2} ${D + pad * 2}`} style={{ maxHeight: 260 }} role="img" aria-label={`Main floor: ${rooms.map(r => r.name).join(', ')}`}>
      {rooms.map(r => {
        // y in the walk grows toward the back; draw the back at the top.
        const top = D - (r.y - y0) - r.d, fs = Math.max(0.9, Math.min(1.6, r.w / 7));
        return <g key={r.id}>
          <rect x={r.x - x0} y={top} width={r.w} height={r.d} fill={K.soft} stroke={K.ink} strokeWidth={0.25} />
          <text x={r.x - x0 + r.w / 2} y={top + r.d / 2} textAnchor="middle" dominantBaseline="middle" fontSize={fs} fill={K.ink}>{r.name.length > 16 && r.w < 8 ? r.name.split(' ')[0] : r.name}</text>
        </g>;
      })}
      <text x={W / 2} y={D + pad * 0.8} textAnchor="middle" fontSize={0.9} fill={K.dim}>Front</text>
    </svg>
  );
}
