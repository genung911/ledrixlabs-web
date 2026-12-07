// ─── house3dScene — the 3D house as three.js meshes (owner 2026-12-06), shared by the phone (House3D, expo-gl) and the
//     website (the Home Record's House tab, a browser canvas) so they draw the same house the same way ────────────────
//
// house3d.ts turns the plan into plain pieces; this makes them meshes and lights them: the walls with siding outside, the
// floors by room (red under an open sensor alert), the steps, the outside (lawn, drive, walk, trees, shrubs), the roof, and
// the look — light, or night with warm lamps — and, when the weather is known, its sky, clouds and falling rain or snow
// (houseSky). It knows nothing of fingers, pages or the phone. Copied to the website byte for byte
// (scripts/export-plan-bundle.mjs).
import * as THREE from 'three';
import { OUT, type House3, type Level3, type Pt } from './house3d';
import type { HouseSky } from './houseSky';

/** A small repeating texture, made in memory (no canvas on the phone). */
function texture(draw: (x: number, y: number) => [number, number, number], size = 128): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const [r, g, b] = draw(x, y), i = (y * size + x) * 4; data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255; }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.repeat.set(0.16, 0.16); t.needsUpdate = true;
  return t;
}
const noise = (x: number, y: number, s: number) => { const v = Math.sin(x * 12.9898 + y * 78.233 + s * 37.719) * 43758.5453; return v - Math.floor(v); };
const hex = (c: number): [number, number, number] => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
const tint = ([r, g, b]: [number, number, number], f: number): [number, number, number] => [Math.min(255, r * f), Math.min(255, g * f), Math.min(255, b * f)];

export function materials(dark: boolean, alertRed: number) {
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...o });
  const plank = (x: number, y: number) => { const row = Math.floor(y / 8), off = noise(row, 0, 1) * 128, col = Math.floor((x + off) / 64);
    const base = hex(dark ? 0x3a2e25 : 0xc9a47e), f = 0.86 + noise(row, col, 2) * 0.24;
    const seam = y % 8 === 0 || Math.floor(x + off) % 64 === 0; return tint(base, seam ? (dark ? 0.55 : 0.78) : f * (0.97 + noise(x, y, 3) * 0.06)); };
  const tile = (x: number, y: number) => (x % 32 === 0 || y % 32 === 0 ? hex(dark ? 0x151516 : 0xc9c3b8) : tint(hex(dark ? 0x2a2a2c : 0xe6e2da), 0.97 + noise(x, y, 4) * 0.05));
  const carpet = (x: number, y: number) => tint(hex(dark ? 0x2b2a2e : 0xd9d2c6), 0.92 + noise(x, y, 5) * 0.12);
  const conc = (x: number, y: number) => tint(hex(dark ? 0x1f1f21 : 0xcfcbc4), 0.9 + noise(x, y, 6) * 0.16);
  const grassT = texture((x, y) => tint(hex(dark ? 0x141a12 : 0xa9bb8e), 0.88 + noise(x, y, 7) * 0.22)); grassT.repeat.set(0.06, 0.06);
  const sideT = texture((x, y) => tint(hex(dark ? 0x232427 : 0xe4e1da), y % 16 >= 13 ? (dark ? 0.55 : 0.9) : 1)); sideT.repeat.set(0.25, 0.5);
  const wallC = dark ? 0x55524f : 0xf3f1ec, topC = dark ? 0x6a6662 : 0xffffff;
  return {
    dark,
    wall: std({ color: wallC }), top: std({ color: topC, roughness: 0.8 }), side: std({ map: sideT }),
    copper: std({ color: 0xc07a45, metalness: 0.75, roughness: 0.32, emissive: dark ? 0x3a1c08 : 0x000000 }),
    glass: new THREE.MeshStandardMaterial({ color: dark ? 0x8ccbff : 0xa9d2ea, transparent: true, opacity: dark ? 0.55 : 0.45, roughness: 0.05, metalness: 0.1, emissive: dark ? 0x3a5a70 : 0x000000 }),
    frame: std({ color: dark ? 0xcfc9c0 : 0xffffff }), garage: std({ color: dark ? 0x3a3b3f : 0xdad6cf, roughness: 0.6 }),
    step: std({ color: dark ? 0x8a5a35 : 0xefe3d3 }), stepSide: std({ color: dark ? 0x5a3b24 : 0xc9a27c }),
    rail: std({ color: 0xb8743f, metalness: 0.6, roughness: 0.35 }),
    floors: { wood: std({ map: texture(plank), roughness: 0.7 }), tile: std({ map: texture(tile), roughness: 0.5 }), carpet: std({ map: texture(carpet), roughness: 1 }), concrete: std({ map: texture(conc) }) },
    slabSide: std({ color: dark ? 0x1b1b1d : 0xe9e5de }),
    grass: std({ map: grassT }), drive: std({ color: dark ? 0x2a2a2c : 0xd8d4cc }),
    roof: std({ color: dark ? 0x2a2b2e : 0x6f6a64, roughness: 0.85, side: THREE.DoubleSide }),
    trunk: std({ color: dark ? 0x2b2019 : 0x6b4e36 }), leaf: std({ color: dark ? 0x1d2a1a : 0x7e9a63, roughness: 1 }),
    pick: new THREE.LineBasicMaterial({ color: 0xd89355 }),
    // The outside's pieces: a concrete patio, deck boards, white posts, a cover like the roof, the AC's metal and fan, meters.
    patio: std({ color: dark ? 0x3a3a3c : 0xcfcbc4 }), deck: std({ map: texture(plank), roughness: 0.7 }), post: std({ color: dark ? 0xb9b2a9 : 0xf4f2ee }),
    cover: std({ color: dark ? 0x2f3033 : 0x8a847c, roughness: 0.85 }), ac: std({ color: dark ? 0x8d9096 : 0xd7d9dc, metalness: 0.4, roughness: 0.45 }),
    fan: std({ color: 0x1b1c1f }), meter: std({ color: dark ? 0x6c6f74 : 0xa9adb2, metalness: 0.3, roughness: 0.5 }),
    alert: std({ color: alertRed, emissive: dark ? 0x3a0a0c : 0x000000 }),
    bg: dark ? 0x0a0a0d : 0xe9e5de,
  };
}
export type Mats = ReturnType<typeof materials>;


/** The sky's colours, top to horizon, by look and by day or night. */
const SKY: Record<string, [number, number]> = { clear: [0x4f8fd0, 0xcfe3f2], cloudy: [0x8c96a0, 0xc9cdd2], rain: [0x5f6a75, 0x9aa3aa], snow: [0xa9b2bb, 0xe1e5ea], fog: [0xa8adb2, 0xd5d8db],
  night: [0x05070c, 0x141822], nightCloud: [0x0a0c10, 0x1a1d22] };
/** How strong the sun is through it (lux-ish, the app's physical lights). */
const SUN: Record<string, number> = { clear: 3, cloudy: 1.3, rain: 0.9, snow: 1.1, fog: 1 };



export type Built = {
  root: THREE.Group; groups: Record<string, THREE.Group>; bg: number;
  floorMeshes: Array<{ mesh: THREE.Mesh; name: string; level: string }>; openMeshes: Array<{ mesh: THREE.Mesh; id: string; level: string }>;
  wallMeshes: Array<{ mesh: THREE.Mesh; level: string }>; outG: THREE.Group; roofG: THREE.Group; pickLine: THREE.LineLoop;
  /** Rain or snow falling and clouds drifting: the caller moves them each frame (none when still). */
  fall: THREE.Points | null; clouds: THREE.Group | null;
};
const area = (p: Pt[]) => Math.abs(p.reduce((s, v, i) => { const n = p[(i + 1) % p.length]; return s + v.x * n.y - n.x * v.y; }, 0)) / 2;
const centre = (p: Pt[]) => ({ x: p.reduce((s, v) => s + v.x, 0) / p.length, y: p.reduce((s, v) => s + v.y, 0) / p.length });

/** The house as meshes. `still`: Home's tile — its sky and clouds, nothing that keeps moving. */
export function buildScene(data: House3, levels: Level3[], o: { night: boolean; wx: HouseSky | null; still: boolean; alerts: readonly string[]; alertRed: number }): Built {
  const cx = (data.bounds.x0 + data.bounds.x1) / 2, cy = (data.bounds.y0 + data.bounds.y1) / 2;
  const X = (x: number) => x - cx, Zc = (y: number) => cy - y;
  const diag = Math.hypot(data.bounds.x1 - data.bounds.x0, data.bounds.y1 - data.bounds.y0) || 40;
  const shadowOf = (l: THREE.DirectionalLight) => { l.castShadow = true; l.shadow.mapSize.set(1024, 1024); const s = diag * 0.8, cam = l.shadow.camera;
    cam.left = -s; cam.right = s; cam.top = s; cam.bottom = -s; cam.near = 1; cam.far = diag * 5; l.shadow.bias = -0.0008; };
  const { wx, night, still } = o;
  const M = materials(night, o.alertRed), root = new THREE.Group();
  let bg = M.bg, fall: THREE.Points | null = null, clouds: THREE.Group | null = null;
  if (wx) {
    const [top, low] = wx.night ? (wx.look === 'clear' ? SKY.night : SKY.nightCloud) : SKY[wx.look];
    // A dome round everything, its colour running from the top of the sky down to the horizon.
    const dome = new THREE.SphereGeometry(diag * 8, 24, 12), cols: number[] = [], ct = new THREE.Color(top), cl = new THREE.Color(low), tmp = new THREE.Color();
    const pos = dome.getAttribute('position');
    for (let i = 0; i < pos.count; i++) { const h = Math.max(0, Math.min(1, pos.getY(i) / (diag * 8))); tmp.copy(cl).lerp(ct, Math.pow(h, 0.6)); cols.push(tmp.r, tmp.g, tmp.b); }
    dome.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    root.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })));
    bg = low;
    if (wx.look === 'snow') { M.grass.color.set(0xeef2f5); M.roof.color.set(0xf2f4f6); M.leaf.color.set(0xc9d3cc); }
    if (wx.look === 'rain') M.grass.color.set(0x8a9a84);
    if (wx.night && wx.look === 'clear') { const sg = new THREE.BufferGeometry(), a: number[] = [];
      for (let i = 0; i < 400; i++) { const th = Math.random() * Math.PI * 2, ph = 0.15 + Math.random() * 0.9, r = diag * 7; a.push(Math.cos(th) * r * Math.cos(ph), r * Math.sin(ph), Math.sin(th) * r * Math.cos(ph)); }
      sg.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); root.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false }))); }
    if (wx.look !== 'clear') { const cg = new THREE.Group(), cm = new THREE.MeshStandardMaterial({ color: wx.night ? 0x222630 : 0xedeff2, transparent: true, opacity: 0.5, roughness: 1, depthWrite: false });
      for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(diag * (0.2 + Math.random() * 0.2), 10, 8), cm); m.scale.y = 0.35;
        m.position.set((Math.random() - 0.5) * diag * 4, diag * (1.1 + Math.random() * 0.5), (Math.random() - 0.5) * diag * 4); cg.add(m); }
      root.add(cg); if (!still) clouds = cg; }
    // Home's tile holds still: its sky and clouds, no falling rain or snow (nothing to keep drawing on the Home screen).
    if (!still && (wx.look === 'rain' || wx.look === 'snow')) { const n = wx.look === 'rain' ? 1800 : 1300, a = new Float32Array(n * 3), H = diag * 1.2, span = diag * 2.2;
      for (let i = 0; i < n; i++) { a[i * 3] = (Math.random() - 0.5) * span; a[i * 3 + 1] = Math.random() * H; a[i * 3 + 2] = (Math.random() - 0.5) * span; }
      const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(a, 3));
      const pts = new THREE.Points(fg, new THREE.PointsMaterial({ color: wx.look === 'rain' ? 0xb8c6d4 : 0xffffff, size: wx.look === 'rain' ? 0.25 : 0.55, transparent: true, opacity: wx.look === 'rain' ? 0.7 : 0.95 }));
      pts.userData = { rain: wx.look === 'rain', top: H }; root.add(pts); fall = pts; }
  }
  const groups: Record<string, THREE.Group> = {};
  levels.forEach(l => { groups[l.key] = new THREE.Group(); root.add(groups[l.key]); });
  const outside: THREE.Mesh[] = [];
  const floorMeshes: Built['floorMeshes'] = [], openMeshes: Built['openMeshes'] = [], wallMeshes: Built['wallMeshes'] = [];
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  for (const b of data.boxes) {
    const mat = b.mat === 'wall' ? (() => { const arr: THREE.Material[] = [M.wall, M.wall, M.top, M.wall, M.wall, M.wall]; if (b.out) arr[b.out === 1 ? 5 : 4] = M.side; return arr; })()
      : b.mat === 'step' ? [M.stepSide, M.stepSide, M.step, M.stepSide, M.stepSide, M.stepSide] : b.mat === 'hit' ? hitMat : (M as any)[b.mat];
    const m = new THREE.Mesh(boxGeo, mat);
    m.scale.set(b.s[0], b.s[1], b.s[2]); m.position.set(X(b.c[0]), b.c[2], Zc(b.c[1])); m.rotation.y = b.ang;
    m.castShadow = b.shadow !== false; m.receiveShadow = true; if (b.level === OUT) outside.push(m); else groups[b.level]?.add(m);
    if (b.mat === 'hit' && b.open) openMeshes.push({ mesh: m, id: b.open, level: b.level });
    if (b.wall) wallMeshes.push({ mesh: m, level: b.level });
  }
  for (const f of data.floors) {
    const shape = new THREE.Shape(f.poly.map(p => new THREE.Vector2(p.x - cx, p.y - cy)));
    const depth = f.z > 0 ? 0.9 : 0.3, geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
    const hot = o.alerts.some(a => a.trim().toLowerCase() === f.name.trim().toLowerCase());
    const m = new THREE.Mesh(geo, [hot ? M.alert : M.floors[f.mat], M.slabSide]); m.rotation.x = -Math.PI / 2; m.position.y = f.z - depth + 0.01; m.receiveShadow = true;
    groups[f.level]?.add(m); floorMeshes.push({ mesh: m, name: f.name, level: f.level });
  }
  // The outside: lawn, the drive and the walk, trees, shrubs along the front.
  const out = new THREE.Group(); root.add(out); outside.forEach(m => out.add(m));
  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(diag * 8, diag * 8), M.grass); lawn.rotation.x = -Math.PI / 2; lawn.position.y = -0.32; lawn.receiveShadow = true; out.add(lawn);
  for (const pd of data.outside.pads) {
    const geo = new THREE.ShapeGeometry(new THREE.Shape(pd.poly.map(p => new THREE.Vector2(p.x - cx, p.y - cy))));
    const m = new THREE.Mesh(geo, M.drive); m.rotation.x = -Math.PI / 2; m.position.y = -0.29; m.receiveShadow = true; out.add(m);
  }
  for (const t of data.outside.trees) {
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.6 * t.s, 4 * t.s, 0.6 * t.s), M.trunk); trunk.position.set(X(t.x), 2 * t.s - 0.3, Zc(t.y)); trunk.castShadow = true; out.add(trunk);
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(3.2 * t.s, 12, 9), M.leaf); leaf.position.set(X(t.x), 5.2 * t.s, Zc(t.y)); leaf.castShadow = true; out.add(leaf);
  }
  for (const s of data.outside.shrubs) { const b = new THREE.Mesh(new THREE.SphereGeometry(1.1, 9, 7), M.leaf); b.position.set(X(s.x), 0.5, Zc(s.y)); b.castShadow = true; out.add(b); }
  // The roof: a hip over the top floor's outline.
  const rg = new THREE.Group(); root.add(rg);
  if (data.roof) { const r = data.roof, ov = 1.5, w = r.x1 - r.x0 + ov * 2, d = r.y1 - r.y0 + ov * 2, rise = Math.min(w, d) * 0.32;
    const x0 = X(r.x0 - ov), x1 = X(r.x1 + ov), z0 = Zc(r.y0 - ov), z1 = Zc(r.y1 + ov), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    const A = [x0, r.z, z0], B = [x1, r.z, z0], C = [x1, r.z, z1], D = [x0, r.z, z1], top = r.z + rise;
    // A hip: the ridge runs along the longer side; trapezoids on the long sides, triangles on the short ends.
    const tri = (w >= d
      ? (() => { const h = (w - d) / 2, R1 = [mx - h, top, mz], R2 = [mx + h, top, mz]; return [A, B, R2, A, R2, R1, B, C, R2, C, D, R1, C, R1, R2, D, A, R1]; })()
      : (() => { const h = (d - w) / 2, F = [mx, top, mz + Math.sign(z0 - z1) * h], K = [mx, top, mz - Math.sign(z0 - z1) * h]; return [A, B, F, B, C, K, B, K, F, C, D, K, D, A, F, D, F, K]; })()).flat();
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3)); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, M.roof); m.castShadow = true; rg.add(m); }
  // Light, in the kit's look. The app's three.js lights physically (owner 12-06: "It's dark in dark mode"): the
  // prototype's numbers (an older three.js) are about π times brighter here, and a lamp falls off with the square of
  // the distance, so lamps are set in candela.
  if (night) {
    root.add(new THREE.HemisphereLight(0x8a96aa, 0x1a1410, 1.6));
    const moon = new THREE.DirectionalLight(0x9db2d0, 1.8); moon.position.set(-diag, diag * 1.6, diag * 1.2); shadowOf(moon); root.add(moon);
    // Warm light where the light pools were: the outside corners, and the biggest rooms of each floor.
    levels.forEach(l => { const z = data.heights[l.key] ?? 0, gp = groups[l.key];
      const b = data.bounds, spots: Pt[] = [{ x: b.x0 + 1.5, y: b.y0 + 1.5 }, { x: b.x1 - 1.5, y: b.y0 + 1.5 }, { x: b.x0 + 1.5, y: b.y1 - 1.5 }];
      l.rooms.map(r => ({ r, a: area(r.poly) })).sort((m, n) => n.a - m.a).slice(0, 3).forEach(({ r }) => spots.push(centre(r.poly)));
      spots.forEach((s, i) => { const p = new THREE.PointLight(0xffae6a, i < 3 ? 140 : 110, 32, 2); p.position.set(X(s.x), z + 6.5, Zc(s.y)); gp?.add(p); }); });
  } else {
    root.add(new THREE.HemisphereLight(0xffffff, 0xb9b2a8, 2.5));
    const sun = new THREE.DirectionalLight(0xfff4e6, wx ? SUN[wx.look] : 3); sun.position.set(-diag, diag * 1.7, diag * 1.3); shadowOf(sun); root.add(sun);
  }
  const pl = new THREE.LineLoop(new THREE.BufferGeometry(), M.pick); pl.visible = false; root.add(pl);
  return { root, groups, floorMeshes, openMeshes, wallMeshes, outG: out, roofG: rg, pickLine: pl, fall, clouds, bg };
}
