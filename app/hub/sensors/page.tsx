'use client';

// Hub · Sensors — each sensor with its latest hour, a Day / Week / Month chart against outside, its alerts, and who gets
// them (mockup board "Sensors").
//
// THE CHART IS HOURLY AVERAGES (owner 2026-12-04 "Yes do the hourly"; SQL #174). The hub sends one average per sensor
// per hour; the raw readings stay in the house. Outside is the hub's own weather series when it sends one, else
// Open-Meteo for the home's town.
import { useEffect, useMemo, useState } from 'react';
import { useHub } from '../HubShell';
import { K, card, chip, small, h2, List, Row, Two, Dot, PageHead, OnYourPhone } from '../ui';
import { ago, outsideHours, outsideNow, sensorHours, sensorsOf, setMyAlerts, shortDate, type Outside, type Point, type SensorRef } from '@/lib/hub/data';

const ANSWER: Record<string, string> = { real_problem: 'A real problem', explained: 'There was a reason', false_alarm: 'Ledrix got it wrong' };
const RECEIVE: Record<string, string> = { all: 'Every alert', urgent: 'Urgent only', none: 'None' };
const RANGES = [['Day', 1], ['Week', 7], ['Month', 31]] as const;
type Kind = 'temperature' | 'humidity';

export default function Sensors() {
  const { data, reload } = useHub();
  const sensors = sensorsOf(data);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [out, setOut] = useState<Outside | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { if (data.weather) outsideNow(data.weather).then(setOut); }, [data.weather]);

  const sel = sensors.find(s => s.id === pickedId) ?? sensors.find(s => !s.weather) ?? sensors[0];
  const alerts = sel ? data.alerts.filter(a => a.sensorId === sel.id || (sel.itemId && a.sensorId === sel.itemId)) : [];
  const me = data.people.find(p => p.me);
  const mine = (me?.receive ?? 'all') as 'all' | 'urgent' | 'none';
  const hubOutside = sensors.find(s => s.weather && data.latest[s.id]?.temperature);

  const save = async (r: 'all' | 'urgent' | 'none') => {
    setErr('');
    try { await setMyAlerts(data.home.id, r); await reload(); } catch (e) { setErr((e as Error).message); }
  };

  if (!sensors.length) return (<>
    <PageHead title="Sensors" />
    <div style={{ ...card, padding: 18, fontSize: 15 }}>No sensors yet. When your Ledrix Hub and sensors are set up, they show here with a chart of each hour.</div>
  </>);

  const newest = Object.values(data.latest).flatMap(k => Object.values(k)).map(v => v!.hour).sort().pop();
  return (<>
    <PageHead title="Sensors" sub={`${sensors.length} sensor${sensors.length === 1 ? '' : 's'}${newest ? ` · last hour ${ago(newest)}` : ''}`} />
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 12 }}>
      {sensors.map(s => {
        const open = data.alerts.find(a => (a.sensorId === s.id || a.sensorId === s.itemId) && !a.answer);
        const t = data.latest[s.id]?.temperature, h = data.latest[s.id]?.humidity;
        const big = t ? `${Math.round(t.avg)}°` : s.weather && out ? `${out.now}°` : null;
        return (
          <button key={s.id} type="button" aria-pressed={sel?.id === s.id} onClick={() => setPickedId(s.id)} style={{ minHeight: 112, padding: 16, borderRadius: 16, background: open ? K.redSoft : '#fff', border: `2px solid ${sel?.id === s.id ? K.ink : 'transparent'}`, display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-start', font: 'inherit', color: K.ink, cursor: 'pointer', textAlign: 'left' }}>
            <span style={{ fontSize: 13, color: K.dim }}>{s.name}</span>
            {big ? <span style={{ fontSize: 36, fontWeight: 300, lineHeight: 1, color: open ? K.red : K.ink }}>{big}</span> : <span style={{ fontSize: 15, fontWeight: 600, color: open ? K.red : K.ink }}>{open ? '! Needs a look' : 'No hours yet'}</span>}
            <span style={{ fontSize: 13, color: K.dim }}>{h ? `${Math.round(h.avg)}% humidity` : s.weather && out ? `Low ${out.low}° · high ${out.high}°` : s.room ?? ' '}</span>
          </button>
        );
      })}
    </div>

    {sel && <Chart key={sel.id} sensor={sel} homeId={data.home.id} weather={data.weather} outsideId={hubOutside && !sel.weather ? hubOutside.id : null} />}

    {sel && !sel.weather && <section aria-labelledby="al" style={{ ...card, borderRadius: 18, padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h2 id="al" style={{ ...h2, fontSize: 18 }}>Alerts from {sel.name}</h2>
      {alerts.length ? <List>{alerts.map((a, i) => (
        <Row key={a.id} first={i === 0}>
          <Dot c={a.answer ? K.faint : K.red} />
          <Two title={a.title} line={`${shortDate(a.happenedAt)} · ${ago(a.happenedAt)}`} />
          <span style={{ fontSize: 13, fontWeight: 600, color: a.answer ? K.dim : K.red, whiteSpace: 'nowrap' }}>{a.answer ? ANSWER[a.answer] ?? 'Answered' : '! Needs a look'}</span>
        </Row>))}</List>
        : <span style={small}>No alerts from this sensor. Its limits are set on your hub, in the Ledrix Home app.</span>}
    </section>}

    <section aria-labelledby="who" style={{ ...card, borderRadius: 18, padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h2 id="who" style={{ ...h2, fontSize: 18 }}>Who gets alerts</h2>
      {data.people.map(p => (
        <div key={p.userId} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', minHeight: 40 }}>
          <span style={{ flexGrow: 1, fontWeight: p.me ? 600 : 400 }}>{p.me ? 'You' : p.name ?? 'Someone in your home'}<span style={{ ...small, marginLeft: 8 }}>{p.level === 'owner' ? 'Owner' : p.level === 'resident' ? 'Lives here' : 'Can look'}</span></span>
          {p.me ? (
            <div role="group" aria-label="Alerts you get" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(['all', 'urgent', 'none'] as const).map(r => <button key={r} type="button" aria-pressed={mine === r} onClick={() => save(r)} style={chip(mine === r)}>{RECEIVE[r]}</button>)}
            </div>
          ) : <span style={{ fontSize: 14, color: K.dim }}>{RECEIVE[p.receive ?? 'all']}</span>}
        </div>
      ))}
      {err && <span role="alert" style={{ color: K.red, fontSize: 14 }}>{err}</span>}
      <span style={small}>Alerts come by push to the Ledrix Home app. To add someone, use Add someone in the app.</span>
    </section>
  </>);
}

/** One sensor's hours, Day / Week / Month, temperature or humidity, with outside as a dashed slate line. */
function Chart({ sensor, homeId, weather, outsideId }: { sensor: SensorRef; homeId: string; weather: { lat: number; lon: number; label: string | null } | null; outsideId: string | null }) {
  const [days, setDays] = useState(1);
  const [kind, setKind] = useState<Kind>('temperature');
  const [pts, setPts] = useState<Point[] | null>(null);
  const [outPts, setOutPts] = useState<Point[]>([]);
  useEffect(() => {
    let live = true; setPts(null);
    sensorHours(homeId, sensor.id, kind, days).then(p => { if (live) setPts(p); });
    if (!sensor.weather) {
      (outsideId ? sensorHours(homeId, outsideId, kind, days) : weather ? outsideHours(weather, kind, days) : Promise.resolve([] as Point[]))
        .then(p => { if (live) setOutPts(p); });
    } else setOutPts([]);
    return () => { live = false; };
  }, [homeId, sensor.id, sensor.weather, kind, days, outsideId, weather]);

  const W = 900, H = 260, L = 44, R = 10, T = 14, B = 30;
  const g = useMemo(() => {
    if (!pts?.length) return null;
    const t1 = Date.now(), t0 = t1 - days * 86400_000;
    const vals = [...pts.map(p => p.avg), ...outPts.map(p => p.avg)];
    let lo = Math.floor(Math.min(...vals)), hi = Math.ceil(Math.max(...vals));
    if (hi - lo < 6) { const m = (hi + lo) / 2; lo = Math.floor(m - 3); hi = Math.ceil(m + 3); }
    const x = (t: number) => L + ((t - t0) / (t1 - t0)) * (W - L - R);
    const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    // A gap of more than 2 hours breaks the line rather than drawing across missing hours.
    const path = (ps: Point[]) => ps.filter(p => p.t >= t0).map((p, i, a) => `${i && p.t - a[i - 1].t <= 2 * 3600_000 ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.avg).toFixed(1)}`).join('');
    const ticks = days === 1 ? [0, 6, 12, 18, 24].map(h => t0 + h * 3600_000) : Array.from({ length: days === 7 ? 8 : 5 }, (_, i) => t0 + (i * (t1 - t0)) / (days === 7 ? 7 : 4));
    const label = (t: number) => new Date(t).toLocaleString('en-US', days === 1 ? { hour: 'numeric' } : { month: 'short', day: 'numeric' });
    const last = pts[pts.length - 1];
    return { lo, hi, y, x, line: path(pts), out: path(outPts), ticks, label, last };
  }, [pts, outPts, days]);

  const unit = kind === 'temperature' ? '°' : '%';
  const lastAvg = g?.last ? `${Math.round(g.last.avg)}${unit}` : null;
  const span = pts?.length ? { lo: Math.round(Math.min(...pts.map(p => p.min ?? p.avg))), hi: Math.round(Math.max(...pts.map(p => p.max ?? p.avg))) } : null;
  return (
    <section aria-labelledby="ch" style={{ ...card, borderRadius: 18, padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
        <h2 id="ch" style={{ ...h2, fontSize: 22 }}>{sensor.name}</h2>
        {lastAvg && <span style={{ fontSize: 14, color: K.dim }}>{lastAvg} in the last hour{span ? ` · ${span.lo}–${span.hi}${unit} over the ${days === 1 ? 'day' : days === 7 ? 'week' : 'month'}` : ''}</span>}
        <span style={{ flexGrow: 1 }} />
        <div role="group" aria-label="What to show" style={{ display: 'flex', gap: 6 }}>
          <button type="button" aria-pressed={kind === 'temperature'} onClick={() => setKind('temperature')} style={chip(kind === 'temperature')}>Temperature</button>
          <button type="button" aria-pressed={kind === 'humidity'} onClick={() => setKind('humidity')} style={chip(kind === 'humidity')}>Humidity</button>
        </div>
        <div role="group" aria-label="Time range" style={{ display: 'flex', gap: 6 }}>
          {RANGES.map(([l, d]) => <button key={l} type="button" aria-pressed={days === d} onClick={() => setDays(d)} style={chip(days === d)}>{l}</button>)}
        </div>
      </div>
      {pts === null ? <div style={{ height: H, ...small, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Loading…</div>
        : !g ? <OnYourPhone text={`No hours from ${sensor.name} yet. Your hub sends one average each hour; the first ones show here within the hour.`} />
        : <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${sensor.name} ${kind}, hourly, the last ${days === 1 ? 'day' : days === 7 ? 'week' : 'month'}: ${lastAvg} in the last hour`}>
            {[g.lo, (g.lo + g.hi) / 2, g.hi].map(v => <g key={v}><line x1={L} x2={W - R} y1={g.y(v)} y2={g.y(v)} stroke={K.line} /><text x={L - 8} y={g.y(v) + 4} textAnchor="end" fontSize="12" fill={K.dim}>{Math.round(v)}{unit}</text></g>)}
            {g.ticks.map(t => <text key={t} x={g.x(t)} y={H - 8} textAnchor="middle" fontSize="12" fill={K.dim}>{g.label(t)}</text>)}
            {g.out && <path d={g.out} fill="none" stroke={K.slate} strokeWidth="1.5" strokeDasharray="4 4" />}
            <path d={g.line} fill="none" stroke={K.ink} strokeWidth="2.5" strokeLinejoin="round" />
            <circle cx={g.x(g.last.t)} cy={g.y(g.last.avg)} r="4" fill={K.copper} />
          </svg>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, fontSize: 13, color: K.dim }}>
        <span>━ {sensor.name}</span>{!sensor.weather && g?.out && <span style={{ color: K.slate }}>┅ Outside</span>}
        <span>Hourly averages from your hub. The raw readings stay in your house.</span>
      </div>
    </section>
  );
}
