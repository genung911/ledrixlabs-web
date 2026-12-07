// Ledrix Home on the web — the homeowner hub at a desk (owner 2026-12-04, mockup UiMdQaEo3pEZVJE2rHMdxB "Mockup approved").
//
// Every read here runs AS THE SIGNED-IN PERSON (lib/supabaseClient — the homeowner session, never the inspector's), so
// the database's own rules (has_home_access, tenure_access) decide what they see. The one exception is the inspection
// itself: home_records is not readable by homeowners, so reports come through /api/home/records, which returns exactly
// what the Home Record shows.
//
// WHAT THE WEB CANNOT SEE, and says so instead of guessing:
//   • sensor readings — they never leave the phone or the home's hub (privacy ruling, ledrix-app sensorIngest.ts);
//   • photos — the phone keeps them as files on the phone (home_specs holds file:// paths, never shown here);
//   • the phone's own settings stored as facts (hub_url, collector_token, sensor_url_*, weather_loc_*).
import { supabase } from '@/lib/supabaseClient';

export type HomeRef = { id: string; address: string | null; yearBuilt: number | null; sqft: number | null; level: string; myName: string | null };
export type Item = {
  id: string; kind: string; name: string; room: string | null; systemId: string | null; nodeId: string | null;
  make: string | null; model: string | null; serial: string | null; year: number | null; status: string | null;
  statusNote: string | null; notes: string | null; origin: string | null; confirmedAt: string | null;
  where: { room?: string; note?: string } | null;
};
export type Fact = { nodeId: string; label: string; value: string };
export type Alert = {
  id: string; sensorId: string | null; room: string | null; kind: string; level: string; title: string; body: string | null;
  value: number | null; unit: string | null; usualLow: number | null; usualHigh: number | null; happenedAt: string;
  answer: string | null; answeredAt: string | null;
};
export type Reminder = {
  id: string; title: string; system: string | null; due: string | null; every: number; completed: boolean;
  snoozedUntil: string | null; notes: string | null; priority: string | null; lastDone: string | null;
  productName: string | null; productLink: string | null;
};
export type Project = { id: string; title: string; status: string | null; vendor: string | null; scope: string | null; scheduledFor: string | null; budget: string | null };
export type DoneEvent = { id: string; title: string; at: string; vendor: string | null; notes: string | null; costCents: number | null };
export type Finding = { id: string; title: string; system: string; severity: string; location: string; shareId: string; reportDate: string | null; status: 'open' | 'scheduled' | 'fixed'; scheduledOn: string | null; scheduledWith: string | null };
export type Report = { shareId: string; date: string | null; company: string | null; inspector: string | null; beds: number | null; baths: number | null; garage: string | null; yearBuilt: number | null; sqft: number | null; limitations: { item: string; reason: string }[] };
export type Doc = { id: string; name: string; url: string | null; kind: string | null; createdAt: string | null; system: string | null };
export type Person = { userId: string; level: string; name: string | null; receive: string | null; me: boolean };
/** A sensor as the hub names it (home_hub_sensors, #174) — the Mac collector's pods are not in home_items. */
export type HubSensor = { id: string; name: string };
/** The newest hourly average per sensor and kind (#174): latest[sensorId][kind] = { avg, hour }. */
export type Latest = Record<string, Partial<Record<'temperature' | 'humidity' | 'pressure', { avg: number; unit: string | null; hour: string }>>>;
export type PlanRoom = { id: string; name: string; kind: string; floor: string; x: number; y: number; w: number; d: number };

export type HubData = {
  home: HomeRef; tenureId: string | null; items: Item[]; facts: Fact[]; alerts: Alert[]; reminders: Reminder[];
  projects: Project[]; events: DoneEvent[]; findings: Finding[]; reports: Report[]; docs: Doc[]; people: Person[];
  plan: PlanRoom[]; frontFaces: string | null; weather: { lat: number; lon: number; label: string | null } | null;
  /** The floor plan the owner drew (home_specs home_floor_plan, as the phone saved it) and the house's outline
   *  (home_exterior, #171): what the 3D house is built from (ledrix-app 2026-12-06, "Floor plan on the website"). */
  drawing: unknown; exterior: unknown;
  /** What "Check your walls" confirmed on each side (hose bibs, meters): where the 3D house's labels go when the outline has no mark. */
  wallSides: Record<string, string[]> | null;
  hubSensors: HubSensor[]; latest: Latest; errors: string[];
};

const str = (v: unknown) => (v == null || v === '' ? null : String(v));
const num = (v: unknown) => { const n = Number(v); return v == null || v === '' || !Number.isFinite(n) ? null : n; };
const json = (v: unknown): any => { try { return JSON.parse(String(v ?? '')); } catch { return null; } };

/** A fact a person can read. Settings the phone stores as facts, JSON documents and phone file paths are not. */
const PRIVATE_FACT = /token|url|hub_|collector|weather_loc|item_photos_|item_place_|home_photo|home_inside_walk|home_wall_facts|home_household/i;
export function readableFact(nodeId: string, label: string, value: string): boolean {
  if (PRIVATE_FACT.test(nodeId) || PRIVATE_FACT.test(label)) return false;
  const v = value.trim();
  if (!v || v.startsWith('{') || v.startsWith('[') || /^file:|^https?:|^data:/i.test(v)) return false;
  return v.length <= 200;
}

/** Every home this person holds, most-trusted first. */
export async function myHomes(userId: string): Promise<HomeRef[]> {
  const { data, error } = await supabase.from('home_access')
    .select('level, display_name, expires_at, homes(id, address, year_built, sqft)').eq('user_id', userId);
  if (error) throw new Error('Could not read your homes.');
  const rank: Record<string, number> = { owner: 0, resident: 1, viewer: 2 };
  return (data ?? [])
    .filter((r: any) => r.homes && (!r.expires_at || Date.parse(r.expires_at) > Date.now()))
    .map((r: any) => ({ id: String(r.homes.id), address: str(r.homes.address), yearBuilt: num(r.homes.year_built), sqft: num(r.homes.sqft), level: String(r.level), myName: str(r.display_name) }))
    .sort((a, b) => (rank[a.level] ?? 9) - (rank[b.level] ?? 9));
}

async function token() { return (await supabase.auth.getSession()).data.session?.access_token ?? ''; }

/** One home, everything the hub shows. A part that fails to load is named in `errors`; the rest still shows. */
export async function loadHome(home: HomeRef, userId: string): Promise<HubData> {
  const errors: string[] = [];
  const h = home.id;
  const tenureQ = supabase.rpc('my_tenure', { p_home: h });
  const exteriorQ = supabase.from('home_exterior').select('payload').eq('home_id', h).maybeSingle();
  const [items, specs, alerts, events, docs, access, prefs, tenure, hubSensorRows, recentHours, records] = await Promise.all([
    supabase.from('home_items').select('id, kind, name, room, system_id, node_id, make, model, serial, year, status, status_note, notes, origin, confirmed_at').eq('home_id', h),
    supabase.from('home_specs').select('node_id, label, value').eq('home_id', h),
    supabase.from('home_alerts').select('id, sensor_id, room, kind, level, title, body, value, unit, usual_low, usual_high, happened_at, answer, answered_at').eq('home_id', h).order('happened_at', { ascending: false }).limit(60),
    supabase.from('maintenance_events').select('id, title, performed_at, vendor, notes, cost_cents').eq('home_id', h).order('performed_at', { ascending: false }).limit(60),
    supabase.from('home_documents').select('id, name, url, kind, created_at, system').eq('home_id', h).order('created_at', { ascending: false }),
    supabase.from('home_access').select('user_id, level, display_name').eq('home_id', h),
    supabase.from('home_alert_prefs').select('user_id, receive').eq('home_id', h),
    tenureQ,
    // #174 — quiet until the SQL is run (an error here just means no hourly data yet).
    supabase.from('home_hub_sensors').select('sensor_id, name').eq('home_id', h),
    supabase.from('home_sensor_hours').select('sensor_id, kind, hour, avg, unit').eq('home_id', h).gte('hour', new Date(Date.now() - 3 * 3600_000).toISOString()).order('hour', { ascending: true }),
    fetch('/api/home/records', { method: 'POST', headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ homeId: h }), cache: 'no-store' })
      .then(r => r.ok ? r.json() : Promise.reject()).catch(() => null),
  ]);
  for (const [name, r] of [['equipment', items], ['house facts', specs], ['alerts', alerts], ['history', events], ['papers', docs]] as const)
    if ((r as any).error) errors.push(name);
  if (!records) errors.push('inspection');

  const tenureId = tenure.error ? null : str(tenure.data);
  const [rem, proj] = tenureId ? await Promise.all([
    supabase.from('home_reminders').select('id, title, system, due_date, recurrence, completed, snoozed_until, notes, priority, last_done, product_name, product_link').eq('tenure_id', tenureId),
    supabase.from('home_projects').select('id, title, status, vendor, scope, scheduled_for, budget_estimate').eq('tenure_id', tenureId),
  ]) : [{ data: [], error: null }, { data: [], error: null }];
  if (rem.error) errors.push('upkeep');
  if (proj.error) errors.push('projects');

  // "Where it is" — the phone files it as a fact named after the item (item_place_<item id>).
  const specRows = (specs.data ?? []) as any[];
  const places = new Map<string, any>();
  let plan: PlanRoom[] = [];
  let frontFaces: string | null = null;
  let weather: HubData['weather'] = null;
  let drawing: unknown = null;
  let wallSides: HubData['wallSides'] = null;
  const facts: Fact[] = [];
  for (const s of specRows) {
    const node = String(s.node_id ?? ''), label = String(s.label ?? ''), value = String(s.value ?? '');
    if (node.startsWith('item_place_')) { const p = json(value); if (p) places.set(node.slice('item_place_'.length), p); continue; }
    if (node === 'home_inside_walk') plan = planFrom(json(value));
    if (node === 'home_front_faces') frontFaces = value.trim() || null;
    if (node === 'home_floor_plan') drawing = json(value);
    if (node === 'home_wall_facts') { const wf = json(value); if (wf && typeof wf === 'object') wallSides = Object.fromEntries(Object.entries(wf).map(([k, v]: [string, any]) => [k, Array.isArray(v?.features) ? v.features.map(String) : []])); }
    // The weather station's place (public weather for the town — not a reading from the house).
    if (node.startsWith('weather_loc_') && !weather) { const w = json(value); if (w && Number.isFinite(+w.lat) && Number.isFinite(+w.lon)) weather = { lat: +w.lat, lon: +w.lon, label: str(w.label) }; }
    if (readableFact(node, label, value)) facts.push({ nodeId: node, label: label || node, value });
  }

  const latest: Latest = {};
  for (const r of ((recentHours.error ? [] : recentHours.data) ?? []) as any[]) {
    (latest[String(r.sensor_id)] ??= {})[r.kind as 'temperature'] = { avg: Number(r.avg), unit: str(r.unit), hour: String(r.hour) };   // ascending, so the newest wins
  }
  const hubSensors: HubSensor[] = ((hubSensorRows.error ? [] : hubSensorRows.data) ?? []).map((r: any) => ({ id: String(r.sensor_id), name: String(r.name) }));

  const me = userId;
  const prefBy = new Map(((prefs.data ?? []) as any[]).map(p => [String(p.user_id), String(p.receive)]));
  const reports: Report[] = ((records?.reports ?? []) as any[]).map(r => ({
    shareId: String(r.shareId), date: str(r.date), company: str(r.company), inspector: str(r.inspector), beds: num(r.beds), baths: num(r.baths),
    garage: str(r.garage), yearBuilt: num(r.yearBuilt), sqft: num(r.sqft), limitations: r.limitations ?? [],
  }));
  const findings: Finding[] = [];
  for (const r of (records?.reports ?? []) as any[]) {
    const st = new Map(((r.statuses ?? []) as any[]).map(s => [String(s.ref), s]));
    for (const f of (r.findings ?? []) as any[]) {
      const sev = String(f.severity ?? '').toLowerCase();
      if (!['critical', 'deficiency', 'maintenance'].includes(sev)) continue;   // repairs, not what the house simply is
      const ref = String(f.id ?? ''); const s: any = st.get(ref);
      findings.push({ id: ref, title: String(f.issueTitle || f.issue || 'A finding'), system: String(f.reportSystemLabel || f.reportSystem || f.component || ''),
        severity: f.isSafety ? 'safety' : sev, location: String(f.location || f.room || ''), shareId: String(r.shareId), reportDate: str(r.date),
        status: (s?.status ?? 'open') as Finding['status'], scheduledOn: str(s?.scheduledOn), scheduledWith: str(s?.scheduledWith) });
    }
  }

  const ext = await exteriorQ;
  const exterior = ext.error ? null : (ext.data as any)?.payload ?? null;
  return {
    home, tenureId, errors, facts, plan, frontFaces, weather, hubSensors, latest, reports, findings, drawing, exterior, wallSides,
    items: ((items.data ?? []) as any[]).map(i => ({
      id: String(i.id), kind: String(i.kind), name: String(i.name ?? ''), room: str(i.room), systemId: str(i.system_id), nodeId: str(i.node_id),
      make: str(i.make), model: str(i.model), serial: str(i.serial), year: num(i.year), status: str(i.status), statusNote: str(i.status_note),
      notes: str(i.notes), origin: str(i.origin), confirmedAt: str(i.confirmed_at), where: places.get(String(i.id)) ?? null,
    })),
    alerts: ((alerts.data ?? []) as any[]).map(a => ({
      id: String(a.id), sensorId: str(a.sensor_id), room: str(a.room), kind: String(a.kind), level: String(a.level), title: String(a.title ?? ''),
      body: str(a.body), value: num(a.value), unit: str(a.unit), usualLow: num(a.usual_low), usualHigh: num(a.usual_high),
      happenedAt: String(a.happened_at), answer: str(a.answer), answeredAt: str(a.answered_at),
    })),
    reminders: ((rem.data ?? []) as any[]).map(r => ({
      id: String(r.id), title: String(r.title ?? ''), system: str(r.system), due: str(r.due_date), every: Math.max(0, parseInt(String(r.recurrence ?? ''), 10) || 0),
      completed: !!r.completed, snoozedUntil: str(r.snoozed_until), notes: str(r.notes), priority: str(r.priority), lastDone: str(r.last_done),
      productName: str(r.product_name), productLink: str(r.product_link),
    })),
    projects: ((proj.data ?? []) as any[]).map(p => ({ id: String(p.id), title: String(p.title ?? ''), status: str(p.status), vendor: str(p.vendor), scope: str(p.scope), scheduledFor: str(p.scheduled_for), budget: str(p.budget_estimate) })),
    events: ((events.data ?? []) as any[]).map(e => ({ id: String(e.id), title: String(e.title ?? ''), at: String(e.performed_at), vendor: str(e.vendor), notes: str(e.notes), costCents: num(e.cost_cents) })),
    docs: ((docs.data ?? []) as any[]).map(d => ({ id: String(d.id), name: String(d.name ?? 'Document'), url: /^https:/i.test(String(d.url ?? '')) ? String(d.url) : null, kind: str(d.kind), createdAt: str(d.created_at), system: str(d.system) })),
    people: ((access.data ?? []) as any[]).map(p => ({ userId: String(p.user_id), level: String(p.level), name: str(p.display_name), receive: prefBy.get(String(p.user_id)) ?? null, me: String(p.user_id) === me })),
  };
}

/** The inside walk's rooms, placed where the phone laid them out (feet; x across from the left, y back from the front). */
function planFrom(walk: any): PlanRoom[] {
  if (!walk || !Array.isArray(walk.rooms) || !walk.plans) return [];
  const out: PlanRoom[] = [];
  for (const r of walk.rooms) {
    const p = walk.plans[r?.id];
    if (!p || ![p.x, p.y, p.w, p.d].every((n: unknown) => Number.isFinite(Number(n)))) continue;
    out.push({ id: String(r.id), name: String(r.read?.name ?? 'Room'), kind: String(r.read?.kind ?? ''), floor: String(r.floor ?? 'main'), x: +p.x, y: +p.y, w: +p.w, d: +p.d });
  }
  return out;
}

// ── dates ───────────────────────────────────────────────────────────────────────────────────────────────────────────
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const addDays = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
export const daysUntil = (iso: string | null) => (iso ? Math.round((Date.parse(`${iso.slice(0, 10)}T12:00:00`) - Date.parse(`${today()}T12:00:00`)) / 86400000) : null);
export const shortDate = (iso: string | null) => { const t = iso ? Date.parse(iso.length === 10 ? `${iso}T12:00:00` : iso) : NaN; return Number.isFinite(t) ? new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ''; };
export const ago = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (!Number.isFinite(m)) return '';
  if (m < 60) return m <= 1 ? 'just now' : `${m} minutes ago`;
  if (m < 1440) return `${Math.round(m / 60)} hour${Math.round(m / 60) === 1 ? '' : 's'} ago`;
  return shortDate(iso);
};

// ── upkeep, as the phone reads it (ledrix-app MaintenanceEngine) ────────────────────────────────────────────────────
/** Showing now: not finished, not snoozed. */
export const liveReminders = (rs: Reminder[]) => rs.filter(r => !r.completed && !(r.snoozedUntil && r.snoozedUntil > today()));
/** Due within a week, or overdue. */
export const dueSoon = (r: Reminder) => { const d = daysUntil(r.due); return d != null && d <= 7; };
export function dueLabel(r: Reminder): { text: string; tone: 'due' | 'soon' | 'later' } {
  const d = daysUntil(r.due);
  if (d == null) return { text: 'No date', tone: 'later' };
  if (d < 0) return { text: `${-d} day${d === -1 ? '' : 's'} late`, tone: 'due' };
  if (d === 0) return { text: 'Due today', tone: 'due' };
  if (d <= 7) return { text: `Due ${shortDate(r.due)}`, tone: 'soon' };
  return { text: shortDate(r.due), tone: 'later' };
}

/** "I've done it" — the same change the phone's completeMaintenanceTask makes, written to the one shared list
 *  (home_reminders, synced both ways by ledrix-app upkeepSync). A repeating task rolls to its next date; a one-off is
 *  finished. The done-history gets a row as the phone's does. */
export async function markReminderDone(d: HubData, r: Reminder): Promise<void> {
  const now = today();
  const { error } = await supabase.from('home_reminders').update({
    last_done: now, completed: r.every <= 0, due_date: r.every > 0 ? addDays(now, r.every) : r.due,
    snoozed_until: null, updated_at: new Date().toISOString(),
  }).eq('id', r.id);
  if (error) throw new Error('Could not save that. Try again.');
  await supabase.from('maintenance_events').insert({
    id: `web_${crypto.randomUUID()}`, home_id: d.home.id, task_id: r.id, title: r.title, performed_at: new Date().toISOString(),
    actor_kind: 'homeowner', source: 'web',
  });
}
/** Undo a tick made on this page (the previous values are put back). */
export async function restoreReminder(r: Reminder): Promise<void> {
  const { error } = await supabase.from('home_reminders').update({
    last_done: r.lastDone, completed: r.completed, due_date: r.due, snoozed_until: r.snoozedUntil, updated_at: new Date().toISOString(),
  }).eq('id', r.id);
  if (error) throw new Error('Could not undo that. Try again.');
}
/** Snooze two weeks, as the phone's default. */
export async function snoozeReminder(r: Reminder, days = 14): Promise<void> {
  const { error } = await supabase.from('home_reminders').update({ snoozed_until: addDays(today(), days), updated_at: new Date().toISOString() }).eq('id', r.id);
  if (error) throw new Error('Could not snooze that. Try again.');
}
/** "Was that a real problem?" — the answer the phone's HomeAlertAnswerScreen records. */
export async function answerAlert(id: string, answer: 'real_problem' | 'explained' | 'false_alarm'): Promise<void> {
  const { error } = await supabase.rpc('answer_home_alert', { p_id: id, p_answer: answer, p_note: null });
  if (error) throw new Error('Could not save your answer. Try again.');
}
/** A repair's state — the same RPC the Home Record and the phone use. */
export async function setRepair(f: Finding, status: Finding['status']): Promise<void> {
  const { error } = await supabase.rpc('set_finding_status', { p_share_id: f.shareId, p_ref: f.id, p_status: status, p_ask_check: false, p_note: null });
  if (error) throw new Error('Could not save that. Try again.');
}
/** Who gets alerts: all, urgent only, or none — for yourself. */
export async function setMyAlerts(homeId: string, receive: 'all' | 'urgent' | 'none'): Promise<void> {
  const { error } = await supabase.rpc('set_home_alert_pref', { p_home: homeId, p_receive: receive });
  if (error) throw new Error('Could not save that. Try again.');
}

// ── the house, in the four areas of the House page ──────────────────────────────────────────────────────────────────
export type Area = 'Structure' | 'Systems' | 'Utility' | 'Safety';
export function areaOf(i: Item): Area {
  const s = `${i.systemId ?? ''} ${i.nodeId ?? ''} ${i.name}`.toLowerCase();
  if (/smoke|co_|carbon|extinguish|detector|alarm|safety|radon/.test(s)) return 'Safety';
  if (/meter|shut|panel|elec_service|main_water|utility|gas_/.test(s)) return 'Utility';
  if (/roof|found|siding|window|door|struct|exterior_wall|attic|crawl|framing|deck|gutter/.test(s)) return 'Structure';
  return 'Systems';
}

// ── what needs the homeowner — the Home page's "Needs you" and the Notifications page ─────────────────────────────
export type Need =
  | { kind: 'sens'; key: string; alert: Alert }
  | { kind: 'care'; key: string; reminder: Reminder }
  | { kind: 'rep'; key: string; finding: Finding }
  | { kind: 'guess'; key: string; items: Item[] };
/** An alert still waiting on "was that a real problem?", from the last week. */
export const openAlert = (a: Alert) => !a.answer && Date.now() - Date.parse(a.happenedAt) < 7 * 86400000;
export function needsOf(d: HubData): Need[] {
  const out: Need[] = [];
  for (const a of d.alerts.filter(openAlert)) out.push({ kind: 'sens', key: `a:${a.id}`, alert: a });
  for (const r of liveReminders(d.reminders).filter(dueSoon).sort((x, y) => String(x.due).localeCompare(String(y.due)))) out.push({ kind: 'care', key: `r:${r.id}`, reminder: r });
  for (const f of d.findings.filter(f => f.status !== 'fixed')) out.push({ kind: 'rep', key: `f:${f.shareId}:${f.id}`, finding: f });
  const guesses = d.items.filter(i => i.origin === 'starter' && !i.confirmedAt);
  if (guesses.length) out.push({ kind: 'guess', key: 'guesses', items: guesses });
  return out;
}

/** The sky at the home now, for the 3D house (ledrix-app houseSky): the hour's weather code and temperature, and a freeze
 *  tonight when the day's low is at or under 32°. Same public source and the same rounded place as outsideNow. */
export async function skyAt(w: NonNullable<HubData['weather']>): Promise<{ code: number; tempF: number; low: number } | null> {
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${w.lat.toFixed(1)}&longitude=${w.lon.toFixed(1)}&current=temperature_2m,weather_code&daily=temperature_2m_min&temperature_unit=fahrenheit&forecast_days=1&timezone=auto`;
  try {
    const j = await (await fetch(u)).json();
    const code = Number(j?.current?.weather_code), tempF = Number(j?.current?.temperature_2m), low = Number(j?.daily?.temperature_2m_min?.[0]);
    return Number.isFinite(code) && Number.isFinite(tempF) ? { code, tempF, low } : null;
  } catch { return null; }
}

/** Outside now and tonight's low, from Open-Meteo for the home's town (the same public source the phone uses). */
export type Outside = { now: number; low: number; high: number; label: string | null };
export async function outsideNow(w: NonNullable<HubData['weather']>): Promise<Outside | null> {
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${w.lat.toFixed(1)}&longitude=${w.lon.toFixed(1)}&current=temperature_2m&daily=temperature_2m_min,temperature_2m_max&temperature_unit=fahrenheit&forecast_days=1&timezone=auto`;
  try {
    const j = await (await fetch(u)).json();
    const now = Number(j?.current?.temperature_2m), low = Number(j?.daily?.temperature_2m_min?.[0]), high = Number(j?.daily?.temperature_2m_max?.[0]);
    return Number.isFinite(now) ? { now: Math.round(now), low: Math.round(low), high: Math.round(high), label: w.label } : null;
  } catch { return null; }
}

// ── sensors on the web (#174): the hub's hourly averages ───────────────────────────────────────────────────────────
export type SensorRef = { id: string; name: string; room: string | null; weather: boolean; itemId: string | null };
/** Every sensor of the home: those recorded in the app, then any the hub reports that the app's list doesn't have. */
export function sensorsOf(d: HubData): SensorRef[] {
  const out: SensorRef[] = d.items.filter(i => i.kind === 'sensor' || i.kind === 'weather')
    .map(i => ({ id: i.id, name: i.name, room: i.room, weather: i.kind === 'weather', itemId: i.id }));
  const have = new Set(out.map(s => s.id));
  const hasWeather = out.some(s => s.weather);
  for (const h of d.hubSensors) {
    if (have.has(h.id)) continue;
    const weather = h.id === 'weather_outdoor';
    if (weather && hasWeather) { const w = out.find(s => s.weather)!; w.id = h.id; continue; }   // one Outside, fed by the hub
    out.push({ id: h.id, name: h.name, room: null, weather, itemId: null });
  }
  return out;
}
export type Point = { t: number; avg: number; min: number | null; max: number | null };
/** One sensor's hourly averages for the last `days` days (≤ 31 → at most 744 rows, inside one page). */
export async function sensorHours(homeId: string, sensorId: string, kind: 'temperature' | 'humidity', days: number): Promise<Point[]> {
  const { data, error } = await supabase.from('home_sensor_hours').select('hour, avg, min, max')
    .eq('home_id', homeId).eq('sensor_id', sensorId).eq('kind', kind)
    .gte('hour', new Date(Date.now() - days * 86400_000).toISOString()).order('hour', { ascending: true }).limit(1000);
  if (error) return [];
  return (data ?? []).map((r: any) => ({ t: Date.parse(r.hour), avg: Number(r.avg), min: num(r.min), max: num(r.max) }));
}
/** Outside, hour by hour, from Open-Meteo for the home's town — when the hub sends no outdoor series of its own. */
export async function outsideHours(w: NonNullable<HubData['weather']>, kind: 'temperature' | 'humidity', days: number): Promise<Point[]> {
  const v = kind === 'temperature' ? 'temperature_2m' : 'relative_humidity_2m';
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${w.lat.toFixed(1)}&longitude=${w.lon.toFixed(1)}&hourly=${v}&temperature_unit=fahrenheit&past_days=${Math.min(92, Math.ceil(days))}&forecast_days=1&timezone=UTC`;
  try {
    const j = await (await fetch(u)).json();
    const ts: string[] = j?.hourly?.time ?? [], vs: number[] = j?.hourly?.[v] ?? [];
    const since = Date.now() - days * 86400_000, now = Date.now();
    return ts.map((t, i) => ({ t: Date.parse(`${t}:00Z`), avg: Number(vs[i]), min: null, max: null })).filter(p => p.t >= since && p.t <= now && Number.isFinite(p.avg));
  } catch { return []; }
}
/** "Inside": the newest hourly temperatures of the living-space sensors, averaged (not the garage, crawlspace, attic). */
const NOT_LIVING = /garage|crawl|attic|outside|outdoor|exterior|basement|shed|freezer|fridge/i;
export function insideNow(d: HubData): number | null {
  const temps = sensorsOf(d).filter(s => !s.weather && !NOT_LIVING.test(`${s.name} ${s.room ?? ''}`))
    .map(s => d.latest[s.id]?.temperature).filter((t): t is { avg: number; unit: string | null; hour: string } => !!t && Date.now() - Date.parse(t.hour) < 3 * 3600_000);
  return temps.length ? Math.round(temps.reduce((a, t) => a + t.avg, 0) / temps.length) : null;
}
