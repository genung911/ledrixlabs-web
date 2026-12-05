'use client';

// Hub · Home — the briefing: the house, the weather outside, what needs you, the house in four tiles, and on the side
// the sensors and what's coming up (mockup board "Home").
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useHub } from './HubShell';
import { K, card, h2, small, link, List, Row, Two, Dot, OnYourPhone } from './ui';
import { liveReminders, needsOf, outsideNow, dueLabel, shortDate, ago, insideNow, sensorsOf, type Need, type Outside } from '@/lib/hub/data';
import { needLine } from './needs';

export default function HubHome() {
  const { data } = useHub();
  const q = `?home=${encodeURIComponent(data.home.id)}`;
  const [out, setOut] = useState<Outside | null>(null);
  useEffect(() => { if (data.weather) outsideNow(data.weather).then(setOut); }, [data.weather]);

  const needs = needsOf(data);
  const upkeep = liveReminders(data.reminders).sort((a, b) => String(a.due).localeCompare(String(b.due)));
  const openRepairs = data.findings.filter(f => f.status !== 'fixed').length;
  const sensors = sensorsOf(data);
  const inside = insideNow(data);
  const hubOut = sensors.filter(x => x.weather).map(x => data.latest[x.id]?.temperature).find(Boolean);
  const equipment = data.items.filter(i => i.kind === 'equipment');
  const r = data.reports[0];
  const built = data.home.yearBuilt ?? r?.yearBuilt;
  const about = [built && `Built ${built}`, r?.beds && `${r.beds} bed`, r?.baths && `${r.baths} bath`, (data.home.sqft ?? r?.sqft) && `${(data.home.sqft ?? r?.sqft)!.toLocaleString()} sq ft`, data.frontFaces && `faces ${data.frontFaces}`].filter(Boolean).join(' · ');

  return (<>
    <section aria-label="Your house" style={{ ...card, borderRadius: 20, padding: 24, display: 'flex', flexWrap: 'wrap', gap: 24, alignItems: 'center' }}>
      <House />
      <div style={{ flex: '1 1 260px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <h1 style={{ margin: 0, fontSize: 32, fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1.1 }}>{data.home.address ?? 'Your home'}</h1>
        {about && <span style={{ fontSize: 14, color: K.dim }}>{about}</span>}
      </div>
      <div style={{ flex: '0 1 auto', display: 'flex', gap: 28, alignItems: 'flex-end' }}>
        {inside != null && <Big label="Inside" value={`${inside}°`} />}
        {out ? <>
          <Big label="Outside" value={`${out.now}°`} />
          <Big label="Tonight" value={`${out.low}°`} />
        </> : hubOut ? <Big label="Outside" value={`${Math.round(hubOut.avg)}°`} />
          : <span style={small}>{data.weather ? 'Checking the weather…' : 'Add Outdoor Weather in the app to see it here.'}</span>}
      </div>
      {out && out.low <= 32 && (
        <div style={{ flexBasis: '100%', padding: '10px 14px', borderRadius: 12, background: K.slateSoft, color: K.slate, fontSize: 14, fontWeight: 600 }}>
          Freezing tonight ({out.low}°{out.label ? ` in ${out.label}` : ''}). Disconnect garden hoses from the outside faucets.
        </div>
      )}
    </section>

    <div className="hub-cols">
      <div style={{ flex: '2 1 480px', display: 'flex', flexDirection: 'column', gap: 20 }}>
        <section aria-labelledby="needs" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
            <h2 id="needs" style={h2}>Needs you{needs.length ? ` · ${needs.length}` : ''}</h2>
            <span style={{ flexGrow: 1 }} />
            {needs.length > 0 && <Link href={`/hub/notifications${q}`} style={link}>See all ›</Link>}
          </div>
          {needs.length ? <List>{needs.slice(0, 5).map((n, i) => <NeedRow key={n.key} n={n} first={i === 0} q={q} />)}</List>
            : <div style={{ ...card, padding: 18, fontSize: 15 }}>Nothing needs you right now.</div>}
        </section>

        <section aria-labelledby="tiles" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 id="tiles" style={h2}>Your house</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
            <Tile href={`/hub/house${q}`} big={String(equipment.length)} label="Things recorded" />
            <Tile href={`/hub/work${q}`} big={String(upkeep.length)} label="Upkeep tasks" />
            <Tile href={`/hub/work${q}`} big={String(openRepairs)} label={openRepairs === 1 ? 'Repair open' : 'Repairs open'} />
            <Tile href={`/hub/house${q}`} big={String(data.docs.length + data.reports.length)} label="Papers" />
          </div>
        </section>
      </div>

      <aside style={{ flex: '1 1 300px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <section aria-labelledby="sens" style={{ ...card, padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'baseline' }}><h2 id="sens" style={{ ...h2, fontSize: 18, flexGrow: 1 }}>Sensors</h2><Link href={`/hub/sensors${q}`} style={{ ...link, fontSize: 14 }}>Open ›</Link></div>
          {sensors.length ? sensors.map(s => {
            const last = data.alerts.find(a => a.sensorId === s.id || a.sensorId === s.itemId);
            const t = data.latest[s.id]?.temperature, h = data.latest[s.id]?.humidity;
            const open = last && !last.answer;
            return <div key={s.id} style={{ display: 'flex', gap: 10, alignItems: 'center', minHeight: 36 }}>
              <span style={{ flexGrow: 1, minWidth: 0 }}>{s.name}</span>
              {open ? <span style={{ fontSize: 13, color: K.red, fontWeight: 600 }}>! {ago(last.happenedAt)}</span>
                : t ? <span style={{ fontSize: 14 }}>{Math.round(t.avg)}°{h ? <span style={{ color: K.dim }}> · {Math.round(h.avg)}%</span> : null}</span>
                : <span style={{ fontSize: 13, color: K.dim }}>{last ? `Alert ${shortDate(last.happenedAt)}` : s.room ?? 'No alerts'}</span>}
            </div>;
          }) : <span style={small}>No sensors yet. When your Ledrix Hub and sensors are set up, they show here.</span>}
        </section>
        <section aria-labelledby="up" style={{ ...card, padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'baseline' }}><h2 id="up" style={{ ...h2, fontSize: 18, flexGrow: 1 }}>Coming up</h2><Link href={`/hub/work${q}`} style={{ ...link, fontSize: 14 }}>Work ›</Link></div>
          {upkeep.slice(0, 4).map(t => { const d = dueLabel(t); return (
            <div key={t.id} style={{ display: 'flex', gap: 10, alignItems: 'center', minHeight: 36 }}>
              <span style={{ flexGrow: 1, minWidth: 0 }}>{t.title}</span>
              <span style={{ fontSize: 13, whiteSpace: 'nowrap', color: d.tone === 'later' ? K.dim : K.due, fontWeight: d.tone === 'later' ? 400 : 600 }}>{d.text}</span>
            </div>); })}
          {!upkeep.length && <span style={small}>{data.tenureId ? 'Nothing scheduled.' : 'Your upkeep list shows here once your home is claimed in the app.'}</span>}
        </section>
        <OnYourPhone text="Walking the house and photos happen in the Ledrix Home app on your phone." />
      </aside>
    </div>
  </>);
}

function NeedRow({ n, first, q }: { n: Need; first: boolean; q: string }) {
  const l = needLine(n);
  return (
    <Link href={`/hub/notifications${q}&open=${encodeURIComponent(n.key)}`} style={{ color: K.ink, textDecoration: 'none' }}>
      <Row first={first}><Dot c={l.color} /><Two title={l.title} line={l.line} /><span style={{ fontSize: 13, fontWeight: 600, color: l.color, whiteSpace: 'nowrap' }}>{l.tag}</span></Row>
    </Link>
  );
}

const Big = ({ label, value }: { label: string; value: string }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
    <span style={{ fontSize: 13, color: K.dim }}>{label}</span>
    <span style={{ fontSize: 44, fontWeight: 300, lineHeight: 1 }}>{value}</span>
  </div>
);
const Tile = ({ href, big, label }: { href: string; big: string; label: string }) => (
  <Link href={href} style={{ ...card, padding: 16, minHeight: 96, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', color: K.ink, textDecoration: 'none' }}>
    <span style={{ fontSize: 34, fontWeight: 300, lineHeight: 1 }}>{big}</span>
    <span style={{ fontSize: 14, color: K.dim }}>{label}</span>
  </Link>
);

/** A quiet line drawing of a two-storey house, in the Ledrix Home ink. */
function House() {
  return (
    <svg width="150" height="110" viewBox="0 0 150 110" aria-hidden style={{ flexShrink: 0 }}>
      <path d="M10 52 75 10l65 42" fill="none" stroke={K.ink} strokeWidth="2.5" strokeLinejoin="round" />
      <rect x="22" y="46" width="106" height="58" fill={K.soft} stroke={K.ink} strokeWidth="2" />
      <rect x="66" y="72" width="18" height="32" fill={K.copper} />
      <rect x="34" y="58" width="20" height="16" fill="#fff" stroke={K.ink} strokeWidth="1.5" />
      <rect x="96" y="58" width="20" height="16" fill="#fff" stroke={K.ink} strokeWidth="1.5" />
      <path d="M2 104h146" stroke={K.line} strokeWidth="2" />
    </svg>
  );
}
