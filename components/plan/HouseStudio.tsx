'use client';

// HouseStudio — the floor plan on the website, viewing and building (ledrix-app 2026-12-06, "Floor plan on the website":
// "Oh we can mention floor plan now… Building too"; desktop mockup JXnr2ncyMdQ4438GQJtBTy, "Approved"; weather and thin
// lines, mockup RLUTmcR19V2R8f2qRdD2Rr, "Approved").
//
// The phone's 3D house in the Home Record's House tab. The house is built by the same code the phone runs —
// lib/plan/core/home/** are byte-identical copies (house3d → the pieces, house3dScene → the meshes, drawnHouse → the floors
// from the drawing, houseTags → the thin lines, houseSky → the weather look) — so the phone and the website show the same
// house. Here: a mouse drags to turn and tilt, the wheel zooms, a click picks or places; W A S D (or the arrows) walk;
// ⌘Z undoes. The bar under the house is the phone's (Rooms, Walls, Doors, Windows, Stairs; Yard, Floors & paint,
// Furniture later); what's picked shows in the panel on the right. Every change saves the drawing as the phone does, and
// the phone takes it on its next sync. Someone who can only view the home gets the house without the bar.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import * as THREE from 'three';
import { house3d, clear, type Level3, type Pt } from '@/lib/plan/core/home/house3d';
import { buildScene } from '@/lib/plan/core/home/house3dScene';
import { houseSky, skyLine, type HouseSky } from '@/lib/plan/core/home/houseSky';
import { houseTags, outsideFeats, type Tag3, type TagLayer } from '@/lib/plan/core/home/houseTags';
import { doorAt, doorSeg, sharedWallAt, WIN_STYLES, type DrawDoor, type DoorKind, type WinStyle } from '@/lib/plan/core/home/drawPlan';
import { STRAIGHT, arrives, type StairShape } from '@/lib/plan/core/home/stairs';
import type { Floor } from '@/lib/plan/core/home/insideWalk';
import { drawingOf, levelsOf, runsOf, saveDrawing, type Drawing } from '@/lib/plan/web';
import { skyAt, type HubData } from '@/lib/hub/data';

const C = { ink: '#2B2C2F', dim: '#67645E', line: '#DDD7CD', card: '#FFFFFF', soft: '#F7F5F1', cu: '#A85A26', cuSoft: '#F3E3D4', red: '#B4232A' };
type Section = 'rooms' | 'walls' | 'doors' | 'windows' | 'stairs' | 'yard' | 'finish' | 'furniture';
const SECTIONS: Array<{ k: Section; name: string; later?: boolean }> = [
  { k: 'rooms', name: 'Rooms' }, { k: 'walls', name: 'Walls' }, { k: 'doors', name: 'Doors' }, { k: 'windows', name: 'Windows' }, { k: 'stairs', name: 'Stairs' },
  { k: 'yard', name: 'Yard', later: true }, { k: 'finish', name: 'Floors & paint', later: true }, { k: 'furniture', name: 'Furniture', later: true }];
const DOOR_KINDS: Array<{ k: DoorKind; name: string }> = [{ k: 'door', name: 'Door' }, { k: 'french', name: 'French' }, { k: 'sliding', name: 'Glass slider' },
  { k: 'bifold', name: 'Bifold' }, { k: 'barn', name: 'Barn' }, { k: 'pocket', name: 'Pocket' }, { k: 'opening', name: 'Opening' }];
const WIN_ORDER: WinStyle[] = ['standard', 'tall', 'picture', 'high', 'slider', 'small'];
const WIDTHS = { window: [[2, '2′'], [3, '3′'], [4, '4′'], [5, '5′'], [6, '6′'], [8, '8′']], door: [[2.5, '2′ 6″'], [3, '3′'], [4, '4′'], [5, '5′'], [6, '6′'], [8, '8′']] } as const;
type Layers = Record<TagLayer | 'weather' | 'names', boolean>;
const LAYER_WORD: Array<[keyof Layers, string]> = [['needs', 'Needs you'], ['sensors', 'Sensors'], ['equip', 'Equipment'], ['shut', 'Shut-offs'], ['weather', 'Weather'], ['names', 'Room names']];
const FLOOR_WORD: Record<string, string> = { main: 'Main floor', upper: 'Upstairs', lower: 'Basement', all: 'All floors' };
type Arm = { kind: 'door'; door: DoorKind } | { kind: 'window'; style: WinStyle } | { kind: 'wall'; to: 'open' | 'half' | 'wall' } | null;

// ── the little drawings (the phone's OpeningKinds) ──
function WinPic({ s }: { s: WinStyle }) {
  const ws = WIN_STYLES[s], ft = 6.2, top = 4, y0 = top + (8.5 - ws.head) * ft, y1 = top + (8.5 - ws.sill) * ft;
  const [x0, x1] = s === 'high' ? [6, 58] : s === 'picture' ? [8, 56] : s === 'small' ? [24, 40] : [14, 50];
  return (<svg width={64} height={60} viewBox="0 0 64 60" aria-hidden="true"><rect x={2} y={top} width={60} height={8.5 * ft} rx={2} fill="#E9E5DE" />
    <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} fill="#8CCBFF" fillOpacity={0.55} stroke="#fff" strokeWidth={1.6} />
    {s === 'standard' || s === 'tall' ? <line x1={x0} y1={(y0 + y1) / 2} x2={x1} y2={(y0 + y1) / 2} stroke="#fff" strokeWidth={1.4} /> : null}
    {s === 'slider' ? <line x1={(x0 + x1) / 2} y1={y0} x2={(x0 + x1) / 2} y2={y1} stroke="#fff" strokeWidth={1.4} /> : null}
    {s === 'high' ? [1, 2].map(i => <line key={i} x1={x0 + ((x1 - x0) * i) / 3} y1={y0} x2={x0 + ((x1 - x0) * i) / 3} y2={y1} stroke="#fff" strokeWidth={1.2} />) : null}</svg>);
}
function DoorPic({ k }: { k: DoorKind }) {
  const T = 8, B = 58, leaf = (x: number, w: number, glass = false) => <rect key={x} x={x} y={T} width={w} height={B - T} fill={glass ? '#8CCBFF' : '#7A5A40'} fillOpacity={glass ? 0.5 : 1} stroke="#fff" strokeWidth={1.3} />;
  return (<svg width={64} height={60} viewBox="0 0 64 60" aria-hidden="true"><rect x={2} y={2} width={60} height={56} rx={2} fill="#E9E5DE" />
    {k === 'door' ? <>{leaf(20, 24)}<circle cx={40} cy={34} r={1.6} fill="#D89355" /></> : null}
    {k === 'french' ? <>{leaf(12, 20, true)}{leaf(32, 20, true)}</> : null}
    {k === 'sliding' ? <>{leaf(8, 26, true)}{leaf(30, 26, true)}</> : null}
    {k === 'bifold' ? [16, 24, 32, 40].map((x, i) => <rect key={x} x={x} y={T} width={8} height={B - T} fill={i % 2 ? '#6A4C36' : '#7A5A40'} stroke="#fff" strokeWidth={1} />) : null}
    {k === 'barn' ? <><line x1={6} y1={6} x2={58} y2={6} stroke="#D89355" strokeWidth={2.2} />{leaf(26, 28)}</> : null}
    {k === 'pocket' ? <><rect x={20} y={T} width={24} height={B - T} fill="#fff" stroke="#999" strokeWidth={1.3} strokeDasharray="3 2" />{leaf(36, 8)}</> : null}
    {k === 'opening' ? <rect x={18} y={T} width={28} height={B - T} fill="#fff" stroke="#D89355" strokeWidth={1.6} /> : null}</svg>);
}
function Strip({ window: win, style, kind, onWindow, onDoor }: { window: boolean; style?: WinStyle; kind?: DoorKind; onWindow?: (s: WinStyle) => void; onDoor?: (k: DoorKind) => void }) {
  const card = (key: string, on: boolean, name: string, pic: ReactNode, f: () => void) => (
    <button key={key} type="button" onClick={f} aria-pressed={on} style={{ width: 84, flex: 'none', borderRadius: 12, border: `${on ? 2 : 1}px solid ${on ? C.cu : C.line}`, background: on ? C.cuSoft : C.soft, padding: '6px 2px 5px', display: 'grid', justifyItems: 'center', gap: 2, cursor: 'pointer', font: 'inherit', fontSize: 12, color: C.ink }}>
      {pic}<span style={{ fontWeight: on ? 700 : 500 }}>{name}</span></button>);
  return (<div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
    {win ? WIN_ORDER.map(s => card(s, (style ?? 'standard') === s, WIN_STYLES[s].name, <WinPic s={s} />, () => onWindow?.(s)))
      : DOOR_KINDS.map(d => card(d.k, kind === d.k, d.name, <DoorPic k={d.k} />, () => onDoor?.(d.k)))}</div>);
}
const chip = (on: boolean): CSSProperties => ({ minHeight: 34, padding: '0 12px', borderRadius: 17, border: `1px solid ${on ? C.cu : C.line}`, background: on ? C.cuSoft : C.card, color: C.ink, font: 'inherit', fontSize: 14, fontWeight: on ? 700 : 500, cursor: 'pointer' });
const tool: CSSProperties = { width: 44, height: 44, borderRadius: 12, border: `1px solid ${C.line}`, background: 'rgba(255,255,255,0.95)', display: 'grid', placeItems: 'center', cursor: 'pointer', font: '700 13px inherit', color: C.ink, boxShadow: '0 3px 8px rgba(0,0,0,0.12)' };

export default function HouseStudio({ data, editable }: { data: HubData; editable: boolean }) {
  const start = useMemo(() => drawingOf(data.drawing, data.exterior), [data.drawing, data.exterior]);
  const shape = start.shape;
  const [draw, setDraw] = useState<Drawing | null>(start.draw);
  const [past, setPast] = useState<Drawing[]>([]);
  const [future, setFuture] = useState<Drawing[]>([]);
  const [saveErr, setSaveErr] = useState('');
  const floors = (['lower', 'main', 'upper'] as Floor[]).filter(f => draw?.rooms[f]?.length);
  const [show, setShow] = useState<Floor | 'all'>('main');
  const [section, setSection] = useState<Section | null>(null);
  const [arm, setArm] = useState<Arm>(null);
  const [pickOpen, setPickOpen] = useState<{ level: Floor; id: string } | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [layers, setLayers] = useState<Layers>({ needs: true, findings: false, sensors: false, equip: false, shut: false, weather: true, names: true });
  const [layerMenu, setLayerMenu] = useState(false);
  const [walking, setWalking] = useState(false);
  const [roof, setRoof] = useState(false);
  const [sky, setSky] = useState<HouseSky | null>(null);

  const levels: Level3[] = useMemo(() => (shape && draw ? levelsOf(shape, draw) : []), [shape, draw]);
  // What's outside the walls too: the patio, porch or deck and its cover, the AC, the meters, the hose bibs.
  const yard = useMemo(() => (shape ? { parts: shape.parts, feats: outsideFeats(runsOf(shape), data.wallSides) } : {}), [shape, data.wallSides]);
  const pieces = useMemo(() => house3d(levels, yard), [levels, yard]);
  useEffect(() => { const w = data.weather; if (!w) return; let live = true;
    skyAt(w).then(s => { if (live && s) setSky(houseSky(s.code, s.tempF, w.lat, w.lon, Date.now(), Number.isFinite(s.low) && s.low <= 32 ? `Freeze tonight · ${Math.round(s.low)}°` : null)); });
    return () => { live = false; }; }, [data.weather]);
  const tags = useMemo(() => !shape ? [] : houseTags({ runs: runsOf(shape), rooms: levels.flatMap(l => l.rooms.map(r => ({ level: l.key, name: r.name, poly: r.poly }))),
    items: data.items.filter(i => i.kind !== 'sensor' && i.kind !== 'weather').map(i => ({ id: i.id, name: i.name, kind: i.kind, room: i.room, year: i.year })),
    sensors: data.items.filter(i => i.kind === 'sensor').map(i => ({ id: i.id, name: i.name, room: i.room })),
    alertRooms: data.alerts.filter(a => !a.answer).map(a => a.room ?? '').filter(Boolean),
    tasks: data.reminders.filter(r => r.due).map(r => ({ id: r.id, title: r.title, nextDue: r.due!, ...(r.completed ? { completedAt: 'done' } : {}), ...(r.snoozedUntil ? { snoozedUntil: r.snoozedUntil } : {}) })),
    now: Date.now(), sides: data.wallSides }), [shape, levels, data.items, data.alerts, data.reminders, data.wallSides]);

  // ── saving: the whole drawing, an undo step each ──
  const commit = (next: Drawing) => { if (!draw || !shape) return; setPast(p => [...p.slice(-29), draw]); setFuture([]); setDraw(next); persist(next); };
  const persist = (next: Drawing) => { if (!shape) return; void saveDrawing(data.home.id, shape, next).then(e => setSaveErr(e ?? '')); };
  const undo = () => { const prev = past[past.length - 1]; if (!prev || !draw) return; setPast(p => p.slice(0, -1)); setFuture(f => [draw, ...f]); setDraw(prev); persist(prev); setPickOpen(null); };
  const redo = () => { const nx = future[0]; if (!nx || !draw) return; setFuture(f => f.slice(1)); setPast(p => [...p, draw]); setDraw(nx); persist(nx); setPickOpen(null); };
  const putDoors = (f: Floor, list: DrawDoor[]) => draw && commit({ ...draw, doors: { ...draw.doors, [f]: list } });

  const place = (lv: string, x: number, y: number) => {
    if (!arm || !draw) return; const f = lv as Floor, rooms = draw.rooms[f] ?? [], list = draw.doors[f] ?? [];
    const gap = (s: { p: Pt; q: Pt }) => { const vx = s.q.x - s.p.x, vy = s.q.y - s.p.y, l2 = vx * vx + vy * vy || 1, t = Math.max(0, Math.min(1, ((x - s.p.x) * vx + (y - s.p.y) * vy) / l2)); return Math.hypot(x - (s.p.x + vx * t), y - (s.p.y + vy * t)); };
    if (arm.kind === 'wall') {
      const there = list.filter(dd => (dd.kind === 'open' || dd.kind === 'half') && (r => !!r && gap(doorSeg(r, dd)) < 0.8)(rooms.find(z => z.id === dd.roomId)));
      if (arm.to === 'wall') { if (there.length) putDoors(f, list.filter(dd => !there.includes(dd))); else setSaveErr('Click an open or half wall to close it.'); return; }
      const nid = `w_${Date.now().toString(36)}`, made = rooms.map(r => sharedWallAt(r, rooms, x, y, arm.to as 'open' | 'half', nid)).find(Boolean);
      if (!made) { setSaveErr('Click a wall two rooms share. Outside walls stay.'); return; }
      putDoors(f, [...list.filter(dd => !there.includes(dd)), made]); setSaveErr(''); return;
    }
    const nid = `w_${Date.now().toString(36)}`, kind: DoorKind = arm.kind === 'door' ? arm.door : 'window';
    const best = rooms.flatMap(r => { const dd = doorAt(r, x, y, arm.kind === 'door' && (kind === 'sliding' || kind === 'french') ? 6 : 3, kind, nid); if (!dd) return [];
      const sg = doorSeg(r, dd); return [{ dd: arm.kind === 'window' ? { ...dd, style: arm.style } : dd, gap: Math.hypot((sg.p.x + sg.q.x) / 2 - x, (sg.p.y + sg.q.y) / 2 - y) }]; }).sort((a, b) => a.gap - b.gap)[0];
    if (!best || best.gap > 1.5) { setSaveErr('Click a wall of a room you drew.'); return; }
    putDoors(f, [...list, best.dd]); setArm(null); setPickOpen({ level: f, id: nid }); setSaveErr('');
  };
  const openDoor = pickOpen && draw ? (draw.doors[pickOpen.level] ?? []).find(d => d.id === pickOpen.id) ?? null : null;
  const openRoom = openDoor && pickOpen && draw ? (draw.rooms[pickOpen.level] ?? []).find(r => r.id === openDoor.roomId) ?? null : null;
  const patchOpen = (patch: Partial<DrawDoor>) => { if (!pickOpen || !openDoor || !draw) return; putDoors(pickOpen.level, (draw.doors[pickOpen.level] ?? []).map(d => (d.id === openDoor.id ? { ...d, ...patch } : d))); };
  const nudge = (by: number) => { if (!openDoor || !openRoom) return; const L = openDoor.side === 'L' || openDoor.side === 'R' ? openRoom.d : openRoom.w; patchOpen({ at: Math.max(openDoor.w / 2, Math.min(L - openDoor.w / 2, openDoor.at + by)) }); };
  const dropOpen = () => { if (!pickOpen || !openDoor || !draw) return; putDoors(pickOpen.level, (draw.doors[pickOpen.level] ?? []).filter(d => d.id !== openDoor.id)); setPickOpen(null); };
  const sf: Floor = show === 'all' ? 'main' : show, below = draw ? (sf === 'upper' ? draw.rooms.main ?? [] : sf === 'main' ? draw.rooms.lower ?? [] : []) : [];
  const stairsRoom = draw ? (draw.rooms[sf] ?? []).find(r => r.kind === 'stairs' && !below.some(b => b.kind === 'stairs' && arrives(r, [b]))) : undefined;
  const setStair = (patch: Partial<StairShape>) => { if (!stairsRoom || !draw) return; commit({ ...draw, rooms: { ...draw.rooms, [sf]: (draw.rooms[sf] ?? []).map(r => (r.id === stairsRoom.id ? { ...r, stair: { ...(r.stair ?? STRAIGHT), ...patch } } : r)) } }); };

  // ── the 3D view ──
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 900, h: 600 });
  // The labels are on the house (as on the phone, 12-06: "do not stay with the 3d version… Can they be put on the 3d"):
  // pins and lines are 3D, and the words follow their point every frame (moved directly, not re-rendered).
  type P3 = { x: number; y: number; z: number };
  type Mark = { key: string; t?: Tag3; name?: string; a: P3; l: P3; below: boolean };
  const shownKeys = show === 'all' ? levels.map(l => l.key) : [show];
  const marks: Mark[] = useMemo(() => {
    if (walking || (roof && shownKeys.includes(levels[levels.length - 1]?.key ?? ''))) return [];
    const h = (lv: string) => pieces.heights[lv] ?? 0, out: Mark[] = [];
    for (const t of tags) { if (!layers[t.layer] || !shownKeys.includes(t.level)) continue;
      const a = { x: t.x, y: t.y, z: h(t.level) + t.z }, ground = t.z < 3 && t.nx != null && t.ny != null;
      out.push({ key: `t_${t.id}`, t, a, l: ground ? { x: t.x + t.nx! * 4.5, y: t.y + t.ny! * 4.5, z: h(t.level) + 0.05 } : { x: t.x, y: t.y, z: a.z + 5 }, below: ground }); }
    if (shownKeys.length === 1 && layers.names) for (const f of pieces.floors) { if (!shownKeys.includes(f.level) || (/closet|hall|pantry|laundry|stair/i.test(f.name) && f.name !== picked)) continue;
      const m = { x: f.poly.reduce((s, p) => s + p.x, 0) / f.poly.length, y: f.poly.reduce((s, p) => s + p.y, 0) / f.poly.length };
      out.push({ key: `r_${f.level}_${f.name}`, name: f.name, a: { x: m.x, y: m.y, z: f.z + 0.2 }, l: { x: m.x, y: m.y, z: f.z + 0.2 }, below: false }); }
    return out;
  }, [walking, roof, show, levels, pieces, tags, layers, picked]);
  const markEls = useRef<Record<string, HTMLElement | null>>({});
  const g = useRef<any>(null);
  const live = useRef({ levels, pieces, show, layers, tags, walking, arm, picked, pickOpen, roof, size });
  live.current = { levels, pieces, show, layers, tags, walking, arm, picked, pickOpen, roof, size };
  const b0 = pieces.bounds, cx = (b0.x0 + b0.x1) / 2, cy = (b0.y0 + b0.y1) / 2, diag = Math.hypot(b0.x1 - b0.x0, b0.y1 - b0.y0) || 40;
  const home = { yaw: -0.55, pitch: 0.72, dist: diag * 1.7 };
  const X = (x: number) => x - cx, Zc = (y: number) => cy - y;
  // The loop is made once; it reads the latest of these each frame (the house can change size as it's edited).
  const fns = useRef({ X, Zc, diag, placeMarks: () => {} }); fns.current = { X, Zc, diag, placeMarks: () => placeMarks() };

  useEffect(() => {
    const el = host.current, cv = canvas.current; if (!el || !cv) return;
    const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, 1.5, 0.1, 2000);
    g.current = { renderer, scene, camera, built: null, orbit: { ...home, tx: 0, ty: 0, tz: 0 }, want: { ...home, tx: 0, ty: 0, tz: 0 }, walker: null, keys: new Set<string>(),
      dirty: true, moved: true, openLine: null, marksG: null, markPts: [] };
    const ro = new ResizeObserver(() => { const r = el.getBoundingClientRect(); setSize({ w: r.width, h: r.height }); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix(); if (g.current) { g.current.dirty = true; g.current.moved = true; } });
    ro.observe(el);
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop); const c = g.current; if (!c) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; const s = live.current, { X, Zc, diag } = fns.current;
      if (s.walking && c.walker) { const k = c.walker, keys: Set<string> = c.keys;
        const fwd = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0), right = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
        if (fwd || right) { const sp = 10 * dt, fx = Math.cos(k.ang), fy = Math.sin(k.ang), nx = k.x + (fx * fwd + fy * right) * sp, ny = k.y + (fy * fwd - fx * right) * sp;
          if (clear(s.pieces.solids, k.level, nx, k.y)) k.x = nx; if (clear(s.pieces.solids, k.level, k.x, ny)) k.y = ny; c.dirty = true; }
        if (c.dirty) { const eye = (s.pieces.heights[k.level] ?? 0) + 5.4; c.camera.position.set(X(k.x), eye, Zc(k.y));
          c.camera.lookAt(X(k.x) + Math.cos(k.ang) * Math.cos(k.pitch), eye + Math.sin(k.pitch), Zc(k.y) - Math.sin(k.ang) * Math.cos(k.pitch)); c.camera.fov = 70; c.camera.updateProjectionMatrix(); }
      } else { const o = c.orbit, w = c.want, e = 1 - Math.pow(0.0008, dt); let moving = false;
        for (const key of ['yaw', 'pitch', 'dist', 'tx', 'ty', 'tz']) { const d = w[key] - o[key]; if (Math.abs(d) > 1e-4) { o[key] += d * e; moving = true; } else o[key] = w[key]; }
        if (moving) c.dirty = true;
        if (c.dirty) { const cp = Math.cos(o.pitch); c.camera.position.set(o.tx + o.dist * Math.sin(o.yaw) * cp, o.ty + o.dist * Math.sin(o.pitch), o.tz + o.dist * Math.cos(o.yaw) * cp); c.camera.lookAt(o.tx, o.ty, o.tz); if (c.camera.fov !== 45) { c.camera.fov = 45; c.camera.updateProjectionMatrix(); } } }
      if (c.dirty) c.moved = true;
      const bt = c.built;
      if (bt?.fall) { const a = bt.fall.geometry.getAttribute('position').array as Float32Array, rain = bt.fall.userData.rain, top = bt.fall.userData.top, v = rain ? 55 : 5;
        for (let i = 0; i < a.length; i += 3) { a[i + 1] -= v * dt; if (!rain) a[i] += Math.sin((a[i + 1] + i) * 0.05) * dt; if (a[i + 1] < 0) a[i + 1] = top; } bt.fall.geometry.getAttribute('position').needsUpdate = true; }
      if (bt?.clouds) bt.clouds.children.forEach((m: THREE.Object3D) => { m.position.x += dt * 2; if (m.position.x > diag * 2) m.position.x = -diag * 2; });
      if (c.dirty || bt?.fall || bt?.clouds) { c.renderer.render(c.scene, c.camera); c.dirty = false; if (c.moved) { c.moved = false; fns.current.placeMarks(); } }
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); renderer.dispose(); g.current = null; };
  }, []);

  // The scene: rebuilt when the house, the weather or its layer changes.
  useEffect(() => { const c = g.current; if (!c || !levels.length) return;
    if (c.built) c.scene.remove(c.built.root);
    const wx = layers.weather ? sky : null, night = wx ? wx.night : false;
    const bt = buildScene(pieces, levels, { night, wx, still: false, alerts: data.alerts.filter(a => !a.answer).map(a => a.room ?? '').filter(Boolean), alertRed: 0xb4232a });
    c.built = bt; c.scene.add(bt.root); c.scene.background = new THREE.Color(bt.bg); c.scene.fog = new THREE.Fog(bt.bg, diag * 3, diag * 7);
    c.marksG = null; addMarks(); c.dirty = true; c.moved = true; apply(); }, [pieces, levels, sky, layers.weather]);
  /** What shows: the floor (or all), the roof, the picked door or window's outline, where the camera aims. */
  const apply = () => { const c = g.current; if (!c?.built) return; const s = live.current, keys = s.levels.map(l => l.key), shown = s.show === 'all' ? keys : [s.show];
    Object.entries(c.built.groups as Record<string, THREE.Group>).forEach(([k, gp]) => { gp.visible = s.walking ? k === (c.walker?.level ?? shown[0]) || (s.pieces.heights[k] ?? 0) < (s.pieces.heights[c.walker?.level ?? ''] ?? 0) : shown.includes(k); });
    c.built.roofG.visible = s.roof && !s.walking && shown.includes(keys[keys.length - 1]);
    if (c.openLine) { c.built.root.remove(c.openLine); c.openLine = null; }
    const om = s.pickOpen ? c.built.openMeshes.find((o: any) => o.id === s.pickOpen!.id) : null;
    if (om) { c.openLine = new THREE.BoxHelper(om.mesh, 0xd89355); c.built.root.add(c.openLine); }
    const top = Math.max(...shown.map(k => s.pieces.heights[k] ?? 0));
    Object.assign(c.want, { tx: 0, tz: 0, ty: shown.length > 1 ? top / 2 : top }); c.dirty = true; c.moved = true; };
  useEffect(() => { apply(); }, [show, roof, walking, pickOpen, picked]);
  const addMarks = () => { const c = g.current; if (!c?.built) return;
    if (c.marksG) c.built.root.remove(c.marksG);
    const gp = new THREE.Group(); c.marksG = gp; c.built.root.add(gp);
    const v3 = (p: P3) => new THREE.Vector3(X(p.x), p.z, Zc(p.y)), pin = new THREE.SphereGeometry(0.28, 10, 8);
    for (const m of marks) { if (!m.t) continue; const col = m.t.tone === 'alert' ? C.red : m.t.tone === 'need' ? '#F3C08F' : '#ECEAE5';
      gp.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([v3(m.a), v3(m.l)]), new THREE.LineBasicMaterial({ color: col })));
      const d = new THREE.Mesh(pin, new THREE.MeshBasicMaterial({ color: col })); d.position.copy(v3(m.a)); gp.add(d); }
    c.markPts = marks.map(m => ({ key: m.key, p: v3(m.l), below: m.below, room: !m.t })); c.dirty = true; c.moved = true; };
  useEffect(() => { addMarks(); }, [marks]);

  /** Each label's words to its point on the house, as drawn this frame. */
  const placeMarks = () => { const c = g.current; if (!c) return; const { w, h } = live.current.size, v = new THREE.Vector3();
    for (const m of c.markPts as Array<{ key: string; p: THREE.Vector3; below: boolean; room: boolean }>) { const el = markEls.current[m.key]; if (!el) continue;
      v.copy(m.p).project(c.camera); const on = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1, x = ((v.x + 1) / 2) * w, y = ((1 - v.y) / 2) * h;
      el.style.opacity = on ? '1' : '0'; el.style.transform = `translate(${x - (m.room ? 60 : 90)}px, ${m.room ? y - 10 : m.below ? y + 2 : y - 38}px)`; } };

  // ── mouse and keys ──
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const onDown = (e: React.PointerEvent) => { (e.target as HTMLElement).setPointerCapture?.(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, moved: false }; };
  const onMove = (e: React.PointerEvent) => { const d = drag.current, c = g.current; if (!d || !c) return; const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 5) return; d.moved = true; d.x = e.clientX; d.y = e.clientY;
    if (live.current.walking && c.walker) { c.walker.ang -= dx * 0.005; c.walker.pitch = Math.max(-1, Math.min(0.8, c.walker.pitch - dy * 0.004)); }
    else { c.want.yaw -= dx * 0.008; c.want.pitch = Math.max(0.08, Math.min(1.5, c.want.pitch + dy * 0.006)); c.orbit.yaw = c.want.yaw; c.orbit.pitch = c.want.pitch; }
    c.dirty = true; };
  const onUp = (e: React.PointerEvent) => { const d = drag.current; drag.current = null; const c = g.current; if (!d || d.moved || !c?.built || live.current.walking) return;
    const r = canvas.current!.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), c.camera);
    const keys = live.current.levels.map(l => l.key), shown = live.current.show === 'all' ? keys : [live.current.show], on = (lv: string) => shown.includes(lv);
    if (live.current.arm) { const wh = ray.intersectObjects(c.built.wallMeshes.filter((w: any) => on(w.level)).map((w: any) => w.mesh), false)[0];
      const w = wh ? c.built.wallMeshes.find((x: any) => x.mesh === wh.object) : null; if (wh && w) place(w.level, wh.point.x + cx, cy - wh.point.z); return; }
    const hits = ray.intersectObjects([...c.built.floorMeshes.filter((f: any) => on(f.level)), ...(editable ? c.built.openMeshes.filter((o: any) => on(o.level)) : [])].map((f: any) => f.mesh), false);
    const op = hits.length ? c.built.openMeshes.find((o: any) => o.mesh === hits[0].object) : null;
    if (op) { setPicked(null); setSection(null); setPickOpen(live.current.pickOpen?.id === op.id ? null : { level: op.level as Floor, id: op.id }); return; }
    setPickOpen(null); const fl = hits.length ? c.built.floorMeshes.find((f: any) => f.mesh === hits[0].object) : null;
    setPicked(fl && fl.name !== live.current.picked ? fl.name : null);
  };
  const onWheel = (e: React.WheelEvent) => { const c = g.current; if (!c || live.current.walking) return; c.want.dist = Math.max(diag * 0.25, Math.min(diag * 4, c.want.dist * (1 + e.deltaY * 0.0012))); c.dirty = true; };
  useEffect(() => { const el = host.current; if (!el) return; const stop = (e: WheelEvent) => e.preventDefault(); el.addEventListener('wheel', stop, { passive: false }); return () => el.removeEventListener('wheel', stop); }, []);
  useEffect(() => {
    const down = (e: KeyboardEvent) => { const k = e.key.toLowerCase(), tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if ((e.metaKey || e.ctrlKey) && k === 'z' && editable) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (k === 'escape') { setArm(null); setPickOpen(null); setLayerMenu(false); return; }
      if (live.current.walking && ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { e.preventDefault(); g.current?.keys.add(k); } };
    const up = (e: KeyboardEvent) => { g.current?.keys.delete(e.key.toLowerCase()); };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  });
  const view = (patch: Partial<{ yaw: number; pitch: number; dist: number }>) => { const c = g.current; if (!c) return; Object.assign(c.want, patch); c.dirty = true; };
  const toggleWalk = () => { const c = g.current; if (!c) return; if (!walking) { const lv = show === 'all' ? levels[0]?.key ?? 'main' : show; c.walker = { ...pieces.start, pitch: -0.05, level: lv }; setPicked(null); setPickOpen(null); } setWalking(w => !w); c.dirty = true; };

  if (!shape || !draw || !levels.length) return (
    <section style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 18, padding: 22, color: C.dim }}>
      <h2 style={{ margin: '0 0 6px', color: C.ink, fontSize: 20 }}>Floor plan</h2>
      Draw the house in the Ledrix Home app (Floor plan → Edit), and it shows here in 3D, ready to build on.
    </section>);

  const trayFor = (s: Section): ReactNode => {
    if (s === 'doors') return <Strip window={false} kind={arm?.kind === 'door' ? arm.door : undefined} onDoor={k => { setPickOpen(null); setArm({ kind: 'door', door: k }); }} />;
    if (s === 'windows') return <Strip window style={arm?.kind === 'window' ? arm.style : undefined} onWindow={st => { setPickOpen(null); setArm({ kind: 'window', style: st }); }} />;
    if (s === 'walls') return <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{([['open', 'Open'], ['half', 'Half wall'], ['wall', 'Wall again']] as const).map(([to, l]) =>
      <button key={to} type="button" style={chip(arm?.kind === 'wall' && arm.to === to)} onClick={() => { setPickOpen(null); setArm(arm?.kind === 'wall' && arm.to === to ? null : { kind: 'wall', to }); }}>{l}</button>)}</div>;
    if (s === 'stairs') { if (!stairsRoom) return <span style={{ color: C.dim }}>No stairs on this floor yet. Add Stairs as a room in the app, then shape them here.</span>;
      const st = stairsRoom.stair ?? STRAIGHT, NEXT: Record<StairShape['from'], StairShape['from']> = { B: 'L', L: 'T', T: 'R', R: 'B' }, START = { B: 'Front', L: 'Left', T: 'Back', R: 'Right' };
      return (<div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {([['straight', 'Straight'], ['L', 'Quarter turn'], ['U', 'Half turn']] as const).map(([k, l]) => <button key={k} type="button" style={chip(st.shape === k)} onClick={() => setStair({ shape: k })}>{l}</button>)}
        {st.shape !== 'straight' ? (['R', 'L'] as const).map(t => <button key={t} type="button" style={chip(st.turn === t)} onClick={() => setStair({ turn: t })}>{t === 'R' ? 'Turns right' : 'Turns left'}</button>) : null}
        <button type="button" style={chip(false)} onClick={() => setStair({ from: NEXT[st.from] })}>Bottom step: {START[st.from]} ↻</button></div>); }
    if (s === 'rooms') return <span style={{ color: C.dim }}>Rooms are added and sized in the Ledrix Home app for now; placing them here is next.</span>;
    return <span style={{ color: C.dim }}>{s === 'yard' ? 'Trees, shrubs, fence, patio, deck and drive.' : s === 'finish' ? 'Flooring and wall colour, room by room.' : 'Sofas, beds and tables, placed in rooms.'} Coming later.</span>;
  };
  const armWord = arm ? (arm.kind === 'door' ? 'door' : arm.kind === 'window' ? 'window' : arm.to === 'wall' ? 'wall' : arm.to === 'open' ? 'open wall' : 'half wall') : null;
  const openName = openDoor ? (openDoor.kind === 'window' ? `${WIN_STYLES[openDoor.style ?? 'standard'].name} window` : DOOR_KINDS.find(d => d.k === openDoor.kind)?.name ?? 'Door') : '';

  return (
    <section aria-label="Floor plan in 3D" style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 18, overflow: 'hidden' }}>
      <style>{`.hs-body{display:grid;grid-template-columns:minmax(0,1fr) 300px}@media(max-width:900px){.hs-body{grid-template-columns:minmax(0,1fr)}}`}</style>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', borderBottom: `1px solid ${C.line}`, flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0, fontSize: 20, color: C.ink, flexGrow: 1 }}>Floor plan</h2>
        {floors.length > 1 ? <div role="tablist" style={{ display: 'flex', gap: 6 }}>{[...floors, 'all' as const].map(f =>
          <button key={f} type="button" role="tab" aria-selected={show === f} style={chip(show === f)} onClick={() => { setShow(f); setPickOpen(null); setPicked(null); }}>{FLOOR_WORD[f]}</button>)}</div> : null}
      </div>
      <div className="hs-body">
        <div ref={host} style={{ position: 'relative', height: 'min(640px, 72vh)', minHeight: 420, touchAction: 'none', userSelect: 'none' }}
             onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onWheel={onWheel}>
          <canvas ref={canvas} style={{ display: 'block', width: '100%', height: '100%' }} aria-label="The house in 3D" />
          {marks.map(m => m.t ? (
            <div key={m.key} ref={el => { markEls.current[m.key] = el; }} style={{ position: 'absolute', left: 0, top: 0, width: 180, textAlign: 'center', pointerEvents: 'none', opacity: 0, textShadow: '0 1px 3px rgba(0,0,0,.65)' }}>
              <div style={{ font: '700 10px/1.3 inherit', letterSpacing: '.08em', color: m.t.tone === 'need' ? '#F3C08F' : m.t.tone === 'alert' ? '#FF7A7F' : 'rgba(236,234,229,.85)' }}>{m.t.k}</div>
              <div style={{ font: '600 15px/1.3 inherit', color: m.t.tone === 'need' ? '#F3C08F' : m.t.tone === 'alert' ? '#FF7A7F' : '#fff' }}>{m.t.v}</div>
            </div>) : (
            <span key={m.key} ref={el => { markEls.current[m.key] = el; }} style={{ position: 'absolute', left: 0, top: 0, width: 120, textAlign: 'center', opacity: 0, background: 'rgba(255,255,255,.85)', color: C.ink, font: '600 12px inherit', padding: '1px 0', borderRadius: 8, pointerEvents: 'none', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: m.name === picked ? 800 : 600 }}>{m.name}</span>))}
          {sky && layers.weather ? <div style={{ position: 'absolute', top: 10, left: '50%', transform: 'translateX(-50%)', display: 'grid', justifyItems: 'center', gap: 6, pointerEvents: 'none' }}>
            <div style={{ background: 'rgba(16,17,19,.8)', color: '#ECEAE5', border: '1px solid #383A40', borderRadius: 14, padding: '5px 12px', font: '600 13px inherit', whiteSpace: 'nowrap' }}>{skyLine(sky)}</div>
            {sky.alert ? <div style={{ background: 'rgba(120,190,245,.30)', color: '#E6F4FF', border: '1px solid rgba(200,232,255,.75)', borderRadius: 14, padding: '5px 12px', font: '700 13px inherit', whiteSpace: 'nowrap',
              backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)', boxShadow: '0 0 12px rgba(140,203,255,.55), inset 0 1px 0 rgba(255,255,255,.35)' }}>❄ {sky.alert}</div> : null}</div> : null}
          <div style={{ position: 'absolute', right: 10, top: 10, display: 'grid', gap: 8 }} onPointerDown={e => e.stopPropagation()} onPointerUp={e => e.stopPropagation()}>
            <button type="button" style={tool} aria-label="Look straight down" title="Look straight down" onClick={() => view({ pitch: 1.5 })}>2D</button>
            <button type="button" style={tool} aria-label="Tilt up" title="Tilt up" onClick={() => view({ pitch: Math.max(0.08, (g.current?.want.pitch ?? 0.7) - 0.25) })}>▲</button>
            <button type="button" style={tool} aria-label="Tilt down" title="Tilt down" onClick={() => view({ pitch: Math.min(1.5, (g.current?.want.pitch ?? 0.7) + 0.25) })}>▼</button>
            <button type="button" style={{ ...tool, ...(walking ? { background: C.cu, color: '#fff' } : {}) }} aria-pressed={walking} aria-label="Walk inside" title="Walk (W A S D)" onClick={toggleWalk}>Walk</button>
            <button type="button" style={tool} aria-label="The whole house" title="The whole house" onClick={() => { setWalking(false); setPicked(null); view(home); }}>⤢</button>
            <button type="button" style={{ ...tool, ...(roof ? { background: C.cu, color: '#fff' } : {}) }} aria-pressed={roof} aria-label="Roof" title="Roof on or off" onClick={() => setRoof(r => !r)}>Roof</button>
            <button type="button" style={{ ...tool, ...(layerMenu ? { background: C.cu, color: '#fff' } : {}) }} aria-expanded={layerMenu} aria-label="Layers" title="Layers" onClick={() => setLayerMenu(m => !m)}>☰</button>
          </div>
          {layerMenu ? <div style={{ position: 'absolute', right: 62, top: 10, background: '#fff', border: `1px solid ${C.line}`, borderRadius: 14, padding: '10px 12px', display: 'grid', gap: 4, minWidth: 190 }} onPointerDown={e => e.stopPropagation()} onPointerUp={e => e.stopPropagation()}>
            <span style={{ fontSize: 12, fontWeight: 600, color: C.dim, letterSpacing: '.04em' }}>LAYERS</span>
            {LAYER_WORD.map(([k, l]) => <label key={k} style={{ display: 'flex', gap: 9, alignItems: 'center', fontSize: 14, color: C.ink, padding: '4px 0', cursor: 'pointer' }}>
              <input type="checkbox" checked={layers[k]} onChange={() => setLayers(v => ({ ...v, [k]: !v[k] }))} style={{ accentColor: C.cu, width: 17, height: 17 }} />{l}</label>)}
          </div> : null}
          {editable ? <div style={{ position: 'absolute', right: 10, bottom: 84, display: 'flex', borderRadius: 12, overflow: 'hidden', border: `1px solid ${C.line}` }} onPointerDown={e => e.stopPropagation()} onPointerUp={e => e.stopPropagation()}>
            <button type="button" style={{ ...tool, borderRadius: 0, border: 0, boxShadow: 'none', opacity: past.length ? 1 : 0.4 }} disabled={!past.length} aria-label="Undo (⌘Z)" title="Undo (⌘Z)" onClick={undo}>↶</button>
            <button type="button" style={{ ...tool, borderRadius: 0, border: 0, boxShadow: 'none', opacity: future.length ? 1 : 0.4 }} disabled={!future.length} aria-label="Redo (⇧⌘Z)" title="Redo (⇧⌘Z)" onClick={redo}>↷</button>
          </div> : null}
          {editable ? <div role="toolbar" aria-label="Build" style={{ position: 'absolute', left: '50%', bottom: 10, transform: 'translateX(-50%)', maxWidth: 'calc(100% - 20px)', display: 'flex', gap: 2, overflowX: 'auto', background: 'rgba(255,255,255,.95)', border: `1px solid ${C.line}`, borderRadius: 14, padding: 4 }}
               onPointerDown={e => e.stopPropagation()} onPointerUp={e => e.stopPropagation()}>
            {SECTIONS.map(x => <button key={x.k} type="button" aria-pressed={section === x.k} onClick={() => { setPickOpen(null); setArm(null); setSection(section === x.k ? null : x.k); }}
              style={{ flex: 'none', minWidth: 76, height: 52, borderRadius: 10, border: section === x.k ? `1px solid ${C.cu}` : '1px solid transparent', background: section === x.k ? C.cuSoft : 'transparent', color: C.ink, font: 'inherit', fontSize: 13, fontWeight: section === x.k ? 700 : 500, cursor: 'pointer', opacity: x.later ? 0.6 : 1 }}>
              {x.name}{x.later ? <div style={{ fontSize: 10, color: C.dim }}>Later</div> : null}</button>)}
          </div> : null}
          <div style={{ position: 'absolute', left: 12, bottom: editable ? 76 : 12, background: 'rgba(255,255,255,.9)', color: C.dim, borderRadius: 12, padding: '4px 11px', fontSize: 12.5, pointerEvents: 'none' }}>
            {walking ? 'W A S D to walk · drag to look' : armWord ? `Click the wall where the ${armWord} goes · Esc puts it down` : 'Drag to turn · scroll to zoom · click a room'}</div>
        </div>
        <aside style={{ borderLeft: `1px solid ${C.line}`, padding: 16, display: 'flex', flexDirection: 'column', gap: 12, color: C.ink, fontSize: 14 }}>
          {openDoor && openRoom ? (<>
            <h3 style={{ margin: 0, fontSize: 16 }}>{openName} · {openRoom.name}</h3>
            <Strip window={openDoor.kind === 'window'} style={openDoor.style} kind={openDoor.kind} onWindow={style => patchOpen({ style })}
                   onDoor={k => patchOpen({ kind: k, ...(k === 'sliding' || k === 'french' ? { w: Math.max(openDoor.w, 5) } : {}) })} />
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{WIDTHS[openDoor.kind === 'window' ? 'window' : 'door'].map(([w, l]) =>
              <button key={l} type="button" style={chip(openDoor.w === w)} onClick={() => patchOpen({ w })}>{l}</button>)}</div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <button type="button" style={chip(false)} aria-label="Move it left" onClick={() => nudge(-0.5)}>‹</button><button type="button" style={chip(false)} aria-label="Move it right" onClick={() => nudge(0.5)}>›</button>
              <span style={{ color: C.dim, fontSize: 13, flexGrow: 1 }}>Along its wall</span>
              <button type="button" style={chip(false)} onClick={dropOpen}>Delete</button><button type="button" style={{ ...chip(true), background: C.ink, color: '#fff', borderColor: C.ink }} onClick={() => setPickOpen(null)}>Done</button>
            </div></>)
          : section ? (<><h3 style={{ margin: 0, fontSize: 16 }}>{SECTIONS.find(x => x.k === section)!.name}</h3>
            <span style={{ color: C.dim, fontSize: 13 }}>{armWord ? `Click the wall on the house for the ${armWord}.` : 'Pick one, then click the house where it goes.'}</span>{trayFor(section)}</>)
          : (<><h3 style={{ margin: 0, fontSize: 16 }}>{picked ?? 'The house'}</h3>
            <span style={{ color: C.dim }}>{editable ? 'Pick a section on the bar, or click a door or window on the house.' : 'Turn it, zoom in, walk through it. The people who live here can build on it.'}</span></>)}
          {saveErr ? <span role="status" style={{ color: C.red, fontSize: 13 }}>{saveErr}</span> : null}
          <div style={{ marginTop: 'auto', color: C.dim, fontSize: 13, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 10px' }}>
            <b style={{ color: C.ink }}>Drag</b><span>Turn and tilt</span><b style={{ color: C.ink }}>Scroll</b><span>Zoom</span><b style={{ color: C.ink }}>Click</b><span>Pick, or place what's armed</span>
            <b style={{ color: C.ink }}>W A S D</b><span>Walk (in Walk)</span>{editable ? <><b style={{ color: C.ink }}>⌘Z</b><span>Undo, ⇧⌘Z redo</span></> : null}<b style={{ color: C.ink }}>Esc</b><span>Put it down</span>
          </div>
        </aside>
      </div>
    </section>);
}
